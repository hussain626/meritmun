-- ════════════════════════════════════════════════════════════════════════
--  MERITMUNGavel (the dais portal, /dais): every table, view, policy and
--  function it needs, in one file. Run it once in the Supabase SQL editor,
--  after migrations 001–016. It is safe to run again: every statement is
--  guarded, so re-running it after a change only applies what is new.
--
--  It includes 017_dais_roles.sql (cd / acd roles), so that file need not be
--  run separately.
--
--  Pages it backs today: /dais/login, /dais (dashboard), /dais/roll-call,
--  /dais/crisis, /dais/gsl, /dais/motions,
--  /dais/voting.
--  Later pages add their sections to this file.
--
--  See context/doc/details-daisportal.md for the design.
-- ════════════════════════════════════════════════════════════════════════


-- ── 1. Roles: Committee Director (cd), Assistant Committee Director (acd) ──

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (role in ('admin', 'eb', 'reviewer', 'academics', 'cd', 'acd'));

-- Accounts invited from /admin/team carry their role in the auth metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  invited_role text;
begin
  invited_role := coalesce(new.raw_user_meta_data ->> 'role', 'reviewer');
  if invited_role not in ('admin', 'eb', 'reviewer', 'academics', 'cd', 'acd') then
    invited_role := 'reviewer';
  end if;

  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    invited_role
  );
  return new;
end;
$$;


-- Academics (from migration 016_academics_role.sql), defined here too so this
-- file runs on a database that has not had that migration.
create or replace function public.is_academics()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.get_my_role() = 'academics', false);
$$;

grant execute on function public.is_academics() to authenticated;

-- ── 2. Which committee each dais member runs ─────────────────────────────
-- profile_id is the key, so one person sits on one committee.

create table if not exists public.dais_assignments (
  profile_id   uuid primary key references public.profiles (id) on delete cascade,
  committee_id uuid not null references public.committees (id) on delete cascade,
  position     text not null check (position in ('cd', 'acd')),
  created_at   timestamptz not null default timezone('utc', now())
);

-- At most one Committee Director per committee.
create unique index if not exists dais_one_cd_per_committee
  on public.dais_assignments (committee_id) where position = 'cd';

create index if not exists dais_assignments_committee_idx
  on public.dais_assignments (committee_id);

create or replace function public.my_dais_committee()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select committee_id from public.dais_assignments where profile_id = auth.uid();
$$;

-- True when the caller may run (write to) this committee's floor.
create or replace function public.can_run_committee(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.get_my_role() in ('cd', 'acd') and public.my_dais_committee() = target,
    false
  );
$$;

-- True when the caller may look at this committee's floor (dais, admin, eb).
create or replace function public.can_view_committee(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_run_committee(target) or public.is_eb_or_admin();
$$;


-- ── 3. Procedure settings per committee (defaults when no row) ───────────

create table if not exists public.committee_rules (
  committee_id                uuid primary key references public.committees (id) on delete cascade,
  gsl_speaking_time_s         integer not null default 90,
  quorum_fraction             numeric not null default 0.3333,
  close_debate_majority       text not null default 'two_thirds'
    check (close_debate_majority in ('simple', 'two_thirds')),
  substantive_majority        text not null default 'simple'
    check (substantive_majority in ('simple', 'two_thirds')),
  allow_present_and_voting    boolean not null default true,
  allow_rights_of_explanation boolean not null default true,
  rights_time_s               integer not null default 30,
  security_council_veto       boolean not null default false,
  max_caucus_extensions       integer not null default 1,
  updated_at                  timestamptz not null default timezone('utc', now()),
  updated_by                  uuid references public.profiles (id)
);


-- ── 4. Floor members the dais adds ("Add allotment") ─────────────────────
-- Dais additions are ordinary portfolios with flags, so the merit engine,
-- seat counts and the public country list can skip them.

alter table public.portfolios
  add column if not exists added_by_dais boolean not null default false,
  add column if not exists is_observer   boolean not null default false;


-- ── 5. Sessions and roll call ────────────────────────────────────────────

create table if not exists public.dais_sessions (
  id                 uuid primary key default gen_random_uuid(),
  committee_id       uuid not null references public.committees (id) on delete cascade,
  number             integer not null,
  label              text,
  status             text not null default 'open' check (status in ('open', 'closed')),
  roll_call_saved_at timestamptz,
  opened_at          timestamptz not null default timezone('utc', now()),
  closed_at          timestamptz,
  opened_by          uuid references public.profiles (id),
  closed_by          uuid references public.profiles (id),
  unique (committee_id, number)
);

-- One open session per committee.
create unique index if not exists dais_one_open_session
  on public.dais_sessions (committee_id) where status = 'open';

create table if not exists public.roll_call_entries (
  session_id      uuid not null references public.dais_sessions (id) on delete cascade,
  portfolio_id    uuid not null references public.portfolios (id) on delete restrict,
  status          text not null default 'absent'
    check (status in ('absent', 'present', 'present_voting')),
  arrived_late_at timestamptz,
  updated_at      timestamptz not null default timezone('utc', now()),
  updated_by      uuid references public.profiles (id),
  primary key (session_id, portfolio_id)
);

create index if not exists roll_call_entries_portfolio_idx
  on public.roll_call_entries (portfolio_id);

create table if not exists public.dais_audit_log (
  id           bigint generated always as identity primary key,
  committee_id uuid not null,
  session_id   uuid,
  actor        uuid references public.profiles (id),
  action       text not null,
  detail       jsonb not null default '{}'::jsonb,
  at           timestamptz not null default timezone('utc', now())
);

create index if not exists dais_audit_log_committee_idx
  on public.dais_audit_log (committee_id, at desc);

-- A closed session is a frozen record: nothing under it may change.
create or replace function public.dais_reject_closed_session()
returns trigger
language plpgsql
as $$
declare
  target uuid;
begin
  if tg_op = 'DELETE' then
    target := old.session_id;
  else
    target := new.session_id;
  end if;
  if exists (
    select 1 from public.dais_sessions where id = target and status = 'closed'
  ) then
    raise exception 'This session is closed. Its record can no longer change.'
      using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists roll_call_entries_frozen on public.roll_call_entries;
create trigger roll_call_entries_frozen
  before insert or update or delete on public.roll_call_entries
  for each row execute function public.dais_reject_closed_session();


-- ── 6. Floor roster: who sits behind each placard ────────────────────────
-- Dais accounts cannot read delegates (emails, phones, payments). This view
-- exposes names and institutions only, for committees the caller may view.
-- A plain view runs as its owner, so it reads past the delegates RLS; the
-- where clause is what limits it.

create or replace view public.dais_floor_roster as
select
  p.committee_id,
  p.id            as portfolio_id,
  p.country_name,
  p.is_p5,
  p.is_observer,
  p.added_by_dais,
  coalesce(
    array_agg(d.full_name order by d.full_name) filter (where d.id is not null),
    '{}'
  ) as delegate_names,
  coalesce(
    array_agg(d.institution order by d.full_name) filter (where d.id is not null),
    '{}'
  ) as institutions
from public.portfolios p
left join public.allotments a
  on a.portfolio_id = p.id and a.status = 'confirmed'
left join public.delegates d
  on d.id = a.delegate_id
where p.is_active
  and public.can_view_committee(p.committee_id)
group by p.committee_id, p.id, p.country_name, p.is_p5, p.is_observer, p.added_by_dais;


-- ── 7. Row-level security ────────────────────────────────────────────────

alter table public.dais_assignments  enable row level security;
alter table public.committee_rules   enable row level security;
alter table public.dais_sessions     enable row level security;
alter table public.roll_call_entries enable row level security;
alter table public.dais_audit_log    enable row level security;

-- dais_assignments: admin manages; each dais member reads their own row.
drop policy if exists dais_assignments_admin_all on public.dais_assignments;
create policy dais_assignments_admin_all on public.dais_assignments
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists dais_assignments_staff_select on public.dais_assignments;
create policy dais_assignments_staff_select on public.dais_assignments
  for select using (public.is_eb_or_admin());

drop policy if exists dais_assignments_self_select on public.dais_assignments;
create policy dais_assignments_self_select on public.dais_assignments
  for select using (profile_id = auth.uid());

-- committee_rules: admin, eb and academics write; the committee's dais reads.
drop policy if exists committee_rules_staff_all on public.committee_rules;
create policy committee_rules_staff_all on public.committee_rules
  for all
  using (public.is_eb_or_admin() or public.is_academics())
  with check (public.is_eb_or_admin() or public.is_academics());

drop policy if exists committee_rules_dais_select on public.committee_rules;
create policy committee_rules_dais_select on public.committee_rules
  for select using (public.can_view_committee(committee_id));

-- Sessions, roll call and the audit log: read by anyone who may view the
-- committee. Every write goes through the security-definer functions below,
-- which check the caller, so there are no insert/update/delete policies.
drop policy if exists dais_sessions_select on public.dais_sessions;
create policy dais_sessions_select on public.dais_sessions
  for select using (public.can_view_committee(committee_id));

drop policy if exists roll_call_entries_select on public.roll_call_entries;
create policy roll_call_entries_select on public.roll_call_entries
  for select using (
    exists (
      select 1 from public.dais_sessions s
       where s.id = session_id and public.can_view_committee(s.committee_id)
    )
  );

drop policy if exists dais_audit_log_select on public.dais_audit_log;
create policy dais_audit_log_select on public.dais_audit_log
  for select using (public.can_view_committee(committee_id));


-- ── 8. Functions the portal calls ────────────────────────────────────────

-- Start a session: closes the committee's open session (if any), opens the
-- next number, and puts every active member of the committee on the roll as
-- absent. Returns the new session id.
create or replace function public.start_dais_session(target uuid, session_label text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  next_number integer;
  new_id uuid;
  open_id uuid;
begin
  if not public.can_run_committee(target) then
    raise exception 'Only this committee''s dais can start a session.'
      using errcode = '42501';
  end if;

  -- Serialise two laptops pressing Start at once.
  perform 1 from public.committees where id = target for update;

  select id into open_id
    from public.dais_sessions
   where committee_id = target and status = 'open';

  if open_id is not null then
    update public.dais_sessions
       set status = 'closed', closed_at = timezone('utc', now()), closed_by = auth.uid()
     where id = open_id;
    insert into public.dais_audit_log (committee_id, session_id, actor, action)
    values (target, open_id, auth.uid(), 'session.close');
  end if;

  select coalesce(max(number), 0) + 1 into next_number
    from public.dais_sessions where committee_id = target;

  insert into public.dais_sessions (committee_id, number, label, opened_by)
  values (target, next_number, nullif(trim(session_label), ''), auth.uid())
  returning id into new_id;

  insert into public.roll_call_entries (session_id, portfolio_id, status, updated_by)
  select new_id, p.id, 'absent', auth.uid()
    from public.portfolios p
   where p.committee_id = target and p.is_active;

  insert into public.dais_audit_log (committee_id, session_id, actor, action, detail)
  values (target, new_id, auth.uid(), 'session.start', jsonb_build_object('number', next_number));

  return new_id;
end;
$$;

-- Save the roll call. `entries` is [{ "portfolio_id": uuid, "status": text }].
-- Before the first save anything goes. After it, a delegation can arrive
-- (absent → present / present & voting, stamped as late) or move up to
-- present & voting, but nobody is marked absent again.
create or replace function public.save_roll_call(target_session uuid, entries jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.dais_sessions%rowtype;
  item jsonb;
  pid uuid;
  next_status text;
  prev_status text;
  now_utc timestamptz := timezone('utc', now());
begin
  select * into s from public.dais_sessions where id = target_session for update;
  if not found then
    raise exception 'That session does not exist.' using errcode = 'P0002';
  end if;
  if not public.can_run_committee(s.committee_id) then
    raise exception 'Only this committee''s dais can take its roll call.'
      using errcode = '42501';
  end if;
  if s.status = 'closed' then
    raise exception 'This session is closed. Its roll call can no longer change.'
      using errcode = 'P0001';
  end if;

  for item in select * from jsonb_array_elements(coalesce(entries, '[]'::jsonb)) loop
    pid := (item ->> 'portfolio_id')::uuid;
    next_status := item ->> 'status';

    if next_status not in ('absent', 'present', 'present_voting') then
      raise exception 'Unknown attendance status %.', next_status using errcode = '22023';
    end if;

    if not exists (
      select 1 from public.portfolios
       where id = pid and committee_id = s.committee_id and is_active
    ) then
      raise exception 'A country on this roll call is not in the committee.'
        using errcode = '22023';
    end if;

    select status into prev_status
      from public.roll_call_entries
     where session_id = s.id and portfolio_id = pid;

    if s.roll_call_saved_at is not null
       and next_status = 'absent'
       and coalesce(prev_status, 'absent') <> 'absent' then
      raise exception 'Roll call is already saved. A delegation marked present stays present for this session.'
        using errcode = 'P0001';
    end if;

    insert into public.roll_call_entries as e
      (session_id, portfolio_id, status, arrived_late_at, updated_at, updated_by)
    values (
      s.id, pid, next_status,
      case
        when s.roll_call_saved_at is not null
         and coalesce(prev_status, 'absent') = 'absent'
         and next_status <> 'absent'
        then now_utc
      end,
      now_utc, auth.uid()
    )
    on conflict (session_id, portfolio_id) do update
      set status = excluded.status,
          arrived_late_at = coalesce(e.arrived_late_at, excluded.arrived_late_at),
          updated_at = excluded.updated_at,
          updated_by = excluded.updated_by
      where e.status is distinct from excluded.status;
  end loop;

  update public.dais_sessions
     set roll_call_saved_at = coalesce(roll_call_saved_at, now_utc)
   where id = s.id;

  insert into public.dais_audit_log (committee_id, session_id, actor, action, detail)
  values (
    s.committee_id, s.id, auth.uid(), 'roll_call.save',
    jsonb_build_object('entries', jsonb_array_length(coalesce(entries, '[]'::jsonb)))
  );
end;
$$;

-- Add a country (or observer) to the floor. It becomes a portfolio flagged
-- added_by_dais and joins the open session's roll call as present.
-- Returns the portfolio id.
create or replace function public.dais_add_portfolio(
  target uuid,
  country text,
  observer boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  clean text := trim(regexp_replace(coalesce(country, ''), '\s+', ' ', 'g'));
  pid uuid;
  open_id uuid;
begin
  if not public.can_run_committee(target) then
    raise exception 'Only this committee''s dais can add to its floor.'
      using errcode = '42501';
  end if;
  if length(clean) < 2 or length(clean) > 80 then
    raise exception 'Enter a country or portfolio name between 2 and 80 characters.'
      using errcode = '22023';
  end if;

  select id into pid
    from public.portfolios
   where committee_id = target and lower(country_name) = lower(clean);

  if pid is null then
    insert into public.portfolios (committee_id, country_name, added_by_dais, is_observer)
    values (target, clean, true, coalesce(observer, false))
    returning id into pid;
  else
    -- Already a portfolio (perhaps switched off): bring it back on the floor.
    update public.portfolios set is_active = true where id = pid;
  end if;

  select id into open_id
    from public.dais_sessions
   where committee_id = target and status = 'open';

  if open_id is not null then
    insert into public.roll_call_entries (session_id, portfolio_id, status, updated_by)
    values (open_id, pid, 'present', auth.uid())
    on conflict (session_id, portfolio_id) do nothing;
  end if;

  insert into public.dais_audit_log (committee_id, session_id, actor, action, detail)
  values (target, open_id, auth.uid(), 'floor.add', jsonb_build_object('country', clean));

  return pid;
end;
$$;

-- Reopen a closed session (admin / eb only), if no other session is open.
create or replace function public.reopen_dais_session(target_session uuid, reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.dais_sessions%rowtype;
begin
  if not public.is_eb_or_admin() then
    raise exception 'Only the Secretariat can reopen a session.' using errcode = '42501';
  end if;
  select * into s from public.dais_sessions where id = target_session for update;
  if not found or s.status = 'open' then
    return;
  end if;
  if exists (
    select 1 from public.dais_sessions
     where committee_id = s.committee_id and status = 'open'
  ) then
    raise exception 'Another session is open in this committee. Close it first.'
      using errcode = 'P0001';
  end if;

  update public.dais_sessions
     set status = 'open', closed_at = null, closed_by = null
   where id = s.id;

  insert into public.dais_audit_log (committee_id, session_id, actor, action, detail)
  values (s.committee_id, s.id, auth.uid(), 'session.reopen',
          jsonb_build_object('reason', coalesce(reason, '')));
end;
$$;


-- ── 9. Grants (as in 003_table_grants.sql and 007_service_role_grants.sql) ─

grant select, insert, update, delete on
  public.dais_assignments,
  public.committee_rules,
  public.dais_sessions,
  public.roll_call_entries,
  public.dais_audit_log
  to authenticated, service_role;

grant usage, select on all sequences in schema public to authenticated, service_role;

grant select on public.dais_floor_roster to authenticated, service_role;

grant execute on function public.my_dais_committee()                 to authenticated;
grant execute on function public.can_run_committee(uuid)             to authenticated;
grant execute on function public.can_view_committee(uuid)            to authenticated;
grant execute on function public.start_dais_session(uuid, text)      to authenticated;
grant execute on function public.save_roll_call(uuid, jsonb)         to authenticated;
grant execute on function public.dais_add_portfolio(uuid, text, boolean) to authenticated;
grant execute on function public.reopen_dais_session(uuid, text)     to authenticated;


-- ── 10. Realtime, so several dais laptops stay in sync ───────────────────

do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['dais_sessions', 'roll_call_entries'] loop
      if not exists (
        select 1 from pg_publication_tables
         where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end;
$$;


-- ── 11. Crisis updates (/dais/crisis) ────────────────────────────────────
-- The dais drafts crisis updates, then "introduces" one: it is projected to
-- the room. broadcast_at / broadcast_count record when and how often.
-- Crises are run by the committee's dais or by the Secretariat's crisis
-- team (admin, eb), so both may draft and introduce them.

create table if not exists public.crisis_updates (
  id              uuid primary key default gen_random_uuid(),
  committee_id    uuid not null references public.committees (id) on delete cascade,
  title           text not null check (length(title) between 3 and 140),
  severity        text not null default 'critical'
    check (severity in ('critical', 'high', 'elevated')),
  body            text not null check (length(body) between 3 and 2000),
  created_at      timestamptz not null default timezone('utc', now()),
  created_by      uuid references public.profiles (id),
  broadcast_at    timestamptz,
  broadcast_count integer not null default 0
);

create index if not exists crisis_updates_committee_idx
  on public.crisis_updates (committee_id, created_at desc);

alter table public.crisis_updates enable row level security;

drop policy if exists crisis_updates_select on public.crisis_updates;
create policy crisis_updates_select on public.crisis_updates
  for select using (public.can_view_committee(committee_id));

grant select, insert, update, delete on public.crisis_updates to authenticated, service_role;

-- Draft a crisis update. Returns its id.
create or replace function public.dais_add_crisis_update(
  target uuid,
  crisis_title text,
  crisis_severity text,
  crisis_body text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  clean_title text := trim(regexp_replace(coalesce(crisis_title, ''), '\s+', ' ', 'g'));
  clean_body text := trim(coalesce(crisis_body, ''));
  new_id uuid;
begin
  if not public.can_view_committee(target) then
    raise exception 'Only this committee''s dais or the Secretariat can draft crisis updates.'
      using errcode = '42501';
  end if;
  if length(clean_title) < 3 or length(clean_title) > 140 then
    raise exception 'Give the update a title between 3 and 140 characters.' using errcode = '22023';
  end if;
  if length(clean_body) < 3 or length(clean_body) > 2000 then
    raise exception 'Write the directive in 3 to 2000 characters.' using errcode = '22023';
  end if;
  if crisis_severity not in ('critical', 'high', 'elevated') then
    raise exception 'Pick an alert level: critical, high or elevated.' using errcode = '22023';
  end if;

  insert into public.crisis_updates (committee_id, title, severity, body, created_by)
  values (target, clean_title, crisis_severity, clean_body, auth.uid())
  returning id into new_id;

  insert into public.dais_audit_log (committee_id, actor, action, detail)
  values (target, auth.uid(), 'crisis.draft', jsonb_build_object('crisis_id', new_id));

  return new_id;
end;
$$;

-- Record that a crisis update was introduced (projected to the room).
create or replace function public.dais_broadcast_crisis(target_crisis uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.crisis_updates%rowtype;
begin
  select * into c from public.crisis_updates where id = target_crisis for update;
  if not found then
    raise exception 'That crisis update does not exist.' using errcode = 'P0002';
  end if;
  if not public.can_view_committee(c.committee_id) then
    raise exception 'Only this committee''s dais or the Secretariat can introduce a crisis.' using errcode = '42501';
  end if;

  update public.crisis_updates
     set broadcast_at = timezone('utc', now()),
         broadcast_count = broadcast_count + 1
   where id = c.id;

  insert into public.dais_audit_log (committee_id, actor, action, detail)
  values (c.committee_id, auth.uid(), 'crisis.broadcast', jsonb_build_object('crisis_id', c.id));
end;
$$;

grant execute on function public.dais_add_crisis_update(uuid, text, text, text) to authenticated;
grant execute on function public.dais_broadcast_crisis(uuid) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public'
          and tablename = 'crisis_updates'
     ) then
    alter publication supabase_realtime add table public.crisis_updates;
  end if;
end;
$$;


-- ── 12. General Speakers' List (/dais/gsl) ───────────────────────────────
-- One queue per session. A speaker is 'upcoming' (in queue order), then
-- 'speaking' (at most one per session), then 'spoken', with how they used
-- the rest of their time (yield). Only delegations marked present on the
-- session's roll call may be added. The speaking time per speaker is
-- committee_rules.gsl_speaking_time_s (section 3).

create table if not exists public.gsl_speakers (
  id                 uuid primary key default gen_random_uuid(),
  session_id         uuid not null references public.dais_sessions (id) on delete cascade,
  portfolio_id       uuid not null references public.portfolios (id) on delete restrict,
  position           integer not null,
  state              text not null default 'upcoming'
    check (state in ('upcoming', 'speaking', 'spoken')),
  yield_to           text check (yield_to in ('chair', 'delegate', 'questions')),
  yield_portfolio_id uuid references public.portfolios (id) on delete set null,
  added_at           timestamptz not null default timezone('utc', now()),
  added_by           uuid references public.profiles (id),
  started_at         timestamptz,
  finished_at        timestamptz
);

create index if not exists gsl_speakers_session_idx
  on public.gsl_speakers (session_id, state, position);

-- One speaker at a time, and a delegation is queued at most once at a time.
create unique index if not exists gsl_one_speaking
  on public.gsl_speakers (session_id) where state = 'speaking';
create unique index if not exists gsl_queued_once
  on public.gsl_speakers (session_id, portfolio_id) where state in ('upcoming', 'speaking');

-- A closed session's speakers' list is frozen, like its roll call.
drop trigger if exists gsl_speakers_frozen on public.gsl_speakers;
create trigger gsl_speakers_frozen
  before insert or update or delete on public.gsl_speakers
  for each row execute function public.dais_reject_closed_session();

alter table public.gsl_speakers enable row level security;

drop policy if exists gsl_speakers_select on public.gsl_speakers;
create policy gsl_speakers_select on public.gsl_speakers
  for select using (
    exists (
      select 1 from public.dais_sessions s
       where s.id = session_id and public.can_view_committee(s.committee_id)
    )
  );

grant select, insert, update, delete on public.gsl_speakers to authenticated, service_role;

-- The open session a dais member may run, or an error meant for the dais.
-- Shared by the speakers' list and motions functions.
create or replace function public.dais_gsl_session(target_session uuid)
returns public.dais_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.dais_sessions%rowtype;
begin
  select * into s from public.dais_sessions where id = target_session;
  if not found then
    raise exception 'That session does not exist. Refresh the page.' using errcode = 'P0002';
  end if;
  if not public.can_run_committee(s.committee_id) then
    raise exception 'Only this committee''s dais can run its floor.' using errcode = '42501';
  end if;
  if s.status <> 'open' then
    raise exception 'This session is closed. Its record can no longer change.' using errcode = 'P0001';
  end if;
  return s;
end;
$$;

-- Add a delegation to the end of the queue.
create or replace function public.dais_gsl_add(target_session uuid, speaker uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.dais_sessions%rowtype := public.dais_gsl_session(target_session);
  new_id uuid;
begin
  if not exists (
    select 1 from public.roll_call_entries
     where session_id = s.id and portfolio_id = speaker and status <> 'absent'
  ) then
    raise exception 'Only delegations marked present on this session''s roll call can speak.'
      using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.gsl_speakers
     where session_id = s.id and portfolio_id = speaker and state in ('upcoming', 'speaking')
  ) then
    raise exception 'That delegation is already on the speakers'' list.' using errcode = 'P0001';
  end if;

  insert into public.gsl_speakers (session_id, portfolio_id, position, added_by)
  values (
    s.id, speaker,
    coalesce((select max(position) from public.gsl_speakers where session_id = s.id), 0) + 1,
    auth.uid()
  )
  returning id into new_id;

  insert into public.dais_audit_log (committee_id, session_id, actor, action, detail)
  values (s.committee_id, s.id, auth.uid(), 'gsl.add', jsonb_build_object('portfolio_id', speaker));
  return new_id;
end;
$$;

-- Remove an upcoming speaker.
create or replace function public.dais_gsl_remove(entry uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g public.gsl_speakers%rowtype;
  s public.dais_sessions%rowtype;
begin
  select * into g from public.gsl_speakers where id = entry;
  if not found then
    raise exception 'That speaker is no longer on the list. Refresh the page.' using errcode = 'P0002';
  end if;
  s := public.dais_gsl_session(g.session_id);
  if g.state <> 'upcoming' then
    raise exception 'Only speakers still waiting can be removed.' using errcode = 'P0001';
  end if;

  delete from public.gsl_speakers where id = g.id;

  insert into public.dais_audit_log (committee_id, session_id, actor, action, detail)
  values (s.committee_id, s.id, auth.uid(), 'gsl.remove', jsonb_build_object('portfolio_id', g.portfolio_id));
end;
$$;

-- Swap an upcoming speaker with the one above (-1) or below (+1).
create or replace function public.dais_gsl_move(entry uuid, direction integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g public.gsl_speakers%rowtype;
  other public.gsl_speakers%rowtype;
  s public.dais_sessions%rowtype;
begin
  select * into g from public.gsl_speakers where id = entry;
  if not found then
    raise exception 'That speaker is no longer on the list. Refresh the page.' using errcode = 'P0002';
  end if;
  s := public.dais_gsl_session(g.session_id);
  if g.state <> 'upcoming' then
    raise exception 'Only speakers still waiting can be moved.' using errcode = 'P0001';
  end if;

  if direction < 0 then
    select * into other from public.gsl_speakers
     where session_id = g.session_id and state = 'upcoming' and position < g.position
     order by position desc limit 1;
  else
    select * into other from public.gsl_speakers
     where session_id = g.session_id and state = 'upcoming' and position > g.position
     order by position asc limit 1;
  end if;
  if not found then
    return;  -- already first or last
  end if;

  update public.gsl_speakers set position = other.position where id = g.id;
  update public.gsl_speakers set position = g.position where id = other.id;
end;
$$;

-- Record how the current speaker yields the rest of their time.
create or replace function public.dais_gsl_yield(
  entry uuid,
  yield_target text,
  yield_delegation uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  g public.gsl_speakers%rowtype;
  s public.dais_sessions%rowtype;
begin
  select * into g from public.gsl_speakers where id = entry;
  if not found then
    raise exception 'That speaker is no longer on the list. Refresh the page.' using errcode = 'P0002';
  end if;
  s := public.dais_gsl_session(g.session_id);
  if g.state <> 'speaking' then
    raise exception 'Only the delegation speaking now can yield.' using errcode = 'P0001';
  end if;
  if yield_target not in ('chair', 'delegate', 'questions') then
    raise exception 'Yield to the Chair, another delegate or to questions.' using errcode = '22023';
  end if;
  if yield_target = 'delegate' and (
    yield_delegation is null
    or yield_delegation = g.portfolio_id
    or not exists (
      select 1 from public.roll_call_entries
       where session_id = s.id and portfolio_id = yield_delegation and status <> 'absent'
    )
  ) then
    raise exception 'Pick another delegation that is present to yield to.' using errcode = '22023';
  end if;

  update public.gsl_speakers
     set yield_to = yield_target,
         yield_portfolio_id = case when yield_target = 'delegate' then yield_delegation end
   where id = g.id;

  insert into public.dais_audit_log (committee_id, session_id, actor, action, detail)
  values (s.committee_id, s.id, auth.uid(), 'gsl.yield',
          jsonb_build_object('portfolio_id', g.portfolio_id, 'yield_to', yield_target,
                             'yield_portfolio_id', yield_delegation));
end;
$$;

-- Close the current speech and call the first upcoming speaker, if any.
create or replace function public.dais_gsl_next(target_session uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.dais_sessions%rowtype := public.dais_gsl_session(target_session);
  nxt uuid;
begin
  update public.gsl_speakers
     set state = 'spoken', finished_at = timezone('utc', now())
   where session_id = s.id and state = 'speaking';

  select id into nxt from public.gsl_speakers
   where session_id = s.id and state = 'upcoming'
   order by position limit 1;

  if nxt is not null then
    update public.gsl_speakers
       set state = 'speaking', started_at = timezone('utc', now())
     where id = nxt;
  end if;

  insert into public.dais_audit_log (committee_id, session_id, actor, action, detail)
  values (s.committee_id, s.id, auth.uid(), 'gsl.next', jsonb_build_object('entry', nxt));
end;
$$;

-- Set the committee's GSL speaking time (15 seconds to 10 minutes).
create or replace function public.dais_gsl_set_time(target uuid, seconds integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_run_committee(target) then
    raise exception 'Only this committee''s dais can change the speaking time.' using errcode = '42501';
  end if;
  if seconds is null or seconds < 15 or seconds > 600 then
    raise exception 'Speaking time must be between 15 seconds and 10 minutes.' using errcode = '22023';
  end if;

  insert into public.committee_rules (committee_id, gsl_speaking_time_s, updated_by)
  values (target, seconds, auth.uid())
  on conflict (committee_id) do update
    set gsl_speaking_time_s = excluded.gsl_speaking_time_s,
        updated_at = timezone('utc', now()),
        updated_by = excluded.updated_by;
end;
$$;

grant execute on function public.dais_gsl_session(uuid)            to authenticated;
grant execute on function public.dais_gsl_add(uuid, uuid)          to authenticated;
grant execute on function public.dais_gsl_remove(uuid)             to authenticated;
grant execute on function public.dais_gsl_move(uuid, integer)      to authenticated;
grant execute on function public.dais_gsl_yield(uuid, text, uuid)  to authenticated;
grant execute on function public.dais_gsl_next(uuid)               to authenticated;
grant execute on function public.dais_gsl_set_time(uuid, integer)  to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public'
          and tablename = 'gsl_speakers'
     ) then
    alter publication supabase_realtime add table public.gsl_speakers;
  end if;
end;
$$;


-- ── 13. Motions and caucuses (/dais/motions) ─────────────────────────────
-- The dais logs each motion raised on the floor, records whether it passed,
-- and launches a passed caucus. At most one caucus is live per session
-- (launching another ends it). A moderated caucus keeps its own speaker
-- queue, separate from the GSL, of delegations present on the roll call.

create table if not exists public.dais_motions (
  id                    uuid primary key default gen_random_uuid(),
  session_id            uuid not null references public.dais_sessions (id) on delete cascade,
  kind                  text not null check (kind in ('mod', 'unmod', 'cow', 'other')),
  proposer_portfolio_id uuid references public.portfolios (id) on delete set null,
  topic                 text not null check (length(topic) between 2 and 200),
  total_s               integer check (total_s between 60 and 3600),
  speaker_s             integer check (speaker_s between 15 and 300),
  status                text not null default 'pending'
    check (status in ('pending', 'passed', 'failed')),
  launched_at           timestamptz,
  ended_at              timestamptz,
  created_at            timestamptz not null default timezone('utc', now()),
  created_by            uuid references public.profiles (id),
  -- A caucus needs its length; a moderated one also its speaking time.
  check (kind = 'other' or total_s is not null),
  check (kind <> 'mod' or speaker_s is not null)
);

create index if not exists dais_motions_session_idx
  on public.dais_motions (session_id, created_at desc);

create unique index if not exists dais_one_live_caucus
  on public.dais_motions (session_id)
  where launched_at is not null and ended_at is null;

create table if not exists public.mod_caucus_speakers (
  id           uuid primary key default gen_random_uuid(),
  motion_id    uuid not null references public.dais_motions (id) on delete cascade,
  session_id   uuid not null references public.dais_sessions (id) on delete cascade,
  portfolio_id uuid not null references public.portfolios (id) on delete restrict,
  position     integer not null,
  state        text not null default 'upcoming'
    check (state in ('upcoming', 'speaking', 'spoken')),
  added_at     timestamptz not null default timezone('utc', now()),
  started_at   timestamptz,
  finished_at  timestamptz
);

create index if not exists mod_caucus_speakers_motion_idx
  on public.mod_caucus_speakers (motion_id, state, position);
create unique index if not exists mod_one_speaking
  on public.mod_caucus_speakers (motion_id) where state = 'speaking';
create unique index if not exists mod_queued_once
  on public.mod_caucus_speakers (motion_id, portfolio_id) where state in ('upcoming', 'speaking');

-- A closed session's motions are frozen, like its roll call.
drop trigger if exists dais_motions_frozen on public.dais_motions;
create trigger dais_motions_frozen
  before insert or update or delete on public.dais_motions
  for each row execute function public.dais_reject_closed_session();

drop trigger if exists mod_caucus_speakers_frozen on public.mod_caucus_speakers;
create trigger mod_caucus_speakers_frozen
  before insert or update or delete on public.mod_caucus_speakers
  for each row execute function public.dais_reject_closed_session();

alter table public.dais_motions        enable row level security;
alter table public.mod_caucus_speakers enable row level security;

drop policy if exists dais_motions_select on public.dais_motions;
create policy dais_motions_select on public.dais_motions
  for select using (
    exists (
      select 1 from public.dais_sessions s
       where s.id = session_id and public.can_view_committee(s.committee_id)
    )
  );

drop policy if exists mod_caucus_speakers_select on public.mod_caucus_speakers;
create policy mod_caucus_speakers_select on public.mod_caucus_speakers
  for select using (
    exists (
      select 1 from public.dais_sessions s
       where s.id = session_id and public.can_view_committee(s.committee_id)
    )
  );

grant select, insert, update, delete on public.dais_motions, public.mod_caucus_speakers
  to authenticated, service_role;

-- The motion, checked: it exists, the caller runs its committee, its session is open.
create or replace function public.dais_motion_checked(target_motion uuid)
returns public.dais_motions
language plpgsql
security definer
set search_path = public
as $$
declare
  m public.dais_motions%rowtype;
begin
  select * into m from public.dais_motions where id = target_motion;
  if not found then
    raise exception 'That motion no longer exists. Refresh the page.' using errcode = 'P0002';
  end if;
  perform public.dais_gsl_session(m.session_id);  -- dais of this committee, open session
  return m;
end;
$$;

-- Log a motion raised on the floor. Returns its id.
create or replace function public.dais_add_motion(
  target_session uuid,
  motion_kind text,
  proposer uuid,
  motion_topic text,
  total_seconds integer default null,
  speaker_seconds integer default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.dais_sessions%rowtype := public.dais_gsl_session(target_session);
  clean_topic text := trim(regexp_replace(coalesce(motion_topic, ''), '\s+', ' ', 'g'));
  new_id uuid;
begin
  if motion_kind not in ('mod', 'unmod', 'cow', 'other') then
    raise exception 'Pick a motion type.' using errcode = '22023';
  end if;
  if proposer is not null and not exists (
    select 1 from public.roll_call_entries
     where session_id = s.id and portfolio_id = proposer and status <> 'absent'
  ) then
    raise exception 'Only a delegation marked present can raise a motion.' using errcode = 'P0001';
  end if;
  if length(clean_topic) < 2 or length(clean_topic) > 200 then
    raise exception 'Give the motion a topic of 2 to 200 characters.' using errcode = '22023';
  end if;
  if motion_kind <> 'other' and (total_seconds is null or total_seconds < 60 or total_seconds > 3600) then
    raise exception 'A caucus runs 1 to 60 minutes.' using errcode = '22023';
  end if;
  if motion_kind = 'mod' and (speaker_seconds is null or speaker_seconds < 15 or speaker_seconds > 300) then
    raise exception 'Speaking time must be 15 seconds to 5 minutes.' using errcode = '22023';
  end if;
  if motion_kind = 'mod' and speaker_seconds > total_seconds then
    raise exception 'Speaking time cannot be longer than the whole caucus.' using errcode = '22023';
  end if;

  insert into public.dais_motions (session_id, kind, proposer_portfolio_id, topic, total_s, speaker_s, created_by)
  values (
    s.id, motion_kind, proposer, clean_topic,
    case when motion_kind <> 'other' then total_seconds end,
    case when motion_kind = 'mod' then speaker_seconds end,
    auth.uid()
  )
  returning id into new_id;

  insert into public.dais_audit_log (committee_id, session_id, actor, action, detail)
  values (s.committee_id, s.id, auth.uid(), 'motion.add',
          jsonb_build_object('motion_id', new_id, 'kind', motion_kind));
  return new_id;
end;
$$;

-- Record the vote: passed or failed (or back to pending).
create or replace function public.dais_set_motion_status(target_motion uuid, new_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  m public.dais_motions%rowtype := public.dais_motion_checked(target_motion);
begin
  if new_status not in ('pending', 'passed', 'failed') then
    raise exception 'A motion passes or fails.' using errcode = '22023';
  end if;
  if m.launched_at is not null and new_status <> 'passed' then
    raise exception 'This caucus has already been launched. Its result can no longer change.' using errcode = 'P0001';
  end if;

  update public.dais_motions set status = new_status where id = m.id;

  insert into public.dais_audit_log (committee_id, session_id, actor, action, detail)
  select s.committee_id, s.id, auth.uid(), 'motion.vote',
         jsonb_build_object('motion_id', m.id, 'status', new_status)
    from public.dais_sessions s where s.id = m.session_id;
end;
$$;

-- Launch a passed caucus: it becomes the session's live caucus, ending any
-- other. A moderated caucus starts with its proposer first in the queue.
create or replace function public.dais_launch_motion(target_motion uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  m public.dais_motions%rowtype := public.dais_motion_checked(target_motion);
  now_utc timestamptz := timezone('utc', now());
begin
  if m.kind = 'other' then
    raise exception 'Only caucuses can be launched.' using errcode = 'P0001';
  end if;
  if m.status <> 'passed' then
    raise exception 'Record the motion as passed before launching it.' using errcode = 'P0001';
  end if;
  if m.launched_at is not null and m.ended_at is null then
    return;  -- already live
  end if;
  if m.ended_at is not null then
    raise exception 'This caucus has already ended.' using errcode = 'P0001';
  end if;

  update public.dais_motions
     set ended_at = now_utc
   where session_id = m.session_id and launched_at is not null and ended_at is null;

  update public.dais_motions set launched_at = now_utc where id = m.id;

  if m.kind = 'mod' and m.proposer_portfolio_id is not null then
    insert into public.mod_caucus_speakers (motion_id, session_id, portfolio_id, position)
    values (m.id, m.session_id, m.proposer_portfolio_id, 1)
    on conflict do nothing;
  end if;

  insert into public.dais_audit_log (committee_id, session_id, actor, action, detail)
  select s.committee_id, s.id, auth.uid(), 'motion.launch', jsonb_build_object('motion_id', m.id)
    from public.dais_sessions s where s.id = m.session_id;
end;
$$;

-- End the live caucus (back to the speakers' list).
create or replace function public.dais_end_caucus(target_motion uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  m public.dais_motions%rowtype := public.dais_motion_checked(target_motion);
begin
  if m.launched_at is null or m.ended_at is not null then
    return;
  end if;
  update public.mod_caucus_speakers
     set state = 'spoken', finished_at = timezone('utc', now())
   where motion_id = m.id and state = 'speaking';
  update public.dais_motions set ended_at = timezone('utc', now()) where id = m.id;

  insert into public.dais_audit_log (committee_id, session_id, actor, action, detail)
  select s.committee_id, s.id, auth.uid(), 'motion.end', jsonb_build_object('motion_id', m.id)
    from public.dais_sessions s where s.id = m.session_id;
end;
$$;

-- Add a delegation to a live moderated caucus's queue.
create or replace function public.dais_mod_add(target_motion uuid, speaker uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  m public.dais_motions%rowtype := public.dais_motion_checked(target_motion);
begin
  if m.kind <> 'mod' or m.launched_at is null or m.ended_at is not null then
    raise exception 'Speakers can only be added to the live moderated caucus.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.roll_call_entries
     where session_id = m.session_id and portfolio_id = speaker and status <> 'absent'
  ) then
    raise exception 'Only delegations marked present can speak.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.mod_caucus_speakers
     where motion_id = m.id and portfolio_id = speaker and state in ('upcoming', 'speaking')
  ) then
    raise exception 'That delegation is already in the caucus queue.' using errcode = 'P0001';
  end if;

  insert into public.mod_caucus_speakers (motion_id, session_id, portfolio_id, position)
  values (
    m.id, m.session_id, speaker,
    coalesce((select max(position) from public.mod_caucus_speakers where motion_id = m.id), 0) + 1
  );
end;
$$;

-- Remove a waiting speaker from a moderated caucus.
create or replace function public.dais_mod_remove(entry uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.mod_caucus_speakers%rowtype;
begin
  select * into e from public.mod_caucus_speakers where id = entry;
  if not found then
    raise exception 'That speaker is no longer in the queue. Refresh the page.' using errcode = 'P0002';
  end if;
  perform public.dais_motion_checked(e.motion_id);
  if e.state <> 'upcoming' then
    raise exception 'Only speakers still waiting can be removed.' using errcode = 'P0001';
  end if;
  delete from public.mod_caucus_speakers where id = e.id;
end;
$$;

-- Close the current caucus speech and call the next speaker, if any.
create or replace function public.dais_mod_next(target_motion uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  m public.dais_motions%rowtype := public.dais_motion_checked(target_motion);
  nxt uuid;
begin
  if m.kind <> 'mod' or m.launched_at is null or m.ended_at is not null then
    raise exception 'This is not the live moderated caucus.' using errcode = 'P0001';
  end if;
  update public.mod_caucus_speakers
     set state = 'spoken', finished_at = timezone('utc', now())
   where motion_id = m.id and state = 'speaking';

  select id into nxt from public.mod_caucus_speakers
   where motion_id = m.id and state = 'upcoming'
   order by position limit 1;
  if nxt is not null then
    update public.mod_caucus_speakers
       set state = 'speaking', started_at = timezone('utc', now())
     where id = nxt;
  end if;
end;
$$;

grant execute on function public.dais_motion_checked(uuid) to authenticated;
grant execute on function public.dais_add_motion(uuid, text, uuid, text, integer, integer) to authenticated;
grant execute on function public.dais_set_motion_status(uuid, text) to authenticated;
grant execute on function public.dais_launch_motion(uuid) to authenticated;
grant execute on function public.dais_end_caucus(uuid) to authenticated;
grant execute on function public.dais_mod_add(uuid, uuid) to authenticated;
grant execute on function public.dais_mod_remove(uuid) to authenticated;
grant execute on function public.dais_mod_next(uuid) to authenticated;

do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['dais_motions', 'mod_caucus_speakers'] loop
      if not exists (
        select 1 from pg_publication_tables
         where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end;
$$;


-- ── 14. Votes (/dais/voting) ─────────────────────────────────────────────
-- A vote is saved once, when the dais finalizes it: by placard (counts
-- only) or by roll call (one ballot per delegation, round 2 for those who
-- passed). Observers and absent delegations cannot vote, and a delegation
-- present and voting cannot abstain. The result follows the rules of
-- procedure: abstentions are left out, so the majority is of yes + no.

create table if not exists public.dais_votes (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references public.dais_sessions (id) on delete cascade,
  subject        text not null check (length(subject) between 1 and 200),
  method         text not null check (method in ('placard', 'roll_call')),
  majority       text not null check (majority in ('simple', 'two_thirds')),
  eligible_count integer not null check (eligible_count >= 0),
  yes_count      integer not null check (yes_count >= 0),
  no_count       integer not null check (no_count >= 0),
  abstain_count  integer not null check (abstain_count >= 0),
  needed         integer not null,
  passed         boolean not null,
  recorded_at    timestamptz not null default timezone('utc', now()),
  recorded_by    uuid references public.profiles (id)
);

create index if not exists dais_votes_session_idx
  on public.dais_votes (session_id, recorded_at desc);

create table if not exists public.dais_vote_ballots (
  vote_id      uuid not null references public.dais_votes (id) on delete cascade,
  session_id   uuid not null references public.dais_sessions (id) on delete cascade,
  portfolio_id uuid not null references public.portfolios (id) on delete restrict,
  round        smallint not null default 1 check (round in (1, 2)),
  choice       text not null
    check (choice in ('yes', 'no', 'abstain', 'pass', 'yes_rights', 'no_rights')),
  primary key (vote_id, portfolio_id, round)
);

drop trigger if exists dais_votes_frozen on public.dais_votes;
create trigger dais_votes_frozen
  before insert or update or delete on public.dais_votes
  for each row execute function public.dais_reject_closed_session();

drop trigger if exists dais_vote_ballots_frozen on public.dais_vote_ballots;
create trigger dais_vote_ballots_frozen
  before insert or update or delete on public.dais_vote_ballots
  for each row execute function public.dais_reject_closed_session();

alter table public.dais_votes        enable row level security;
alter table public.dais_vote_ballots enable row level security;

drop policy if exists dais_votes_select on public.dais_votes;
create policy dais_votes_select on public.dais_votes
  for select using (
    exists (
      select 1 from public.dais_sessions s
       where s.id = session_id and public.can_view_committee(s.committee_id)
    )
  );

drop policy if exists dais_vote_ballots_select on public.dais_vote_ballots;
create policy dais_vote_ballots_select on public.dais_vote_ballots
  for select using (
    exists (
      select 1 from public.dais_sessions s
       where s.id = session_id and public.can_view_committee(s.committee_id)
    )
  );

grant select, insert, update, delete on public.dais_votes, public.dais_vote_ballots
  to authenticated, service_role;

-- Save a finalized vote. For a roll call, `ballots` is a JSON array of
-- {"portfolio": uuid, "round": 1|2, "choice": text}; the counts passed in
-- are ignored and worked out from the ballots instead.
create or replace function public.dais_record_vote(
  target_session uuid,
  vote_subject   text,
  vote_method    text,
  vote_majority  text,
  yes_votes      integer,
  no_votes       integer,
  abstain_votes  integer,
  ballots        jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  s            public.dais_sessions%rowtype := public.dais_gsl_session(target_session);
  eligible     integer;
  present_only integer;
  b            record;
  roll_status  text;
  y            integer := 0;
  n            integer := 0;
  a            integer := 0;
  base         integer;
  need         integer;
  new_id       uuid;
begin
  vote_subject := btrim(coalesce(vote_subject, ''));
  if length(vote_subject) < 1 or length(vote_subject) > 200 then
    raise exception 'Name what is being voted on, in up to 200 characters.' using errcode = '22023';
  end if;
  if vote_method not in ('placard', 'roll_call') or vote_majority not in ('simple', 'two_thirds') then
    raise exception 'Pick a voting method and a majority.' using errcode = '22023';
  end if;

  select count(*) filter (where e.status <> 'absent'),
         count(*) filter (where e.status = 'present')
    into eligible, present_only
    from public.roll_call_entries e
    join public.portfolios p on p.id = e.portfolio_id
   where e.session_id = s.id and not p.is_observer;

  if eligible = 0 then
    raise exception 'No delegation is marked present. Take the roll call first.' using errcode = 'P0001';
  end if;

  if vote_method = 'placard' then
    y := coalesce(yes_votes, 0);
    n := coalesce(no_votes, 0);
    a := coalesce(abstain_votes, 0);
    if y < 0 or n < 0 or a < 0 then
      raise exception 'Counts cannot be negative.' using errcode = '22023';
    end if;
    if y + n + a > eligible then
      raise exception 'More votes than delegations present (%). Check the counts.', eligible
        using errcode = 'P0001';
    end if;
    if a > present_only then
      raise exception 'Only delegations marked Present (not Present & Voting) can abstain; % are.', present_only
        using errcode = 'P0001';
    end if;
  else
    if ballots is null or jsonb_typeof(ballots) <> 'array' then
      raise exception 'Record a vote for every delegation.' using errcode = '22023';
    end if;

    create temporary table if not exists pg_temp.vote_in (
      portfolio uuid, round smallint, choice text
    ) on commit drop;
    truncate pg_temp.vote_in;
    insert into pg_temp.vote_in
    select (x ->> 'portfolio')::uuid, coalesce((x ->> 'round')::smallint, 1), x ->> 'choice'
      from jsonb_array_elements(ballots) x;

    for b in select * from pg_temp.vote_in loop
      roll_status := null;
      select e.status into roll_status
        from public.roll_call_entries e
        join public.portfolios p on p.id = e.portfolio_id
       where e.session_id = s.id and e.portfolio_id = b.portfolio and not p.is_observer;
      if roll_status is null or roll_status = 'absent' then
        raise exception 'Only delegations present on the roll call can vote.' using errcode = 'P0001';
      end if;
      if b.choice = 'abstain' and roll_status = 'present_voting' then
        raise exception 'A delegation present and voting cannot abstain.' using errcode = 'P0001';
      end if;
      if b.round = 2 and (
           b.choice not in ('yes', 'no', 'yes_rights', 'no_rights')
           or not exists (select 1 from pg_temp.vote_in r
                           where r.portfolio = b.portfolio and r.round = 1 and r.choice = 'pass')
         ) then
        raise exception 'In round 2, only delegations that passed vote, and only yes or no.' using errcode = 'P0001';
      end if;
    end loop;

    -- Every eligible delegation needs a final ballot that is not a pass.
    if exists (
      select 1
        from public.roll_call_entries e
        join public.portfolios p on p.id = e.portfolio_id
       where e.session_id = s.id and e.status <> 'absent' and not p.is_observer
         and not exists (
           select 1 from pg_temp.vote_in v
            where v.portfolio = e.portfolio_id and v.choice <> 'pass'
              and v.round = (select max(r.round) from pg_temp.vote_in r where r.portfolio = e.portfolio_id)
         )
    ) then
      raise exception 'Every delegation present needs a yes, no or abstain. Take round 2 for those who passed.'
        using errcode = 'P0001';
    end if;

    select count(*) filter (where f.choice in ('yes', 'yes_rights')),
           count(*) filter (where f.choice in ('no', 'no_rights')),
           count(*) filter (where f.choice = 'abstain')
      into y, n, a
      from (
        select distinct on (portfolio) portfolio, choice
          from pg_temp.vote_in
         order by portfolio, round desc
      ) f;
  end if;

  base := y + n;
  need := case when vote_majority = 'two_thirds' then ceil(base * 2 / 3.0)::integer
               else floor(base / 2.0)::integer + 1 end;

  insert into public.dais_votes (
    session_id, subject, method, majority, eligible_count,
    yes_count, no_count, abstain_count, needed, passed, recorded_by
  ) values (
    s.id, vote_subject, vote_method, vote_majority, eligible,
    y, n, a, need, base > 0 and y >= need, auth.uid()
  )
  returning id into new_id;

  if vote_method = 'roll_call' then
    insert into public.dais_vote_ballots (vote_id, session_id, portfolio_id, round, choice)
    select new_id, s.id, portfolio, round, choice from pg_temp.vote_in;
  end if;

  insert into public.dais_audit_log (committee_id, session_id, actor, action, detail)
  values (s.committee_id, s.id, auth.uid(), 'vote.record',
          jsonb_build_object('vote_id', new_id, 'subject', vote_subject,
                             'yes', y, 'no', n, 'abstain', a));
  return new_id;
end;
$$;

grant execute on function public.dais_record_vote(uuid, text, text, text, integer, integer, integer, jsonb)
  to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public'
          and tablename = 'dais_votes'
     ) then
    alter publication supabase_realtime add table public.dais_votes;
  end if;
end;
$$;


-- ── 15. Seating a dais member (edit and run by hand) ─────────────────────
-- Until the admin Team page can assign a committee, seat a CD or ACD here.
-- The account must exist first (Supabase → Authentication → Add user).
--
-- update public.profiles set role = 'cd'
--  where email = 'chair.unsc@example.org';
--
-- insert into public.dais_assignments (profile_id, committee_id, position)
-- select p.id, c.id, 'cd'
--   from public.profiles p, public.committees c
--  where p.email = 'chair.unsc@example.org' and c.abbr = 'UNSC'
-- on conflict (profile_id) do update
--   set committee_id = excluded.committee_id, position = excluded.position;
