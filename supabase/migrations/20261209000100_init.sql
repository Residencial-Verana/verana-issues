-- Verana: initial schema.
-- Houses (not people) are the unit of identity. Votes are stored so that
-- "which house voted" and "what was voted" can never be joined.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Roster
-- ---------------------------------------------------------------------------

create type public.house_block as enum ('A', 'B', 'C', 'D', 'E', 'F', 'G');
create type public.house_voter as enum ('owner', 'tenant');

create table public.houses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-G]-[0-9]{1,2}$'),
  block public.house_block not null,
  number smallint not null check (number between 1 and 99),
  voter public.house_voter not null default 'owner',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (block, number),
  check (code = block::text || '-' || number::text)
);

comment on table public.houses is 'One row per house with a vote. The roster is public.';
comment on column public.houses.voter is 'Who casts the house vote, chosen by the owner.';

-- A house signs in as one Supabase Auth user. Staff are separate users.
create table public.house_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  house_id uuid not null unique references public.houses (id) on delete cascade,
  code_issued_at timestamptz not null default now()
);

create table public.board_members (
  house_id uuid primary key references public.houses (id) on delete cascade,
  added_at timestamptz not null default now()
);

create table public.staff_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Session helpers (security definer so policies can call them without
-- exposing the tables they read).
-- ---------------------------------------------------------------------------

create function public.current_house_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select ha.house_id
  from public.house_accounts ha
  join public.houses h on h.id = ha.house_id
  where ha.user_id = auth.uid() and h.active
$$;

create function public.is_board()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.board_members bm
    where bm.house_id = public.current_house_id()
  )
$$;

create function public.is_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.staff_users s where s.user_id = auth.uid())
$$;

-- ---------------------------------------------------------------------------
-- Public audit log: append-only, each row chained to the previous one.
-- ---------------------------------------------------------------------------

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  prev_hash text not null,
  hash text not null
);

comment on table public.audit_log is 'Append-only public record. Never contains votes.';

create function public.audit_log_chain()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  previous text;
begin
  perform pg_advisory_xact_lock(hashtext('public.audit_log'));
  select l.hash into previous from public.audit_log l order by l.id desc limit 1;
  new.prev_hash := coalesce(previous, repeat('0', 64));
  new.at := now();
  new.hash := encode(
    extensions.digest(
      new.prev_hash || '|' || new.at::text || '|' || new.actor || '|' || new.action || '|' || new.details::text,
      'sha256'
    ),
    'hex'
  );
  return new;
end;
$$;

create trigger audit_log_chain
  before insert on public.audit_log
  for each row execute function public.audit_log_chain();

create function public.audit_log_immutable()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_log is append-only';
end;
$$;

create trigger audit_log_no_update
  before update or delete on public.audit_log
  for each row execute function public.audit_log_immutable();

create function public.log_event(p_actor text, p_action text, p_details jsonb default '{}'::jsonb)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.audit_log (actor, action, details, prev_hash, hash)
  values (p_actor, p_action, coalesce(p_details, '{}'::jsonb), '', '');
$$;

create function public.current_actor()
returns text
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select 'Casa ' || h.code from public.houses h where h.id = public.current_house_id()),
    case when public.is_staff() then 'Administración' end,
    'Sistema'
  )
$$;

-- Roster changes are logged.
create function public.houses_audit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.voter is distinct from old.voter then
    perform public.log_event(public.current_actor(), 'house.voter_changed',
      jsonb_build_object('house', new.code, 'voter', new.voter));
  end if;
  if tg_op = 'UPDATE' and new.active is distinct from old.active then
    perform public.log_event(public.current_actor(), 'house.active_changed',
      jsonb_build_object('house', new.code, 'active', new.active));
  end if;
  return new;
end;
$$;

create trigger houses_audit
  after update on public.houses
  for each row execute function public.houses_audit();

create function public.house_accounts_audit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.log_event(public.current_actor(), 'house.code_issued',
    jsonb_build_object('house', (select h.code from public.houses h where h.id = new.house_id)));
  return new;
end;
$$;

create trigger house_accounts_audit
  after insert or update of code_issued_at on public.house_accounts
  for each row execute function public.house_accounts_audit();

-- ---------------------------------------------------------------------------
-- Issues, reports and "me too" endorsements
-- ---------------------------------------------------------------------------

create type public.issue_status as enum (
  'reported', 'ranked', 'selected', 'in_comments', 'in_vote',
  'decided', 'in_progress', 'resolved', 'confirmed'
);
create type public.report_impact as enum ('bother', 'home', 'urgent');

create table public.issues (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 140),
  summary text not null default '' check (char_length(summary) <= 600),
  category text not null default 'other',
  status public.issue_status not null default 'reported',
  in_tension boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid references public.issues (id) on delete set null,
  house_id uuid not null references public.houses (id) on delete cascade,
  body text not null check (char_length(body) between 10 and 2000),
  proposed_solution text check (char_length(proposed_solution) <= 1000),
  impact public.report_impact not null default 'home',
  redacted boolean not null default false,
  created_at timestamptz not null default now()
);

create index reports_issue_id_idx on public.reports (issue_id);
create index reports_house_id_idx on public.reports (house_id);

create table public.endorsements (
  issue_id uuid not null references public.issues (id) on delete cascade,
  house_id uuid not null references public.houses (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (issue_id, house_id)
);

-- Public ranking: counts only, never which houses.
create view public.issue_ranking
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
  i.status,
  i.in_tension,
  count(distinct s.house_id)::int as houses
from public.issues i
join supporters s on s.issue_id = i.id
group by i.id
having count(distinct s.house_id) >= 2;

create function public.issues_audit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    perform public.log_event(public.current_actor(), 'issue.status_changed',
      jsonb_build_object('issue', new.title, 'from', old.status, 'to', new.status));
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger issues_audit
  before update on public.issues
  for each row execute function public.issues_audit();

-- ---------------------------------------------------------------------------
-- Polls and ballots
-- ---------------------------------------------------------------------------

create type public.poll_status as enum ('draft', 'comments', 'open', 'closed');

create table public.polls (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid references public.issues (id) on delete set null,
  question text not null check (char_length(question) between 5 and 200),
  status public.poll_status not null default 'draft',
  comments_close_at timestamptz,
  opens_at timestamptz,
  closes_at timestamptz,
  total_houses smallint,
  quorum smallint,
  early_close_votes smallint,
  frozen_at timestamptz,
  closed_at timestamptz,
  close_hash text,
  created_at timestamptz not null default now(),
  check (opens_at is null or closes_at is null or closes_at > opens_at)
);

create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls (id) on delete cascade,
  position smallint not null check (position between 1 and 4),
  title text not null check (char_length(title) between 2 and 160),
  detail text not null default '' check (char_length(detail) <= 400),
  unique (poll_id, position)
);

create table public.poll_comments (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls (id) on delete cascade,
  house_id uuid not null references public.houses (id) on delete cascade,
  body text not null check (char_length(body) between 2 and 1000),
  created_at timestamptz not null default now()
);

-- Who voted. No timestamp on purpose.
create table public.poll_participation (
  poll_id uuid not null references public.polls (id) on delete cascade,
  house_id uuid not null references public.houses (id) on delete cascade,
  primary key (poll_id, house_id)
);

-- What was voted. No house, no timestamp, random id.
create table public.ballots (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls (id) on delete cascade,
  option_id uuid not null references public.poll_options (id) on delete cascade,
  receipt text not null check (receipt ~ '^[A-HJ-NP-Z2-9]{2}-[A-HJ-NP-Z2-9]{4}$'),
  unique (poll_id, receipt)
);

-- Level 2 (blind signatures): spent tokens, by hash only.
create table public.used_tokens (
  poll_id uuid not null references public.polls (id) on delete cascade,
  token_hash text not null,
  primary key (poll_id, token_hash)
);

-- Freeze the rules when a poll leaves draft/comments for open.
create function public.polls_freeze()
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
      jsonb_build_object('poll', new.question, 'from', old.status, 'to', new.status));
  end if;
  return new;
end;
$$;

create trigger polls_freeze
  before update on public.polls
  for each row execute function public.polls_freeze();

create function public.poll_options_frozen()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from public.polls p
    where p.id = coalesce(new.poll_id, old.poll_id) and p.frozen_at is not null
  ) then
    raise exception 'poll options are frozen';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger poll_options_frozen
  before insert or update or delete on public.poll_options
  for each row execute function public.poll_options_frozen();

-- Close a poll and publish the fingerprint of its ballots.
create function public.close_poll(p_poll uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  fingerprint text;
begin
  select encode(extensions.digest(coalesce(string_agg(b.receipt || ':' || o.position::text, ',' order by b.receipt), ''), 'sha256'), 'hex')
    into fingerprint
  from public.ballots b
  join public.poll_options o on o.id = b.option_id
  where b.poll_id = p_poll;

  update public.polls
     set status = 'closed', closed_at = now(), close_hash = fingerprint
   where id = p_poll and status = 'open';

  if found then
    perform public.log_event('Sistema', 'poll.closed',
      jsonb_build_object('poll', p_poll, 'fingerprint', fingerprint));
  end if;
  return fingerprint;
end;
$$;

-- Level 1 vote: one transaction, two unlinked inserts.
create function public.cast_ballot(p_poll uuid, p_option uuid, p_receipt text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  house uuid := public.current_house_id();
  poll public.polls%rowtype;
  option_votes int;
begin
  if house is null then
    raise exception 'not signed in as a house' using errcode = '42501';
  end if;

  select * into poll from public.polls where id = p_poll for update;
  if not found or poll.status <> 'open' or now() < poll.opens_at or now() >= poll.closes_at then
    raise exception 'poll is not open' using errcode = 'P0001';
  end if;

  if not exists (select 1 from public.poll_options o where o.id = p_option and o.poll_id = p_poll) then
    raise exception 'option does not belong to poll' using errcode = 'P0001';
  end if;

  insert into public.poll_participation (poll_id, house_id) values (p_poll, house);
  insert into public.ballots (poll_id, option_id, receipt) values (p_poll, p_option, upper(p_receipt));

  select count(*) into option_votes from public.ballots b where b.poll_id = p_poll and b.option_id = p_option;
  if option_votes >= poll.early_close_votes then
    perform public.close_poll(p_poll);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.houses enable row level security;
alter table public.house_accounts enable row level security;
alter table public.board_members enable row level security;
alter table public.staff_users enable row level security;
alter table public.audit_log enable row level security;
alter table public.issues enable row level security;
alter table public.reports enable row level security;
alter table public.endorsements enable row level security;
alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_comments enable row level security;
alter table public.poll_participation enable row level security;
alter table public.ballots enable row level security;
alter table public.used_tokens enable row level security;

-- Roster: public to signed-in users; staff edit.
create policy houses_read on public.houses for select to authenticated using (true);
create policy houses_staff_update on public.houses for update to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy house_accounts_read_own on public.house_accounts for select to authenticated
  using (user_id = auth.uid() or public.is_staff());

create policy board_members_read on public.board_members for select to authenticated using (true);
create policy board_members_staff_write on public.board_members for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy staff_users_read_own on public.staff_users for select to authenticated
  using (user_id = auth.uid());

create policy audit_log_read on public.audit_log for select to authenticated using (true);

-- Issues: everyone reads; the board manages.
create policy issues_read on public.issues for select to authenticated using (true);
create policy issues_board_write on public.issues for all to authenticated
  using (public.is_board()) with check (public.is_board());

-- Reports: a house writes and reads its own; the board reads all.
create policy reports_insert_own on public.reports for insert to authenticated
  with check (house_id = public.current_house_id());
create policy reports_read on public.reports for select to authenticated
  using (house_id = public.current_house_id() or public.is_board());
create policy reports_board_update on public.reports for update to authenticated
  using (public.is_board()) with check (public.is_board());

-- Endorsements: a house adds or removes its own.
create policy endorsements_insert_own on public.endorsements for insert to authenticated
  with check (house_id = public.current_house_id());
create policy endorsements_delete_own on public.endorsements for delete to authenticated
  using (house_id = public.current_house_id());
create policy endorsements_read on public.endorsements for select to authenticated
  using (house_id = public.current_house_id() or public.is_board());

-- Polls: drafts only for the board; the rest is public.
create policy polls_read on public.polls for select to authenticated
  using (status <> 'draft' or public.is_board());
create policy polls_board_write on public.polls for all to authenticated
  using (public.is_board()) with check (public.is_board());

create policy poll_options_read on public.poll_options for select to authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and (p.status <> 'draft' or public.is_board())));
create policy poll_options_board_write on public.poll_options for all to authenticated
  using (public.is_board()) with check (public.is_board());

create policy poll_comments_read on public.poll_comments for select to authenticated
  using (house_id = public.current_house_id() or public.is_board());
create policy poll_comments_insert_own on public.poll_comments for insert to authenticated
  with check (
    house_id = public.current_house_id()
    and exists (select 1 from public.polls p where p.id = poll_id and p.status = 'comments')
  );

-- Who voted is public; what was voted is public only after closing.
create policy poll_participation_read on public.poll_participation for select to authenticated using (true);
create policy ballots_read_closed on public.ballots for select to authenticated
  using (exists (select 1 from public.polls p where p.id = poll_id and p.status = 'closed'));

-- No direct writes to participation, ballots or tokens: only cast_ballot().
revoke insert, update, delete on public.poll_participation, public.ballots, public.used_tokens from anon, authenticated;
revoke insert, update, delete on public.audit_log from anon, authenticated;
revoke all on public.issue_ranking from anon;
grant select on public.issue_ranking to authenticated;

revoke execute on function public.log_event(text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.close_poll(uuid) from public, anon, authenticated;
grant execute on function public.cast_ballot(uuid, uuid, text) to authenticated;

-- Staff issue and re-issue house codes. Creating the auth user itself needs
-- the secret key; linking it to the house goes through the staff session so
-- the audit log names "Administración" as the actor.
create policy house_accounts_staff_write on public.house_accounts for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
