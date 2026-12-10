-- Behaviour tests for the schema. Run with scripts/test-db.sh.
\set ON_ERROR_STOP on
\set QUIET on

create function pg_temp.check(cond boolean, label text) returns void language plpgsql as $$
begin
  if not cond then raise exception 'FAIL: %', label; end if;
  raise notice 'ok: %', label;
end $$;

create function pg_temp.fails(stmt text, label text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    raise notice 'ok: % (%)', label, sqlerrm;
    return;
  end;
  raise exception 'FAIL: % (statement succeeded)', label;
end $$;

-- Fixtures: three houses with accounts, one of them on the board; one staff user.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000e1'),
  ('00000000-0000-0000-0000-0000000000a2'),
  ('00000000-0000-0000-0000-0000000000b7'),
  ('00000000-0000-0000-0000-00000000005f');
insert into public.house_accounts (user_id, house_id)
select '00000000-0000-0000-0000-0000000000e1', id from public.houses where code = 'E-11';
insert into public.house_accounts (user_id, house_id)
select '00000000-0000-0000-0000-0000000000a2', id from public.houses where code = 'A-2';
insert into public.house_accounts (user_id, house_id)
select '00000000-0000-0000-0000-0000000000b7', id from public.houses where code = 'B-7';
insert into public.board_members (house_id) select id from public.houses where code = 'B-7';
insert into public.staff_users (user_id) values ('00000000-0000-0000-0000-00000000005f');

select pg_temp.check((select count(*) from public.houses) = 82, 'roster has 82 houses');
select pg_temp.check(not exists (select 1 from public.houses where code = 'E-1'), 'there is no E-1');
select pg_temp.check((select count(*) from public.audit_log where action = 'house.code_issued') = 3, 'issuing codes is logged');

-- A house reports a problem, another one endorses it.
insert into public.issues (id, title, summary) values
  ('11111111-1111-1111-1111-111111111111', 'Parqueos de visita ocupados', 'Vehículos de residentes por días.');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false);
select pg_temp.check(public.current_house_id() = (select id from public.houses where code = 'E-11'), 'E-11 session resolves its house');
insert into public.reports (issue_id, house_id, body)
values ('11111111-1111-1111-1111-111111111111', public.current_house_id(), 'Hay carros que se quedan días en visitas.');
select pg_temp.fails(
  $$insert into public.reports (house_id, body) select id, 'Reporte a nombre de otra casa' from public.houses where code = 'A-2'$$,
  'a house cannot report as another house');
select pg_temp.check((select count(*) from public.issue_ranking) = 0, 'one house is not enough for the ranking');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
insert into public.endorsements (issue_id, house_id) values ('11111111-1111-1111-1111-111111111111', public.current_house_id());
select pg_temp.check((select houses from public.issue_ranking) = 2, 'two houses put the issue in the ranking');
select pg_temp.check((select count(*) from public.reports) = 0, 'A-2 cannot read E-11''s report');
update public.issues set status = 'selected';
select pg_temp.check((select status from public.issues) = 'reported', 'a regular house cannot change an issue status');

-- The board selects it and prepares a poll.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b7', false);
select pg_temp.check(public.is_board(), 'B-7 is on the board');
select pg_temp.check((select count(*) from public.reports) = 1, 'the board reads every report');
update public.issues set status = 'selected';
insert into public.polls (id, issue_id, question, status, closes_at) values
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111',
   '¿Qué regla aplicamos a los parqueos de visita?', 'draft', now() + interval '3 days');
insert into public.poll_options (id, poll_id, position, title) values
  ('33333333-3333-3333-3333-333333333331', '22222222-2222-2222-2222-222222222222', 1, 'Límite de 24 horas'),
  ('33333333-3333-3333-3333-333333333332', '22222222-2222-2222-2222-222222222222', 2, 'Tarjeta de visita');
update public.polls set status = 'open' where id = '22222222-2222-2222-2222-222222222222';
select pg_temp.check((select quorum from public.polls) = 42 and (select total_houses from public.polls) = 82, 'opening freezes quorum 42 of 82');
select pg_temp.fails($$update public.polls set closes_at = now() + interval '10 days'$$, 'frozen rules cannot change');
select pg_temp.fails($$insert into public.poll_options (poll_id, position, title) values ('22222222-2222-2222-2222-222222222222', 3, 'Otra opción')$$, 'frozen options cannot change');

-- Voting.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false);
select public.cast_ballot('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333331', 'K7-M2QX');
select pg_temp.fails($$select public.cast_ballot('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333332', 'H2-KX7R')$$, 'a house votes only once');
select pg_temp.fails($$insert into public.ballots (poll_id, option_id, receipt) values ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333332', 'Q4-T8WN')$$, 'ballots cannot be inserted directly');
select pg_temp.check((select count(*) from public.poll_participation) = 1, 'participation is public');
select pg_temp.check((select count(*) from public.ballots) = 0, 'ballots stay hidden while the poll is open');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select public.cast_ballot('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333332', 'H2-KX7R');

reset role;
select pg_temp.check(
  not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'ballots' and column_name in ('house_id', 'created_at', 'user_id')
  ), 'ballots have no house and no time');
select pg_temp.check(
  not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'poll_participation' and column_name not in ('poll_id', 'house_id')
  ), 'participation has no time');
select pg_temp.check(
  not exists (select 1 from public.audit_log where action ilike '%ballot%' or details::text ilike '%K7-M2QX%'),
  'the audit log never records votes');

select public.close_poll('22222222-2222-2222-2222-222222222222');
set role authenticated;
select pg_temp.check((select count(*) from public.ballots) = 2, 'ballots are public after closing');
select pg_temp.check((select close_hash from public.polls) ~ '^[0-9a-f]{64}$', 'closing publishes a fingerprint');

reset role;
-- Audit log chain is intact and append-only.
select pg_temp.check(
  not exists (
    select 1 from (
      select hash, lag(hash) over (order by id) as previous, prev_hash from public.audit_log
    ) chain where previous is not null and prev_hash <> previous
  ), 'audit log rows are chained');
select pg_temp.fails($$update public.audit_log set actor = 'Alguien'$$, 'audit log cannot be edited');
select pg_temp.fails($$delete from public.audit_log$$, 'audit log cannot be deleted');

-- Step 2: suggestions while typing and filing reports.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false);
select pg_temp.check(
  (select title from public.similar_issues('Los carros se quedan en el parqueo de visitas')) = 'Parqueos de visita ocupados',
  'similar_issues finds an issue that shares words, ignoring plurals');
reset role;
insert into public.issues (title, summary) values ('Lámparas apagadas en la calle', 'Los carros pasan rápido y la calle está oscura.');
set role authenticated;
select pg_temp.check(
  (select count(*) from public.similar_issues('Los carros se quedan en el parqueo de visitas')) = 1,
  'a single shared word is not suggested next to a strong match');
select pg_temp.check(
  (select joined and houses = 2 from public.similar_issues('parqueos')), 'similar_issues says E-11 already backs it');
select pg_temp.check(
  (select count(*) from public.similar_issues('vehiculo')) = 1, 'similar_issues ignores accents');
select pg_temp.check(
  not exists (select 1 from public.similar_issues('de la que')), 'stop words alone suggest nothing');
select pg_temp.fails(
  $$select public.file_report(public.current_house_id(), 'Reporte sin pasar por el servidor', '', 'home', null, 'Título inventado', '', 'other', false, false)$$,
  'a house cannot call file_report directly');

reset role;
select pg_temp.check(
  (select (public.file_report((select id from public.houses where code = 'A-2'), 'La basura se acumula en la entrada principal.', '',
     'urgent', null, 'Basura acumulada en la entrada', 'La basura se queda días en la entrada.', 'cleaning', false, false)
   ->> 'houses')::int = 1),
  'file_report creates a new issue with its first house');
select pg_temp.check(
  exists (select 1 from public.audit_log where action = 'issue.created' and details ->> 'issue' = 'Basura acumulada en la entrada'
          and details::text not like '%A-2%'),
  'creating an issue is logged without the reporting house');
select pg_temp.check(
  (select (public.file_report((select id from public.houses where code = 'E-11'), 'También la vemos desde la casa todos los días.', 'Más horarios de recolección.',
     'home', (select id from public.issues where title = 'Basura acumulada en la entrada'), null, null, null, true, false)
   ->> 'houses')::int = 2),
  'file_report adds a report to an existing issue');
select pg_temp.check(
  (select in_tension from public.issues where title = 'Basura acumulada en la entrada'), 'a tense report marks its issue');
select pg_temp.check(
  (select (public.file_report((select id from public.houses where code = 'E-11'), 'Reporte que la IA no pudo agrupar todavía.', '',
     'bother', null, null, null, null, false, false) ->> 'issue_id') is null),
  'without an AI result the report is kept without an issue');

\echo 'All schema tests passed.'
