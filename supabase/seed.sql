-- Local development data, loaded by `npx supabase db reset`. Never pushed to
-- production (`db push` does not run seeds). The 82 houses come from the migrations.
--
-- Sign in at http://localhost:3000/sign-in with:
--   Casa E-11:            E11-7KQ2-M9XD-4HPA
--   Casa B-7 (la junta):  B7-3HNC-W8TP-6RJV
--   Administración:       /sign-in?staff=1 · admin@verana.local · verana-local
--
-- Demo case: the junta asks the houses to ratify agreements 1–3 of the minutes of
-- 25/11/2026. Agreement 1 (court hours) is closed and decided, agreement 2
-- (scooters) is open to vote, and agreement 3 (parking rental) is in comments.
-- Dates are relative to the reset, so the demo works any day. E-11 and B-7 have
-- not voted or commented, so both can try every step.

create function pg_temp.seed_user(p_email text, p_password text) returns uuid language plpgsql as $$
declare
  uid uuid := gen_random_uuid();
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', p_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, 'email',
          jsonb_build_object('sub', uid::text, 'email', p_email, 'email_verified', true), now(), now(), now());
  return uid;
end $$;

insert into public.staff_users (user_id) select pg_temp.seed_user('admin@verana.local', 'verana-local');
insert into public.house_accounts (user_id, house_id)
select pg_temp.seed_user('house-e-11@verana.local', 'E11-7KQ2-M9XD-4HPA'), id from public.houses where code = 'E-11';
insert into public.house_accounts (user_id, house_id)
select pg_temp.seed_user('house-b-7@verana.local', 'B7-3HNC-W8TP-6RJV'), id from public.houses where code = 'B-7';
insert into public.board_members (house_id) select id from public.houses where code = 'B-7';

-- Sample issues. E-11 backs none of them, so "A mí también" can be tried.
insert into public.issues (id, title, summary, category, in_tension) values
  ('a0000000-0000-0000-0000-000000000001', 'Parqueos de visita ocupados por tiempo indefinido',
   'Vehículos de residentes ocupan los parqueos de visita por días y las visitas no tienen dónde estacionar.', 'parking', false),
  ('a0000000-0000-0000-0000-000000000002', 'Patinetas y bicicletas fuera de la cancha',
   'Niños en patineta y bicicleta circulan por las calles internas cuando pasan carros.', 'common_areas', true),
  ('a0000000-0000-0000-0000-000000000003', 'Ruido en la cancha por la noche',
   'La cancha se usa hasta tarde y el ruido llega a las casas cercanas.', 'noise', true),
  ('a0000000-0000-0000-0000-000000000004', 'Basura acumulada junto a la garita',
   'Las bolsas de basura se quedan junto a la garita hasta el día de recolección.', 'cleaning', false),
  ('a0000000-0000-0000-0000-000000000005', 'Lámparas apagadas en la calle del bloque D',
   'Varias lámparas de la calle no encienden y la calle queda oscura de noche.', 'maintenance', false);

-- One report per issue, then "me too" from other houses (never E-11 or B-7).
insert into public.reports (issue_id, house_id, body, proposed_solution, impact)
select i.id, h.id, i.summary, null, 'home'
from public.issues i
join lateral (
  select id from public.houses where code not in ('E-11', 'B-7') order by random() limit 1
) h on true;

insert into public.endorsements (issue_id, house_id)
select s.issue_id, h.id
from (values
  ('a0000000-0000-0000-0000-000000000001'::uuid, 30),
  ('a0000000-0000-0000-0000-000000000002'::uuid, 11),
  ('a0000000-0000-0000-0000-000000000003'::uuid, 8),
  ('a0000000-0000-0000-0000-000000000004'::uuid, 5)
) s (issue_id, extra)
cross join lateral (
  select id from public.houses
  where code not in ('E-11', 'B-7')
    and id not in (select house_id from public.reports r where r.issue_id = s.issue_id)
  order by random() limit s.extra
) h;

-- ---------------------------------------------------------------------------
-- Demo: agreements 1–3 of the minutes of 25/11/2026.
-- ---------------------------------------------------------------------------

-- 8:00 p. m. in Guatemala, p_days from today.
create function pg_temp.gt_8pm(p_days int) returns timestamptz language sql as $$
  select ((now() at time zone 'America/Guatemala')::date + p_days + time '20:00') at time zone 'America/Guatemala'
$$;

create function pg_temp.receipt() returns text language sql volatile as $$
  select string_agg(case when i = 3 then '-' else substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1) end, '' order by i)
  from generate_series(1, 7) i
$$;

-- Houses that vote in the demo: never E-11 or B-7.
create function pg_temp.cast_sample(p_poll uuid, p_voters int, p_for_a int) returns void language sql as $$
  with voters as (
    select id, row_number() over (order by random()) as n
    from public.houses where active and code not in ('E-11', 'B-7') order by random() limit p_voters
  ), participation as (
    insert into public.poll_participation (poll_id, house_id) select p_poll, id from voters returning 1
  )
  insert into public.ballots (poll_id, option_id, receipt)
  select p_poll,
         (select o.id from public.poll_options o where o.poll_id = p_poll and o.position = case when v.n <= p_for_a then 1 else 2 end),
         pg_temp.receipt()
  from voters v
$$;

-- The junta selects the three problems and publishes the polls.
select set_config('verana.actor', 'Casa B-7', false);
update public.issues set status = 'selected'
 where id in ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003');

insert into public.polls (id, issue_id, question, comments_close_at, opens_at, closes_at) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003',
   '¿Ratifica el acuerdo 1 del acta del 25/11/2026: la cancha se usa de 14 a 20 h?',
   pg_temp.gt_8pm(-6), pg_temp.gt_8pm(-6), pg_temp.gt_8pm(-3)),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002',
   '¿Ratifica el acuerdo 2 del acta del 25/11/2026: patinetas y bicicletas solo en la cancha?',
   pg_temp.gt_8pm(-1), pg_temp.gt_8pm(-1), pg_temp.gt_8pm(2)),
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001',
   '¿Ratifica el acuerdo 3 del acta del 25/11/2026: alquilar parqueos de visita a Q300 al mes?',
   pg_temp.gt_8pm(2), pg_temp.gt_8pm(2), pg_temp.gt_8pm(5));

insert into public.poll_options (poll_id, position, title, detail) values
  ('b0000000-0000-0000-0000-000000000001', 1, 'Sí, ratificar: la cancha abre de 14 a 20 h', 'Fuera de ese horario la cancha queda cerrada.'),
  ('b0000000-0000-0000-0000-000000000001', 2, 'No ratificar', 'El acuerdo 1 queda sin efecto y la junta propone otro horario.'),
  ('b0000000-0000-0000-0000-000000000002', 1, 'Sí, ratificar: solo en la cancha', 'No se usan en las calles internas ni en los parqueos.'),
  ('b0000000-0000-0000-0000-000000000002', 2, 'No ratificar', 'El acuerdo 2 queda sin efecto.'),
  ('b0000000-0000-0000-0000-000000000003', 1, 'Sí, ratificar: Q300 al mes por parqueo', 'El cobro lo administra la junta.'),
  ('b0000000-0000-0000-0000-000000000003', 2, 'No ratificar', 'El acuerdo 3 queda sin efecto.');

update public.polls set status = 'comments' where id::text like 'b0000000-%';
update public.issues set status = 'in_comments'
 where id in ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003');

-- Houses comment on agreement 3 (only the junta reads these).
insert into public.poll_comments (poll_id, house_id, body)
select 'b0000000-0000-0000-0000-000000000003', h.id, c.body
from (values
  ('A-3', '¿Los Q300 son por cada parqueo o por casa? La opción A no lo dice.'),
  ('D-6', 'Falta una opción con un precio menor, por ejemplo Q150, para quien solo lo usa de noche.'),
  ('F-9', 'Que se diga en qué se usará lo que se cobre.')
) c (code, body)
join public.houses h on h.code = c.code;

-- Agreements 1 and 2 opened when their comments ended.
select set_config('verana.actor', 'Sistema', false);
update public.polls set status = 'open'
 where id in ('b0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002');
update public.issues set status = 'in_vote'
 where id in ('a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003');

-- Agreement 1: 57 houses voted, 38 to ratify. It closed on time, decided.
select pg_temp.cast_sample('b0000000-0000-0000-0000-000000000001', 57, 38);
select public.close_poll('b0000000-0000-0000-0000-000000000001');
update public.polls set closed_at = closes_at where id = 'b0000000-0000-0000-0000-000000000001';

-- Agreement 2: open, 27 houses have voted so far.
select pg_temp.cast_sample('b0000000-0000-0000-0000-000000000002', 27, 17);
select set_config('verana.actor', '', false);
