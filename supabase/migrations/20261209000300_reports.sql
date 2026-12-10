-- Step 2: filing reports and suggesting similar issues while a house types.

create extension if not exists unaccent with schema extensions;

-- How many different houses back an issue (a report or a "me too"). Counts only.
create function public.issue_houses(p_issue uuid)
returns int
language sql stable security definer set search_path = ''
as $$
  select count(distinct s.house_id)::int
  from (
    select r.house_id from public.reports r where r.issue_id = p_issue
    union
    select e.house_id from public.endorsements e where e.issue_id = p_issue
  ) s
$$;

-- Open issues that share words with the text, best match first. No embeddings:
-- Spanish full-text search, accents ignored, any shared word counts.
-- `joined` says whether the signed-in house already backs the issue.
create function public.similar_issues(p_text text)
returns table (id uuid, title text, houses int, joined boolean)
language sql stable security definer set search_path = ''
as $$
  with q as (
    select nullif(replace(plainto_tsquery('spanish', extensions.unaccent(p_text))::text, ' & ', ' | '), '')::tsquery as query
  ),
  candidates as (
    select i.id, i.title,
           ts_rank(to_tsvector('spanish', extensions.unaccent(i.title || ' ' || i.summary)), q.query) as rank
    from public.issues i, q
    where q.query is not null
      and i.status not in ('resolved', 'confirmed')
      and to_tsvector('spanish', extensions.unaccent(i.title || ' ' || i.summary)) @@ q.query
  )
  select c.id, c.title, public.issue_houses(c.id),
         exists (
           select 1 from public.reports r where r.issue_id = c.id and r.house_id = public.current_house_id()
           union all
           select 1 from public.endorsements e where e.issue_id = c.id and e.house_id = public.current_house_id()
         )
  from candidates c
  where public.current_house_id() is not null
    -- A single shared common word ("quedan", "calle") is not a match: keep
    -- only issues more than half as relevant as the best one.
    and c.rank > (select max(rank) from candidates) * 0.5
  order by c.rank desc, c.title
  limit 3
$$;

-- Files a report, creating its issue when the AI found no match. Called only
-- by the server after it has checked the house session and run the AI, so
-- houses cannot publish issue titles that skipped the name filter.
create function public.file_report(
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
    perform public.log_event('Sistema', 'issue.created', jsonb_build_object('issue', p_new_title));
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

revoke execute on function public.file_report(uuid, text, text, public.report_impact, uuid, text, text, text, boolean, boolean)
  from public, anon, authenticated;
grant execute on function public.file_report(uuid, text, text, public.report_impact, uuid, text, text, text, boolean, boolean)
  to service_role;
revoke execute on function public.similar_issues(text) from public, anon;
grant execute on function public.similar_issues(text) to authenticated;
revoke execute on function public.issue_houses(uuid) from public, anon;
grant execute on function public.issue_houses(uuid) to authenticated;
