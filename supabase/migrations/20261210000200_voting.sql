-- Step 4: comments, voting on time, closing and results.

-- Automatic changes (a poll opening or closing on time) are made by the
-- system, even when a house's page load is what ran them.
create or replace function public.current_actor()
returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    nullif(current_setting('verana.actor', true), ''),
    (select 'Casa ' || h.code from public.houses h where h.id = public.current_house_id()),
    case when public.is_staff() then 'Administración' end,
    'Sistema'
  )
$$;

-- ---------------------------------------------------------------------------
-- Closing: publish the fingerprint and decide the issue. The result binds the
-- junta only with quorum and a single winner; otherwise the issue goes back
-- to "selected" so the junta can bring it back to a vote.
-- ---------------------------------------------------------------------------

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

    select count(*) into voters from public.poll_participation pp where pp.poll_id = p_poll;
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

-- Opens polls whose comments ended and closes polls whose time ran out.
-- Idempotent and only acts on what is due, so any signed-in page can call it.
create function public.advance_polls()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  due record;
begin
  perform set_config('verana.actor', 'Sistema', true);

  for due in
    select p.id, p.issue_id from public.polls p
    where p.status = 'comments' and p.comments_close_at <= now()
    for update skip locked
  loop
    update public.polls set status = 'open' where id = due.id;
    update public.issues set status = 'in_vote' where id = due.issue_id;
  end loop;

  for due in
    select p.id from public.polls p
    where p.status = 'open' and p.closes_at <= now()
    for update skip locked
  loop
    perform public.close_poll(due.id);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Ballots are never read directly: rows come back in insertion order, and
-- lined up against participation that order could tell who voted what. After
-- closing, receipts are published sorted by receipt.
-- ---------------------------------------------------------------------------

drop policy ballots_read_closed on public.ballots;
revoke select on public.ballots from anon, authenticated;

create function public.poll_receipts(p_poll uuid)
returns table (receipt text, option_position smallint)
language sql stable security definer set search_path = ''
as $$
  select b.receipt, o.position
  from public.ballots b
  join public.poll_options o on o.id = b.option_id
  where b.poll_id = p_poll
    and exists (select 1 from public.polls p where p.id = p_poll and p.status = 'closed')
  order by b.receipt
$$;

create function public.poll_results(p_poll uuid)
returns table (option_position smallint, title text, detail text, votes int)
language sql stable security definer set search_path = ''
as $$
  select o.position, o.title, o.detail, (select count(*)::int from public.ballots b where b.option_id = o.id)
  from public.poll_options o
  where o.poll_id = p_poll
    and exists (select 1 from public.polls p where p.id = p_poll and p.status = 'closed')
  order by o.position
$$;

-- ---------------------------------------------------------------------------
-- During comments the junta may still adjust the options. Every change is
-- public in the log, with the options as they were left.
-- ---------------------------------------------------------------------------

create function public.edit_published_poll(p_poll uuid, p_question text, p_options jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  poll public.polls%rowtype;
begin
  if not public.is_board() then
    raise exception 'only the board can edit a poll' using errcode = '42501';
  end if;
  select * into poll from public.polls where id = p_poll for update;
  if not found or poll.status <> 'comments' then
    raise exception 'only a poll in comments can be edited' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_options) <> 'array' or jsonb_array_length(p_options) not between 2 and 4 then
    raise exception 'a poll needs 2 to 4 options' using errcode = 'P0001';
  end if;

  update public.polls set question = btrim(p_question) where id = p_poll;
  delete from public.poll_options where poll_id = p_poll;
  insert into public.poll_options (poll_id, position, title, detail)
  select p_poll, t.ord, btrim(t.option ->> 'title'), btrim(coalesce(t.option ->> 'detail', ''))
  from jsonb_array_elements(p_options) with ordinality as t (option, ord);

  perform public.log_event(public.current_actor(), 'poll.edited', jsonb_build_object(
    'poll_id', p_poll, 'issue_id', poll.issue_id, 'question', btrim(p_question),
    'options', (select jsonb_agg(btrim(t.option ->> 'title') order by t.ord)
                from jsonb_array_elements(p_options) with ordinality as t (option, ord))));
end;
$$;

-- Live participation grid: a payload-free message when a house votes or a
-- poll changes status. Who voted is public; what was voted is not in it.
create function public.notify_polls()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'polls', false);
  return null;
end;
$$;

create trigger poll_participation_notify after insert on public.poll_participation
  for each statement execute function public.notify_polls();
create trigger polls_notify after update on public.polls
  for each statement execute function public.notify_polls();

revoke execute on function public.advance_polls() from public, anon;
revoke execute on function public.poll_receipts(uuid) from public, anon;
revoke execute on function public.poll_results(uuid) from public, anon;
revoke execute on function public.edit_published_poll(uuid, text, jsonb) from public, anon;
revoke execute on function public.notify_polls() from public, anon, authenticated;
grant execute on function public.advance_polls() to authenticated;
grant execute on function public.poll_receipts(uuid) to authenticated;
grant execute on function public.poll_results(uuid) to authenticated;
grant execute on function public.edit_published_poll(uuid, text, jsonb) to authenticated;
