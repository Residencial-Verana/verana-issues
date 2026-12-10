-- Step 3: live ranking and the junta's tools (merge, split, assign, polls).

-- ---------------------------------------------------------------------------
-- Ranking: an issue with 2+ houses shows as "ranked" until the junta moves
-- it on, and says how many houses call it urgent. Counts only.
-- ---------------------------------------------------------------------------

create or replace view public.issue_ranking
with (security_barrier = true)
as
with supporters as (
  select r.issue_id, r.house_id from public.reports r where r.issue_id is not null
  union
  select e.issue_id, e.house_id from public.endorsements e
)
select
  i.id,
  i.title,
  i.summary,
  i.category,
  case when i.status = 'reported' then 'ranked'::public.issue_status else i.status end as status,
  i.in_tension,
  count(distinct s.house_id)::int as houses,
  (select count(distinct r.house_id)::int from public.reports r where r.issue_id = i.id and r.impact = 'urgent') as urgent
from public.issues i
join supporters s on s.issue_id = i.id
group by i.id
having count(distinct s.house_id) >= 2;

-- Counts for every issue, also below the ranking threshold (for the junta's
-- list). Counts only, like the ranking.
create view public.issue_counts
with (security_barrier = true)
as
select
  i.id,
  (select count(distinct s.house_id)::int from (
     select r.house_id from public.reports r where r.issue_id = i.id
     union
     select e.house_id from public.endorsements e where e.issue_id = i.id
   ) s) as houses,
  (select count(distinct r.house_id)::int from public.reports r where r.issue_id = i.id and r.impact = 'urgent') as urgent,
  (select count(*)::int from public.reports r where r.issue_id = i.id) as reports
from public.issues i;

revoke all on public.issue_counts from anon;
grant select on public.issue_counts to authenticated;

-- Live updates: a payload-free "changed" message on the public "ranking"
-- topic. Browsers refetch through RLS, so the message itself reveals nothing.
create function public.notify_ranking()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform realtime.send('{}'::jsonb, 'changed', 'ranking', false);
  return null;
end;
$$;

create trigger reports_notify_ranking after insert or update or delete on public.reports
  for each statement execute function public.notify_ranking();
create trigger endorsements_notify_ranking after insert or update or delete on public.endorsements
  for each statement execute function public.notify_ranking();
create trigger issues_notify_ranking after insert or update or delete on public.issues
  for each statement execute function public.notify_ranking();

-- ---------------------------------------------------------------------------
-- Every log row about an issue carries its id, so the junta view can show the
-- issue's history. Title edits are logged too.
-- ---------------------------------------------------------------------------

create or replace function public.issues_audit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    perform public.log_event(public.current_actor(), 'issue.status_changed',
      jsonb_build_object('issue_id', new.id, 'issue', new.title, 'from', old.status, 'to', new.status));
  end if;
  if new.title is distinct from old.title then
    perform public.log_event(public.current_actor(), 'issue.renamed',
      jsonb_build_object('issue_id', new.id, 'issue', new.title, 'from', old.title));
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.file_report(
  p_house uuid,
  p_body text,
  p_solution text,
  p_impact public.report_impact,
  p_issue uuid,
  p_new_title text,
  p_new_summary text,
  p_category text,
  p_in_tension boolean,
  p_redacted boolean
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  target uuid := p_issue;
  target_title text;
begin
  if not exists (select 1 from public.houses h where h.id = p_house and h.active) then
    raise exception 'unknown or inactive house' using errcode = '42501';
  end if;

  if target is null and p_new_title is not null then
    insert into public.issues (title, summary, category, in_tension)
    values (p_new_title, coalesce(p_new_summary, ''), coalesce(p_category, 'other'), coalesce(p_in_tension, false))
    returning id into target;
    -- The log names the issue, never the house that reported it.
    perform public.log_event('Sistema', 'issue.created', jsonb_build_object('issue_id', target, 'issue', p_new_title));
  elsif target is not null and p_in_tension then
    update public.issues set in_tension = true where id = target and not in_tension;
  end if;

  insert into public.reports (issue_id, house_id, body, proposed_solution, impact, redacted)
  values (target, p_house, p_body, nullif(btrim(p_solution), ''), p_impact, coalesce(p_redacted, false));

  select i.title into target_title from public.issues i where i.id = target;
  return jsonb_build_object(
    'issue_id', target,
    'title', target_title,
    'houses', case when target is null then 0 else public.issue_houses(target) end
  );
end;
$$;

-- History of one issue, newest first.
create function public.issue_log(p_issue uuid)
returns setof public.audit_log
language sql stable set search_path = ''
as $$
  select * from public.audit_log l
  where l.details ->> 'issue_id' = p_issue::text or l.details ->> 'from_id' = p_issue::text
     or l.details -> 'from_ids' ? p_issue::text
  order by l.id desc
  limit 30
$$;

-- ---------------------------------------------------------------------------
-- The junta regroups reports. Direct writes are closed so every change goes
-- through these functions and leaves a row in the audit log.
-- ---------------------------------------------------------------------------

drop policy issues_board_write on public.issues;
create policy issues_board_update on public.issues for update to authenticated
  using (public.is_board()) with check (public.is_board());
drop policy reports_board_update on public.reports;

-- Issues whose reports can still move: nothing has been put to the houses yet.
create function public.issue_is_regroupable(p_issue uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.issues i where i.id = p_issue and i.status in ('reported', 'ranked', 'selected'))
     and not exists (select 1 from public.polls p where p.issue_id = p_issue)
$$;

-- Moves every report and "me too" of p_from into p_into, then deletes p_from.
create function public.merge_issues(p_from uuid, p_into uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  from_title text;
  into_title text;
  moved int;
begin
  if not public.is_board() then
    raise exception 'only the board can merge issues' using errcode = '42501';
  end if;
  if p_from = p_into then
    raise exception 'an issue cannot be merged with itself' using errcode = 'P0001';
  end if;
  perform 1 from public.issues where id in (p_from, p_into) for update;
  if not public.issue_is_regroupable(p_from) or not public.issue_is_regroupable(p_into) then
    raise exception 'only issues without a poll can be merged' using errcode = 'P0001';
  end if;
  select title into from_title from public.issues where id = p_from;
  select title into into_title from public.issues where id = p_into;

  update public.reports set issue_id = p_into where issue_id = p_from;
  get diagnostics moved = row_count;
  insert into public.endorsements (issue_id, house_id, created_at)
  select p_into, e.house_id, e.created_at from public.endorsements e where e.issue_id = p_from
  on conflict do nothing;
  update public.issues set in_tension = true
  where id = p_into and not in_tension and exists (select 1 from public.issues f where f.id = p_from and f.in_tension);
  delete from public.issues where id = p_from;

  perform public.log_event(public.current_actor(), 'issue.merged', jsonb_build_object(
    'issue_id', p_into, 'issue', into_title, 'from_id', p_from, 'from', from_title, 'reports', moved));
end;
$$;

-- Moves reports into an issue (p_into) or a new one (p_new_title): splitting a
-- group, or placing reports the AI left without an issue. Issues left with no
-- house at all are deleted. Returns the target issue.
create function public.move_reports(p_reports uuid[], p_into uuid, p_new_title text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  target uuid := p_into;
  target_title text;
  sources uuid[];
  moved int;
begin
  if not public.is_board() then
    raise exception 'only the board can move reports' using errcode = '42501';
  end if;

  select coalesce(array_agg(distinct r.issue_id) filter (where r.issue_id is not null), '{}')
    into sources
  from public.reports r
  where r.id = any (p_reports) and r.issue_id is distinct from p_into;
  if exists (select 1 from unnest(sources) s where not public.issue_is_regroupable(s)) then
    raise exception 'reports of an issue with a poll cannot move' using errcode = 'P0001';
  end if;

  if target is null then
    if char_length(btrim(coalesce(p_new_title, ''))) not between 3 and 140 then
      raise exception 'a new issue needs a title of 3 to 140 characters' using errcode = 'P0001';
    end if;
    insert into public.issues (title) values (btrim(p_new_title)) returning id, title into target, target_title;
    perform public.log_event(public.current_actor(), 'issue.created',
      jsonb_build_object('issue_id', target, 'issue', target_title));
  elsif not public.issue_is_regroupable(target) then
    raise exception 'reports can only move into an issue without a poll' using errcode = 'P0001';
  else
    select title into target_title from public.issues where id = target;
  end if;

  update public.reports set issue_id = target where id = any (p_reports) and issue_id is distinct from target;
  get diagnostics moved = row_count;
  if moved = 0 then
    raise exception 'no reports to move' using errcode = 'P0001';
  end if;

  delete from public.issues i
  where i.id = any (sources)
    and not exists (select 1 from public.reports r where r.issue_id = i.id)
    and not exists (select 1 from public.endorsements e where e.issue_id = i.id);

  perform public.log_event(public.current_actor(), 'reports.moved', jsonb_build_object(
    'issue_id', target, 'issue', target_title, 'from_ids', to_jsonb(sources), 'reports', moved));
  return target;
end;
$$;

-- ---------------------------------------------------------------------------
-- AI digest of an issue for the junta: main points and proposed solutions.
-- Written only by the server (secret key), so nobody can pass off their own
-- text as the AI's.
-- ---------------------------------------------------------------------------

create table public.issue_digests (
  issue_id uuid primary key references public.issues (id) on delete cascade,
  reports_key text not null, -- hash of the report ids it was made from
  points jsonb not null default '[]'::jsonb,
  solutions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.issue_digests enable row level security;
create policy issue_digests_board_read on public.issue_digests for select to authenticated using (public.is_board());
revoke insert, update, delete on public.issue_digests from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Polls: one live poll per issue; options change only while it is a draft.
-- ---------------------------------------------------------------------------

create unique index polls_one_live_per_issue on public.polls (issue_id) where status in ('draft', 'comments', 'open');

drop policy poll_options_board_write on public.poll_options;
create policy poll_options_board_write on public.poll_options for all to authenticated
  using (public.is_board() and exists (select 1 from public.polls p where p.id = poll_id and p.status = 'draft'))
  with check (public.is_board() and exists (select 1 from public.polls p where p.id = poll_id and p.status = 'draft'));

-- Publishes a draft for comments: 2 days of comments until 8:00 p. m.
-- (Guatemala), then 3 days of voting. Returns when comments close.
create function public.publish_poll(p_poll uuid)
returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  poll public.polls%rowtype;
  options int;
  comments_close timestamptz :=
    (((now() at time zone 'America/Guatemala')::date + 2) + time '20:00') at time zone 'America/Guatemala';
begin
  if not public.is_board() then
    raise exception 'only the board can publish a poll' using errcode = '42501';
  end if;
  select * into poll from public.polls where id = p_poll for update;
  if not found or poll.status <> 'draft' then
    raise exception 'only a draft can be published' using errcode = 'P0001';
  end if;
  select count(*) into options from public.poll_options o where o.poll_id = p_poll;
  if options not between 2 and 4 then
    raise exception 'a poll needs 2 to 4 options' using errcode = 'P0001';
  end if;

  update public.polls
     set status = 'comments', comments_close_at = comments_close,
         opens_at = comments_close, closes_at = comments_close + interval '3 days'
   where id = p_poll;
  update public.issues set status = 'in_comments' where id = poll.issue_id;
  return comments_close;
end;
$$;

revoke execute on function public.merge_issues(uuid, uuid) from public, anon;
revoke execute on function public.move_reports(uuid[], uuid, text) from public, anon;
revoke execute on function public.publish_poll(uuid) from public, anon;
revoke execute on function public.issue_log(uuid) from public, anon;
revoke execute on function public.issue_is_regroupable(uuid) from public, anon;
revoke execute on function public.notify_ranking() from public, anon, authenticated;
grant execute on function public.merge_issues(uuid, uuid) to authenticated;
grant execute on function public.move_reports(uuid[], uuid, text) to authenticated;
grant execute on function public.publish_poll(uuid) to authenticated;
grant execute on function public.issue_log(uuid) to authenticated;
grant execute on function public.issue_is_regroupable(uuid) to authenticated;
