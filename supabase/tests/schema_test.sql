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

insert into public.reports (issue_id, house_id, body)
select '11111111-1111-1111-1111-111111111111', id, 'Hay carros que se quedan días en visitas.' from public.houses where code = 'E-11';

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false);
select pg_temp.check(public.current_house_id() = (select id from public.houses where code = 'E-11'), 'E-11 session resolves its house');
select pg_temp.fails(
  $$insert into public.reports (house_id, body) values (public.current_house_id(), 'Reporte sin pasar por el servidor')$$,
  'a house cannot write a report straight into the table');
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
select public.take_ballot('22222222-2222-2222-2222-222222222222');
set role service_role;
select public.cast_blind_ballot('22222222-2222-2222-2222-222222222222', 'token-1', '33333333-3333-3333-3333-333333333331', 'K7-M2QX');
set role authenticated;
select pg_temp.fails($$select public.take_ballot('22222222-2222-2222-2222-222222222222')$$, 'a house takes only one ballot');
select pg_temp.fails($$select public.cast_blind_ballot('22222222-2222-2222-2222-222222222222', 'token-2', '33333333-3333-3333-3333-333333333332', 'H2-KX7R')$$, 'houses cannot cast a ballot themselves');
set role service_role;
select pg_temp.fails($$select public.cast_blind_ballot('22222222-2222-2222-2222-222222222222', 'token-1', '33333333-3333-3333-3333-333333333332', 'H2-KX7R')$$, 'a token is spent once');
select pg_temp.fails($$select public.cast_blind_ballot('22222222-2222-2222-2222-222222222222', 'token-3', '33333333-3333-3333-3333-333333333332', 'H2-KX7R')$$, 'never more ballots than houses that took one');
set role authenticated;
select pg_temp.fails($$insert into public.ballots (poll_id, option_id, receipt) values ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333332', 'Q4-T8WN')$$, 'ballots cannot be inserted directly');
select pg_temp.check((select count(*) from public.poll_participation) = 1, 'participation is public');
select pg_temp.check((select count(*) from public.poll_receipts('22222222-2222-2222-2222-222222222222')) = 0, 'receipts stay hidden while the poll is open');
select pg_temp.fails($$select count(*) from public.ballots$$, 'ballots are never read directly (their order could link them to participation)');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select public.take_ballot('22222222-2222-2222-2222-222222222222');
set role service_role;
select public.cast_blind_ballot('22222222-2222-2222-2222-222222222222', 'token-a2', '33333333-3333-3333-3333-333333333332', 'H2-KX7R');
set role authenticated;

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
select pg_temp.check(
  (select array_agg(receipt) from public.poll_receipts('22222222-2222-2222-2222-222222222222')) = array['H2-KX7R', 'K7-M2QX'],
  'receipts are public after closing, sorted by receipt');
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
select public.file_report((select id from public.houses where code = 'E-11'), 'Reporte con fotos de la banqueta rota.', '',
  'home', null, 'Banqueta rota', '', 'other', false, false, '[{"path": "a.webp", "width": 1920, "height": 1440}]');
select pg_temp.check(
  (select photos -> 0 ->> 'path' = 'a.webp' from public.reports where body like 'Reporte con fotos%'), 'file_report keeps the photos');
select pg_temp.fails(
  $$select public.file_report((select id from public.houses where code = 'E-11'), 'Reporte con demasiadas fotos.', '',
    'home', null, null, null, null, false, false, '[{}, {}, {}, {}]')$$,
  'a report holds at most 3 photos');
select pg_temp.check(
  exists (select 1 from storage.buckets where id = 'report-photos' and not public), 'the photo bucket is private');

-- Step 3: live ranking and the junta's tools.
select pg_temp.check(
  (select status = 'ranked' and urgent = 1 from public.issue_ranking where title = 'Basura acumulada en la entrada'),
  'the ranking shows reported issues as ranked and counts urgent houses');
select pg_temp.check(
  (select houses = 0 and reports = 0 from public.issue_counts c join public.issues i using (id) where i.title like 'Lámparas%'),
  'issue_counts covers issues below the ranking threshold');
select pg_temp.check(
  exists (select 1 from realtime.sent where topic = 'ranking' and event = 'changed' and not private),
  'report changes are broadcast on the public ranking topic');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false);
select pg_temp.fails(
  $$select public.move_reports(array(select id from public.reports), null, 'Problema inventado')$$,
  'a house outside the board cannot move reports');
select pg_temp.fails(
  $$select public.merge_issues((select id from public.issues where title like 'Lámparas%'), (select id from public.issues where title = 'Basura acumulada en la entrada'))$$,
  'a house outside the board cannot merge issues');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b7', false);
update public.reports set issue_id = null where body like 'También%';
delete from public.issues where title like 'Lámparas%';
select pg_temp.fails(
  $$insert into public.issue_digests (issue_id, reports_key) select id, 'x' from public.issues limit 1$$,
  'the board cannot write the AI digest');
reset role;
select pg_temp.check(
  exists (select 1 from public.reports where body like 'También%' and issue_id is not null),
  'the board cannot move reports without the logged functions');
select pg_temp.check(exists (select 1 from public.issues where title like 'Lámparas%'), 'the board cannot delete issues directly');

set role authenticated;
select public.move_reports(array(select id from public.reports where issue_id is null), null, 'Reportes sueltos');
select pg_temp.check(
  (select i.title from public.reports r join public.issues i on i.id = r.issue_id where r.body like 'Reporte que la IA%') = 'Reportes sueltos',
  'the board places a report without an issue in a new issue');
select public.move_reports(
  array(select id from public.reports where body like 'También%'), (select id from public.issues where title like 'Lámparas%'), null);
select pg_temp.check(
  public.issue_houses((select id from public.issues where title = 'Basura acumulada en la entrada')) = 1
  and public.issue_houses((select id from public.issues where title like 'Lámparas%')) = 1,
  'splitting moves a report and its house to another issue');
select public.merge_issues((select id from public.issues where title = 'Reportes sueltos'), (select id from public.issues where title like 'Lámparas%'));
select pg_temp.check(
  not exists (select 1 from public.issues where title = 'Reportes sueltos')
  and (select count(*) from public.reports r join public.issues i on i.id = r.issue_id where i.title like 'Lámparas%') = 2,
  'merging moves the reports and deletes the merged issue');
select public.move_reports(
  array(select r.id from public.reports r join public.issues i on i.id = r.issue_id where i.title = 'Basura acumulada en la entrada'),
  (select id from public.issues where title like 'Lámparas%'), null);
select pg_temp.check(
  not exists (select 1 from public.issues where title = 'Basura acumulada en la entrada'),
  'an issue left without houses is deleted');
select pg_temp.fails(
  $$select public.merge_issues('11111111-1111-1111-1111-111111111111', (select id from public.issues where title like 'Lámparas%'))$$,
  'an issue that went to a vote cannot be merged');

reset role;
select pg_temp.check(
  (select count(*) from public.audit_log where action in ('issue.merged', 'reports.moved') and actor = 'Casa B-7') = 4
  and not exists (select 1 from public.audit_log where action in ('issue.merged', 'reports.moved', 'issue.created')
                  and (details::text like '%E-11%' or details::text like '%A-2%')),
  'regrouping is logged with the junta house, never the reporting houses');
select pg_temp.check(
  (select count(*) from public.issue_log((select id from public.issues where title like 'Lámparas%'))) = 3,
  'issue_log lists the history of an issue');

set role authenticated;
update public.issues set status = 'selected' where title like 'Lámparas%';
insert into public.polls (id, issue_id, question) select '44444444-4444-4444-4444-444444444444', id, '¿Qué hacemos con las lámparas?'
from public.issues where title like 'Lámparas%';
select pg_temp.fails($$select public.publish_poll('44444444-4444-4444-4444-444444444444')$$, 'a poll needs two options to be published');
insert into public.poll_options (poll_id, position, title) values
  ('44444444-4444-4444-4444-444444444444', 1, 'Cambiar todas las lámparas'),
  ('44444444-4444-4444-4444-444444444444', 2, 'Cambiar solo las dañadas');
select public.publish_poll('44444444-4444-4444-4444-444444444444');
select pg_temp.check(
  (select status = 'comments' and closes_at - opens_at = interval '3 days' and opens_at = comments_close_at
     and (comments_close_at at time zone 'America/Guatemala')::time = '20:00'
     and comments_close_at > now() + interval '1 day'
   from public.polls where id = '44444444-4444-4444-4444-444444444444'),
  'publishing opens 2 days of comments until 8 p. m., then 3 days of voting');
select pg_temp.check((select status from public.issues where title like 'Lámparas%') = 'in_comments', 'publishing moves the issue to comments');
select pg_temp.fails(
  $$insert into public.poll_options (poll_id, position, title) values ('44444444-4444-4444-4444-444444444444', 3, 'Otra')$$,
  'options change only in a draft');
select pg_temp.fails(
  $$insert into public.polls (issue_id, question) select id, 'Otra pregunta igual' from public.issues where title like 'Lámparas%'$$,
  'an issue has one live poll at a time');
select pg_temp.fails(
  $$select public.move_reports(array(select r.id from public.reports r join public.issues i on i.id = r.issue_id where i.title like 'Lámparas%'), null, 'Otro')$$,
  'reports of an issue in comments cannot move');
reset role;

-- Step 4: comments, voting on time, closing and results.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false);
insert into public.poll_comments (poll_id, house_id, body)
values ('44444444-4444-4444-4444-444444444444', public.current_house_id(), 'Que también cambien las del parque.');
select pg_temp.fails(
  $$select public.edit_published_poll('44444444-4444-4444-4444-444444444444', 'Otra pregunta', '[{"title":"Uno"},{"title":"Dos"}]')$$,
  'only the board edits a published poll');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select pg_temp.check((select count(*) from public.poll_comments) = 0, 'a house reads only its own comments');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b7', false);
select pg_temp.check((select count(*) from public.poll_comments) = 1, 'the board reads the comments');
select public.edit_published_poll('44444444-4444-4444-4444-444444444444', '¿Qué hacemos con las lámparas de la calle?',
  '[{"title":"Cambiar todas"},{"title":"Cambiar las dañadas"},{"title":"Lámparas solares","detail":"Un panel en cada poste"}]');
select pg_temp.check(
  (select count(*) from public.poll_options where poll_id = '44444444-4444-4444-4444-444444444444') = 3
  and exists (select 1 from public.audit_log where action = 'poll.edited' and actor = 'Casa B-7'
              and details -> 'options' ? 'Lámparas solares'),
  'the board adjusts options during comments and the change is logged');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false);
select public.advance_polls();
select pg_temp.check(
  (select status from public.polls where id = '44444444-4444-4444-4444-444444444444') = 'comments',
  'advance_polls leaves a poll alone until its comments end');

reset role;
-- Comments end now; a low quorum so two votes are enough for this test.
update public.polls set comments_close_at = now() - interval '1 minute', opens_at = now() - interval '1 minute',
  quorum = 2, early_close_votes = 3
where id = '44444444-4444-4444-4444-444444444444';
truncate realtime.sent;
set role authenticated;
select public.advance_polls();
select pg_temp.check(
  (select status = 'open' and frozen_at is not null from public.polls where id = '44444444-4444-4444-4444-444444444444')
  and (select status from public.issues where title like 'Lámparas%') = 'in_vote',
  'when comments end the poll opens and the issue goes to a vote');
select pg_temp.check(
  exists (select 1 from public.audit_log where action = 'poll.status_changed' and details ->> 'to' = 'open' and actor = 'Sistema'),
  'opening on time is logged as the system, not as the house whose page ran it');
select pg_temp.fails(
  $$select public.edit_published_poll('44444444-4444-4444-4444-444444444444', 'Otra pregunta', '[{"title":"Uno"},{"title":"Dos"}]')$$,
  'options cannot change once the vote is open');

select id as opt4 from public.poll_options where poll_id = '44444444-4444-4444-4444-444444444444' and position = 1 \gset
select public.take_ballot('44444444-4444-4444-4444-444444444444');
set role service_role;
select public.cast_blind_ballot('44444444-4444-4444-4444-444444444444', 'token-4a', :'opt4', 'AB-CDEF');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', false);
select public.take_ballot('44444444-4444-4444-4444-444444444444');
set role service_role;
select public.cast_blind_ballot('44444444-4444-4444-4444-444444444444', 'token-4b', :'opt4', 'ZZ-2345');
set role authenticated;
select pg_temp.check(
  (select count(*) from public.poll_results('44444444-4444-4444-4444-444444444444')) = 0, 'results stay hidden while the poll is open');

reset role;
select pg_temp.check(exists (select 1 from realtime.sent where topic = 'polls' and not private), 'a vote updates the participation grid live');
-- Time runs out (the rules are frozen, so the test moves the clock by hand).
alter table public.polls disable trigger polls_freeze;
update public.polls set closes_at = now() - interval '1 second' where id = '44444444-4444-4444-4444-444444444444';
alter table public.polls enable trigger polls_freeze;
set role authenticated;
select public.advance_polls();
select pg_temp.check(
  (select status = 'closed' and close_hash ~ '^[0-9a-f]{64}$' from public.polls where id = '44444444-4444-4444-4444-444444444444'),
  'a poll closes on time with a fingerprint');
select pg_temp.check(
  (select array_agg(votes order by option_position) from public.poll_results('44444444-4444-4444-4444-444444444444')) = array[2, 0, 0],
  'results count the votes per option after closing');
select pg_temp.check(
  (select status from public.issues where title like 'Lámparas%') = 'decided',
  'with quorum and a single winner the issue is decided');
select pg_temp.check(
  (select status from public.issues where id = '11111111-1111-1111-1111-111111111111') = 'selected',
  'without quorum the issue goes back to the junta');
reset role;

-- ---------------------------------------------------------------------------
-- Step 5: the public log
-- ---------------------------------------------------------------------------

select pg_temp.check(
  (select details ? 'poll_id' and details ? 'issue_id' from public.audit_log
    where action = 'poll.status_changed' order by id desc limit 1),
  'poll status changes name the poll and the issue');
-- A different session time zone must not change how hashes are made or served.
set timezone = 'America/Guatemala';
select public.log_event('Sistema', 'test.timezone', '{}');
set role authenticated;
select pg_temp.check(
  (select bool_and(hash = encode(extensions.digest(prev_hash || '|' || at || '|' || actor || '|' || action || '|' || details, 'sha256'), 'hex'))
          and bool_and(prev_hash = previous)
   from (select c.*, coalesce(lag(c.hash) over (order by c.id), repeat('0', 64)) as previous from public.audit_chain() c) chain),
  'audit_chain() serves the exact text each hash was made from');
reset role;
reset timezone;
select pg_temp.check(not has_function_privilege('anon', 'public.audit_chain()', 'execute'), 'signed-out visitors cannot read the log');

-- ---------------------------------------------------------------------------
-- Blind signatures
-- ---------------------------------------------------------------------------

select pg_temp.check(not exists (select 1 from pg_proc where proname = 'cast_ballot'), 'the one-step vote that linked house and ballot is gone');
select pg_temp.check(
  not has_function_privilege('authenticated', 'public.cast_blind_ballot(uuid, text, uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.cast_blind_ballot(uuid, text, uuid, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.poll_key(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.set_poll_key(uuid, text, text, text)', 'execute'),
  'only the server can cast a ballot or touch the signing key');
set role authenticated;
select pg_temp.fails($$select * from public.poll_keys$$, 'houses cannot read the signing keys');
reset role;
select pg_temp.fails(
  $$select public.set_poll_key('44444444-4444-4444-4444-444444444444', 'pub', 'priv', repeat('a', 64))$$,
  'keys are only made for open polls');
insert into public.polls (id, question, status, comments_close_at, opens_at, closes_at)
values ('55555555-5555-5555-5555-555555555555', '¿Prueba de llaves?', 'draft', now(), now(), now() + interval '3 days');
insert into public.poll_options (poll_id, position, title) values
  ('55555555-5555-5555-5555-555555555555', 1, 'Sí'), ('55555555-5555-5555-5555-555555555555', 2, 'No');
update public.polls set status = 'open' where id = '55555555-5555-5555-5555-555555555555';
select pg_temp.check(
  (select public_key from public.set_poll_key('55555555-5555-5555-5555-555555555555', 'pub-1', 'priv-1', repeat('a', 64))) = 'pub-1',
  'an open poll gets a key');
select pg_temp.check(
  (select public_key from public.set_poll_key('55555555-5555-5555-5555-555555555555', 'pub-2', 'priv-2', repeat('b', 64))) = 'pub-1',
  'a poll keeps its first key');
select pg_temp.check(
  (select count(*) from public.audit_log where action = 'poll.key_created' and details ->> 'fingerprint' = repeat('a', 64)) = 1,
  'the key fingerprint is logged once, so every house can compare it');

-- Junta membership: only staff change it, and every change is logged.
select pg_temp.check(
  (select count(*) from public.audit_log where action = 'board.member_added' and details ->> 'house' = 'B-7') = 1,
  'adding a house to the junta is logged');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000e1', false);
select pg_temp.fails(
  $$insert into public.board_members (house_id) select id from public.houses where code = 'E-11'$$,
  'a house cannot add itself to the junta');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000b7', false);
delete from public.board_members;
select pg_temp.check((select count(*) from public.board_members) = 1, 'the junta cannot remove its own members');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000005f', false);
insert into public.board_members (house_id) select id from public.houses where code = 'A-2';
select pg_temp.fails(
  $$update public.board_members set house_id = (select id from public.houses where code = 'E-11')$$,
  'a junta row cannot be moved to another house');
delete from public.board_members where house_id = (select id from public.houses where code = 'A-2');
reset role;
select pg_temp.check(
  (select string_agg(actor || ' ' || action || ' ' || (details ->> 'house'), ', ' order by id)
   from public.audit_log where action like 'board.member_%' and details ->> 'house' = 'A-2')
  = 'Administración board.member_added A-2, Administración board.member_removed A-2',
  'staff changes to the junta are logged with staff as the actor');
select set_config('request.jwt.claim.sub', '', false);
delete from public.board_members where house_id = (select id from public.houses where code = 'B-7');
select pg_temp.check(
  (select actor from public.audit_log where action = 'board.member_removed' and details ->> 'house' = 'B-7') = 'Sistema',
  'a change straight in the database is logged too');

\echo 'All schema tests passed.'
