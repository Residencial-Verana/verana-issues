-- Local development data, loaded by `npx supabase db reset`. Never pushed to
-- production (`db push` does not run seeds). The 82 houses come from the migrations.
--
-- Sign in at http://localhost:3000/sign-in with:
--   Casa E-11:            E11-7KQ2-M9XD-4HPA
--   Casa B-7 (la junta):  B7-3HNC-W8TP-6RJV
--   Administración:       /sign-in?staff=1 · admin@verana.local · verana-local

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
