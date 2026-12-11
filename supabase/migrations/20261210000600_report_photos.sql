-- Photos as evidence on a report. The browser shrinks each one to WebP (no location or camera data left);
-- the server checks it, stores it in a private bucket and files the report with the paths.
-- Who can see them follows the report: its own house and the junta, through signed links the server makes.

alter table public.reports
  add column photos jsonb not null default '[]'
  check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 3);

-- Reports are filed only through file_report(), after the server ran the AI filter and checked the photos.
-- A house writing straight into the table could skip both, or point at photos that are not its own.
drop policy reports_insert_own on public.reports;

-- Private bucket: no storage policies, so only the secret key on the server reads or writes it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-photos', 'report-photos', false, 1400000, array['image/webp']);

drop function public.file_report(uuid, text, text, public.report_impact, uuid, text, text, text, boolean, boolean);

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
  p_redacted boolean,
  p_photos jsonb default '[]'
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

  insert into public.reports (issue_id, house_id, body, proposed_solution, impact, redacted, photos)
  values (target, p_house, p_body, nullif(btrim(p_solution), ''), p_impact, coalesce(p_redacted, false),
          coalesce(p_photos, '[]'));

  select i.title into target_title from public.issues i where i.id = target;
  return jsonb_build_object(
    'issue_id', target,
    'title', target_title,
    'houses', case when target is null then 0 else public.issue_houses(target) end
  );
end;
$$;

revoke execute on function public.file_report(uuid, text, text, public.report_impact, uuid, text, text, text, boolean, boolean, jsonb)
  from public, anon, authenticated;
grant execute on function public.file_report(uuid, text, text, public.report_impact, uuid, text, text, text, boolean, boolean, jsonb)
  to service_role;
