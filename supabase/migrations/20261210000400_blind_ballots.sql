-- Blind signatures (RFC 9474, RSABSSA-SHA384-PSS-Randomized).
--
-- Voting used to be one transaction that wrote the house's participation and
-- its ballot together: anyone with database access could pair them by
-- transaction id or row order. Now it takes two requests:
--
-- 1. take_ballot(): the house, signed in, records its participation and the
--    server blind-signs a token it cannot see.
-- 2. cast_blind_ballot(): later, through a separate route with no session
--    or cookies, the browser sends the unblinded token, its signature, the
--    option and the receipt. The server checks the signature in Node, and
--    only the service role can call this function.
--
-- The signature proves "a house that took a ballot sent this" without saying
-- which one. A token can be spent once.

drop function public.cast_ballot(uuid, uuid, text);

-- One RSA key pair per poll, made by the server the first time the vote is
-- shown. The public key's fingerprint goes into the log, so every house can
-- check it was handed the same key as everyone else.
create table public.poll_keys (
  poll_id uuid primary key references public.polls (id) on delete cascade,
  public_key text not null,
  private_key text not null,
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$')
);

comment on table public.poll_keys is 'Blind-signature keys. Service role only: the private key signs ballots.';

alter table public.poll_keys enable row level security;
revoke all on public.poll_keys from anon, authenticated;

-- Store the key unless one exists, and return the one that is kept.
create function public.set_poll_key(p_poll uuid, p_public text, p_private text, p_fingerprint text)
returns table (public_key text, fingerprint text)
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.polls p where p.id = p_poll and p.status = 'open') then
    raise exception 'poll is not open' using errcode = 'P0001';
  end if;
  insert into public.poll_keys (poll_id, public_key, private_key, fingerprint)
  values (p_poll, p_public, p_private, p_fingerprint)
  on conflict (poll_id) do nothing;
  if found then
    perform public.log_event('Sistema', 'poll.key_created', jsonb_build_object(
      'poll_id', p_poll,
      'issue_id', (select p.issue_id from public.polls p where p.id = p_poll),
      'fingerprint', p_fingerprint));
  end if;
  return query select k.public_key, k.fingerprint from public.poll_keys k where k.poll_id = p_poll;
end;
$$;

create function public.poll_key(p_poll uuid)
returns table (public_key text, private_key text, fingerprint text)
language sql stable security definer set search_path = ''
as $$
  select k.public_key, k.private_key, k.fingerprint from public.poll_keys k where k.poll_id = p_poll
$$;

-- Step 1, as the signed-in house: record that it voted. Fails if it already did.
create function public.take_ballot(p_poll uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  house uuid := public.current_house_id();
begin
  if house is null then
    raise exception 'not signed in as a house' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.polls p
    where p.id = p_poll and p.status = 'open' and now() >= p.opens_at and now() < p.closes_at
  ) then
    raise exception 'poll is not open' using errcode = 'P0001';
  end if;
  insert into public.poll_participation (poll_id, house_id) values (p_poll, house);
end;
$$;

-- Step 2, service role only, after the server verified the signature.
create function public.cast_blind_ballot(p_poll uuid, p_token_hash text, p_option uuid, p_receipt text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  poll public.polls%rowtype;
  option_votes int;
begin
  select * into poll from public.polls where id = p_poll for update;
  if not found or poll.status <> 'open' or now() < poll.opens_at or now() >= poll.closes_at then
    raise exception 'poll is not open' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.poll_options o where o.id = p_option and o.poll_id = p_poll) then
    raise exception 'option does not belong to poll' using errcode = 'P0001';
  end if;

  -- Spent tokens are kept by hash; a second use fails here.
  insert into public.used_tokens (poll_id, token_hash) values (p_poll, p_token_hash);
  insert into public.ballots (poll_id, option_id, receipt) values (p_poll, p_option, upper(p_receipt));

  -- Never more ballots than houses that took one, whatever happens to the key.
  if (select count(*) from public.ballots b where b.poll_id = p_poll)
     > (select count(*) from public.poll_participation pp where pp.poll_id = p_poll) then
    raise exception 'more ballots than houses that took one' using errcode = 'P0001';
  end if;

  select count(*) into option_votes from public.ballots b where b.poll_id = p_poll and b.option_id = p_option;
  if option_votes >= poll.early_close_votes then
    perform public.close_poll(p_poll);
  end if;
end;
$$;

revoke execute on function public.set_poll_key(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.poll_key(uuid) from public, anon, authenticated;
revoke execute on function public.cast_blind_ballot(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.set_poll_key(uuid, text, text, text) to service_role;
grant execute on function public.poll_key(uuid) to service_role;
grant execute on function public.cast_blind_ballot(uuid, text, uuid, text) to service_role;
revoke execute on function public.take_ballot(uuid) from public, anon;
grant execute on function public.take_ballot(uuid) to authenticated;

create or replace function public.close_poll(p_poll uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  fingerprint text;
  closed public.polls%rowtype;
  voters int;
  winners int;
begin
  perform set_config('verana.actor', 'Sistema', true);

  select encode(extensions.digest(coalesce(string_agg(b.receipt || ':' || o.position::text, ',' order by b.receipt), ''), 'sha256'), 'hex')
    into fingerprint
  from public.ballots b
  join public.poll_options o on o.id = b.option_id
  where b.poll_id = p_poll;

  update public.polls
     set status = 'closed', closed_at = now(), close_hash = fingerprint
   where id = p_poll and status = 'open'
  returning * into closed;

  if found then
    perform public.log_event('Sistema', 'poll.closed',
      jsonb_build_object('poll_id', p_poll, 'issue_id', closed.issue_id, 'fingerprint', fingerprint));

    -- Quorum counts ballots that arrived, not ballots handed out.
    select count(*) into voters from public.ballots b where b.poll_id = p_poll;
    with counts as (
      select count(*) as votes from public.ballots b where b.poll_id = p_poll group by b.option_id
    )
    select count(*) into winners from counts where votes = (select max(votes) from counts);

    update public.issues
       set status = case when voters >= closed.quorum and winners = 1 then 'decided'::public.issue_status
                         else 'selected'::public.issue_status end
     where id = closed.issue_id;
  end if;
  return fingerprint;
end;
$$;
