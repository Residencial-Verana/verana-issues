-- Step 5: the public log page.
--
-- Each audit_log row stores the SHA-256 of
--   prev_hash | at::text | actor | action | details::text
-- so anyone can recompute the chain. at::text depends on the session time zone:
-- pin the trigger to UTC so every hash is made the same way, and serve the
-- same text forms to the browser that checks it.

alter function public.audit_log_chain() set timezone to 'UTC';

-- The whole chain, oldest first, in the exact text that was hashed.
create function public.audit_chain()
returns table (id bigint, at text, actor text, action text, details text, prev_hash text, hash text)
language sql stable set search_path = '' set timezone to 'UTC'
as $$
  select l.id, l.at::text, l.actor, l.action, l.details::text, l.prev_hash, l.hash
  from public.audit_log l
  order by l.id
$$;

revoke execute on function public.audit_chain() from public, anon;
grant execute on function public.audit_chain() to authenticated;

-- Poll status changes now name the poll and the issue, so the log can link to them.
create or replace function public.polls_freeze()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  active_houses int;
begin
  if new.status = 'open' and old.status <> 'open' then
    select count(*) into active_houses from public.houses where active;
    new.total_houses := active_houses;
    new.quorum := coalesce(new.quorum, active_houses / 2 + 1);
    new.early_close_votes := coalesce(new.early_close_votes, active_houses / 2 + 1);
    new.frozen_at := now();
    new.opens_at := coalesce(new.opens_at, now());
    if new.closes_at is null then
      raise exception 'closes_at is required to open a poll';
    end if;
    if (select count(*) from public.poll_options o where o.poll_id = new.id) < 2 then
      raise exception 'a poll needs at least two options';
    end if;
  end if;
  if old.frozen_at is not null and (
    new.question is distinct from old.question
    or new.closes_at is distinct from old.closes_at
    or new.quorum is distinct from old.quorum
    or new.early_close_votes is distinct from old.early_close_votes
  ) then
    raise exception 'poll rules are frozen; restart the poll to change them';
  end if;
  if new.status is distinct from old.status then
    perform public.log_event(public.current_actor(), 'poll.status_changed',
      jsonb_build_object('poll', new.question, 'from', old.status, 'to', new.status,
        'poll_id', new.id, 'issue_id', new.issue_id));
  end if;
  return new;
end;
$$;
