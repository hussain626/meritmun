# MERITMUN III — Dais Portal: Technical Details

How the portal described in [specs-daisportal.md](specs-daisportal.md) is built on the existing stack.
The build order is in [build-plan-daisportal.md](build-plan-daisportal.md).

> ⚠️ Next.js 16 differs from training data (see `AGENTS.md`). Before writing route, layout,
> server-action or `proxy.ts` code, read the matching guide under `node_modules/next/dist/docs/01-app/`.
> `params` and `searchParams` are async.

---

## 1. Fit with what exists

| Existing piece | How the portal uses it |
|---|---|
| `profiles.role` + `handle_new_user()` trigger (`001`, `016`) | Two new role values, `cd` and `acd`. The trigger's allow-list gains them. |
| `createTeamMember()` in `lib/admin/actions.ts` | Gains an optional `committeeId`. For `cd`/`acd` it also inserts a `dais_assignments` row, and rolls back the login if that insert fails, the same way it already does for the profile. |
| `lib/admin/auth.ts` (`requireAdminSession`, `authorizeAction`) | Mirrored by a new `lib/dais/auth.ts` (`requireDaisSession`, `authorizeDaisAction`). Dais roles are **not** added to `ADMIN_ROLES`, so `requireAdminSession` keeps rejecting them. |
| `proxy.ts` | Also gates `/dais/*` (except `/dais/login`) and redirects to `/dais/login?next=…`. |
| `committees`, `portfolios`, `allotments`, `delegates` | Read-only sources for the roll-call list. Uses `buildSeatMatrix()` from `lib/admin/seat-matrix.ts` with confirmed allotments only, the same as the printed roll-call sheet. |
| `portfolios.is_p5` | Used for the Security Council veto. |
| `committees.is_double_delegate` | One roll-call row and one vote per country, with two names shown. |
| Demo mode (`isSupabaseConfigured() === false`, `lib/admin/demo-store.ts`) | The portal works offline against an in-memory demo store, so the UI can be built and previewed without Supabase. |
| `components/admin/*` (DataTable, Drawer, ConfirmDialog, Switch, StatusBadge, PageHeader) | Reused. New dais-only components live in `components/dais/`. |

No new runtime dependency is needed. Drag-to-reorder uses native pointer and keyboard handling,
and live sync uses Supabase Realtime, which `@supabase/supabase-js` already includes.

## 2. Roles and auth

### 2.1 Roles

```ts
// lib/dais/types.ts
export type DaisRole = "cd" | "acd";
export const DAIS_ROLES: DaisRole[] = ["cd", "acd"];
export const DAIS_ROLE_LABELS = { cd: "Committee Director", acd: "Assistant Committee Director" };
```

`lib/admin/types.ts`: add `"cd" | "acd"` to a wider `TeamRole` type used only by the Team page
and `createTeamMember()`. `AdminRole` and `ADMIN_ROLES` stay unchanged. This keeps every existing
`requireAdminSession()` call closed to dais accounts without touching it.

### 2.2 Session lookup — `lib/dais/auth.ts`

```ts
export type DaisSession = {
  user: { id: string; email: string; fullName: string };
  role: DaisRole | "admin" | "eb";   // admin/eb may view
  committeeId: string;               // the committee being viewed/run
  readOnly: boolean;                 // true for admin/eb
};

requireDaisSession(opts?: { committeeId?: string }): Promise<DaisSession>
authorizeDaisAction(committeeId: string, action: string)
  : Promise<{ ok: true; session: DaisSession } | { ok: false; message: string }>
```

- **cd/acd:** `committeeId` comes from their `dais_assignments` row, never from the URL.
- **admin/eb:** `committeeId` comes from `?committee=`, they get `readOnly: true`, and they can open
  closed sessions to reopen them (§3.8).
- Every other role is redirected to `/admin`. With no session, the user is redirected to `/dais/login`.
- `authorizeDaisAction` is called at the top of **every** server action. It checks that the target
  row's committee matches the session's committee. RLS (§3.9) is the second line of defence, as it
  is in the admin panel.

### 2.3 Login

`/dais/login` reuses `LoginForm` with a `portal="dais"` prop. After sign-in:

- cd/acd go to `/dais`;
- admin/eb go to `/admin`;
- if a dais user signs in at `/admin/login`, `signInAdmin` redirects them to `/dais`, so they never
  hit a "forbidden" loop.

## 3. Data model — migration `017_dais_portal.sql`

All timestamps are `timestamptz default timezone('utc', now())`. Every table has `created_by uuid
references profiles(id)` and an audit column where noted. Names use the repo's existing style.

### 3.1 Roles and assignments

```sql
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin','eb','reviewer','academics','cd','acd'));
-- handle_new_user(): add 'cd','acd' to the allow-list.

create table public.dais_assignments (
  profile_id   uuid primary key references public.profiles(id) on delete cascade,
  committee_id uuid not null references public.committees(id) on delete cascade,
  position     text not null check (position in ('cd','acd')),
  created_at   timestamptz not null default timezone('utc', now())
);
-- At most one CD per committee:
create unique index dais_one_cd_per_committee
  on public.dais_assignments (committee_id) where position = 'cd';

create or replace function public.my_dais_committee() returns uuid
  language sql stable security definer set search_path = public
as $$ select committee_id from public.dais_assignments where profile_id = auth.uid(); $$;
```

`profile_id` is the primary key, so one person can sit on only one committee.

### 3.2 Committee procedure settings

```sql
create table public.committee_rules (
  committee_id            uuid primary key references public.committees(id) on delete cascade,
  gsl_speaking_time_s     integer not null default 90,
  quorum_fraction         numeric not null default 0.3333,
  close_debate_majority   text not null default 'two_thirds' check (close_debate_majority in ('simple','two_thirds')),
  substantive_majority    text not null default 'simple'     check (substantive_majority in ('simple','two_thirds')),
  allow_present_and_voting boolean not null default true,
  allow_rights_of_explanation boolean not null default true,
  rights_time_s           integer not null default 30,
  security_council_veto   boolean not null default false,
  max_caucus_extensions   integer not null default 1,
  updated_at timestamptz not null default timezone('utc', now()),
  updated_by uuid references public.profiles(id)
);
```

If a committee has no row, the defaults are used: the data layer returns defaults rather than
needing a seed. Set `security_council_veto = true` for the UNSC.

### 3.3 Floor members ("Add more")

The **portfolio** stays the single identity of a delegation on the floor. Every list and ballot
references `portfolio_id`. Delegations the dais adds become portfolios with flags:

```sql
alter table public.portfolios
  add column if not exists added_by_dais boolean not null default false,
  add column if not exists is_observer   boolean not null default false;
```

- **Option (a)** in the spec, an existing country with no allotment, needs no insert. It is shown
  as a roll-call row with no delegate name.
- **Option (b)** inserts a portfolio with `added_by_dais = true` and, if chosen, `is_observer = true`.
- **Required follow-ups**, so dais additions do not leak elsewhere:
  - the merit engine (`lib/merit/allot.ts`) and seat counts skip `added_by_dais` and `is_observer` portfolios;
  - the public committee page's country list skips them;
  - the admin Committees page shows them with a "Dais" badge, and they can be removed there.

### 3.4 Sessions and roll call

```sql
create table public.dais_sessions (
  id            uuid primary key default gen_random_uuid(),
  committee_id  uuid not null references public.committees(id) on delete cascade,
  number        integer not null,
  label         text,                       -- "Day 2, morning"
  status        text not null default 'open' check (status in ('open','closed')),
  roll_call_saved_at timestamptz,
  opened_at     timestamptz not null default timezone('utc', now()),
  closed_at     timestamptz,
  opened_by uuid references public.profiles(id),
  closed_by uuid references public.profiles(id),
  unique (committee_id, number)
);
create unique index dais_one_open_session
  on public.dais_sessions (committee_id) where status = 'open';

create table public.roll_call_entries (
  session_id   uuid not null references public.dais_sessions(id) on delete cascade,
  portfolio_id uuid not null references public.portfolios(id) on delete restrict,
  status       text not null default 'absent'
               check (status in ('absent','present','present_voting')),
  arrived_late_at timestamptz,             -- set when marked present after roll_call_saved_at
  updated_at   timestamptz not null default timezone('utc', now()),
  updated_by   uuid references public.profiles(id),
  primary key (session_id, portfolio_id)
);
```

**Session start** is server action `startSession`, which runs inside one RPC (`start_dais_session(committee_id, label)`) so numbering and the single-open-session rule are atomic:

1. Insert a `dais_sessions` row with `number = max(number) + 1`.
2. Insert one `roll_call_entries` row (`absent`) for every active portfolio in the committee that
   either has a confirmed allotment or `added_by_dais = true`.
3. Copy the GSL queue forward if asked (§3.5).

**Transitions after `roll_call_saved_at`:**

| Change | Result |
|---|---|
| `absent` → `present` / `present_voting` | Allowed; sets `arrived_late_at`. |
| `present` → `present_voting` | Allowed. |
| Any change to `absent` | Allowed only before the save. After the save, a delegation that leaves stays recorded as present. This matches the convention that roll call is taken once. |

### 3.5 Speakers' lists (GSL and mod)

```sql
create table public.speaker_lists (
  id            uuid primary key default gen_random_uuid(),
  committee_id  uuid not null references public.committees(id) on delete cascade,
  session_id    uuid not null references public.dais_sessions(id) on delete cascade,
  kind          text not null check (kind in ('gsl','mod')),
  motion_id     uuid references public.motions(id) on delete cascade,  -- set when kind = 'mod'
  default_speaking_time_s integer not null,
  created_at timestamptz not null default timezone('utc', now()),
  check ((kind = 'mod') = (motion_id is not null))
);
-- one GSL per session:
create unique index speaker_lists_one_gsl on public.speaker_lists (session_id) where kind = 'gsl';

create table public.speaker_entries (
  id            uuid primary key default gen_random_uuid(),
  list_id       uuid not null references public.speaker_lists(id) on delete cascade,
  portfolio_id  uuid not null references public.portfolios(id) on delete restrict,
  position      numeric not null,          -- fractional ordering: insert between without renumbering
  speaking_time_s integer not null,
  status        text not null default 'queued'
                check (status in ('queued','speaking','done','removed')),
  -- timer (see §4)
  started_at    timestamptz,
  paused_at     timestamptz,
  elapsed_ms    integer not null default 0,
  ended_at      timestamptz,
  yield_type    text check (yield_type in ('chair','delegate','questions')),
  yield_to_portfolio_id uuid references public.portfolios(id),
  parent_entry_id uuid references public.speaker_entries(id),   -- a yielded-to speech
  kind          text not null default 'speech' check (kind in ('speech','yield','questions','rights')),
  added_by uuid references public.profiles(id),
  created_at timestamptz not null default timezone('utc', now())
);
create index speaker_entries_list_pos on public.speaker_entries (list_id, position);
```

- **The GSL is per session.** On `startSession` with `carryOverGsl = true`, every `queued` entry
  in the previous session's GSL is copied into the new GSL in the same order. The old list is not
  touched. Copied entries for countries that turn out absent stay in the queue but **cannot be
  started**: the UI shows them greyed out with "absent".
- **A mod list** is created when a mod motion passes. Its `default_speaking_time_s` is the motion's
  individual time. Being a different list is what keeps mod speakers off the GSL.
- **Speech log** = all entries with `status = 'done'`. The time used is the final `elapsed_ms`.
- **A yield to a delegate** creates a child entry (`kind = 'yield'`, `parent_entry_id`) with the
  leftover time and starts it immediately. **A yield to questions** creates a `kind = 'questions'`
  child with the leftover time. **Rights of explanation** after a vote use `kind = 'rights'` entries
  on the GSL, so they share the same timer UI.
- **Presence check.** The server actions `addSpeaker` and `startSpeaker` reject a portfolio whose
  `roll_call_entries.status = 'absent'` in the list's session. The same rule is a `before insert`
  trigger on `speaker_entries`, so it holds even if an action forgets.

### 3.6 Motions

```sql
create table public.motions (
  id            uuid primary key default gen_random_uuid(),
  committee_id  uuid not null references public.committees(id) on delete cascade,
  session_id    uuid not null references public.dais_sessions(id) on delete cascade,
  type          text not null check (type in (
                  'mod','unmod','cow','extend','open_gsl','set_speaking_time','set_agenda',
                  'introduce_document','divide_question','close_debate','suspend','adjourn',
                  'table_debate','resume_debate','other')),
  title         text,                     -- topic / document code / free text
  raised_by_portfolio_id uuid references public.portfolios(id),
  total_time_s  integer,                  -- mod, unmod, cow, extend, suspend
  speaking_time_s integer,                -- mod, set_speaking_time, open_gsl
  extends_motion_id uuid references public.motions(id),
  majority      text not null check (majority in ('simple','two_thirds','chair')),
  status        text not null default 'raised' check (status in (
                  'raised','passed','failed','withdrawn','dilatory','lapsed',
                  'in_progress','completed')),
  votes_for     integer, votes_against integer,
  -- caucus timer, same shape as speaker_entries (§4)
  started_at timestamptz, paused_at timestamptz, elapsed_ms integer not null default 0,
  extra_time_s  integer not null default 0,   -- added by extensions
  ended_at timestamptz,
  raised_at timestamptz not null default timezone('utc', now()),
  created_by uuid references public.profiles(id)
);
```

**Parameter rules**, enforced by a check constraint and mirrored in `lib/dais/validation.ts`:

| type | total_time_s | speaking_time_s |
|---|---|---|
| `mod` | required | required, ≤ total |
| `unmod`, `cow` | required | **must be null** |
| `extend` | required | null |
| `open_gsl`, `set_speaking_time` | null | required |
| `suspend` | optional | null |
| everything else (substantive) | **null** | **null** |

**Lifecycle:**

```
raised ──vote──▶ passed ──start──▶ in_progress ──time up / end──▶ completed
   │               └─(non-caucus types go straight to completed)
   ├──vote──▶ failed
   ├──▶ withdrawn / dilatory
   └──(another motion passed first)──▶ lapsed
```

- When a motion passes, the other `raised` motions in the queue become `lapsed`. The first one to
  pass is the one that runs.
- Only one caucus can be `in_progress` per session. This is enforced with a partial unique index on
  `(session_id) where status = 'in_progress' and type in ('mod','unmod','cow')`.
- An **extension** that passes adds `total_time_s` to the parent's `extra_time_s` and puts the
  parent back to `in_progress`. The number of extensions is capped by `committee_rules.max_caucus_extensions`.

### 3.7 Votes

```sql
create table public.votes (
  id            uuid primary key default gen_random_uuid(),
  committee_id  uuid not null references public.committees(id) on delete cascade,
  session_id    uuid not null references public.dais_sessions(id) on delete cascade,
  subject       text not null,            -- "DR 1.1 — Cybersecurity of critical infrastructure"
  motion_id     uuid references public.motions(id),
  kind          text not null check (kind in ('substantive','procedural')),
  method        text not null check (method in ('placard','roll_call')),
  majority      text not null check (majority in ('simple','two_thirds')),
  status        text not null default 'open' check (status in ('open','recorded','void')),
  -- snapshot at open, so later roll-call edits cannot change the base:
  eligible_count integer not null,
  -- results (placard totals or computed from ballots):
  yes_count integer, no_count integer, abstain_count integer,
  vetoed_by_portfolio_id uuid references public.portfolios(id),
  passed        boolean,
  void_reason   text,
  opened_at timestamptz not null default timezone('utc', now()),
  recorded_at timestamptz,
  recorded_by uuid references public.profiles(id)
);

create table public.vote_ballots (
  vote_id      uuid not null references public.votes(id) on delete cascade,
  portfolio_id uuid not null references public.portfolios(id),
  round        smallint not null default 1 check (round in (1,2)),
  choice       text not null check (choice in
               ('yes','no','abstain','pass','yes_rights','no_rights')),
  cast_at timestamptz not null default timezone('utc', now()),
  primary key (vote_id, portfolio_id, round)
);
```

- A **placard** vote uses only the counts on `votes`. Ballots are optional, for "recorded placard".
- A **roll-call** vote derives its counts from the ballots when it is recorded: the final choice per
  portfolio is the round-2 ballot if there is one, otherwise round 1.
- **Eligibility** is checked by a trigger on `vote_ballots`: the portfolio must not be an observer,
  and its roll-call status must not be `absent`.
- **Ballot rules**, also enforced by a trigger:
  - `abstain` is rejected when the roll-call status is `present_voting`, or for any procedural vote;
  - in round 2 only `yes`, `no`, `yes_rights` and `no_rights` are accepted;
  - a round-2 ballot requires a round-1 `pass`.
- `yes_rights` and `no_rights` count as yes and no. After the vote is recorded, the portal offers to
  queue `rights` entries for those countries.

### 3.8 Read-only record

- `dais_sessions.status = 'closed'` freezes the session. A trigger on every child table rejects
  insert, update and delete while the parent session is closed.
- **Reopen** is `reopen_dais_session(session_id, reason)`, callable by admin and eb only. It writes
  to `dais_audit_log` and sets the status back to `open`. It can only reopen if no other session in
  the committee is open.
- There are no hard deletes. `removed`, `withdrawn` and `void` replace deletion.

```sql
create table public.dais_audit_log (
  id bigint generated always as identity primary key,
  committee_id uuid not null, session_id uuid,
  actor uuid references public.profiles(id),
  action text not null,          -- 'session.reopen', 'vote.void', 'roll_call.save', …
  detail jsonb not null default '{}'::jsonb,
  at timestamptz not null default timezone('utc', now())
);
```

Server actions write audit rows for these actions:

- session start, close and reopen;
- roll-call save;
- vote recorded or voided;
- motion passed or failed.

### 3.9 RLS

For every `dais_*`, `roll_call_entries`, `speaker_*`, `motions`, `votes`, `vote_ballots` and `committee_rules` table:

```sql
-- dais: full access to own committee (child tables join through session/list/vote to committee_id)
create policy x_dais_all on public.<t> for all
  using (committee_id = public.my_dais_committee())
  with check (committee_id = public.my_dais_committee());
-- admin/eb: read everything; write only via security-definer RPCs (reopen/void)
create policy x_staff_select on public.<t> for select using (public.is_eb_or_admin());
```

- **Child tables** (`roll_call_entries`, `speaker_entries`, `vote_ballots`) have no `committee_id`
  column. Their policies use `exists (select 1 from dais_sessions s where s.id = session_id and
  s.committee_id = my_dais_committee())`, or the matching join for each table.
- **Dais roles also need `select`** on:
  - `committees` and `portfolios` for their own committee;
  - `allotments` for their committee;
  - `delegates`, limited to `full_name` and `institution` through a **view**
    `dais_floor_roster(committee_id, portfolio_id, country_name, is_p5, is_observer, added_by_dais,
    delegate_names text[], institutions text[])`. Granting `delegates` directly would expose emails,
    phones and payments.
- **Dais roles may `insert`** into `portfolios` for their own committee, but only with
  `added_by_dais = true`.
- **Grants:** follow `003_table_grants.sql` and `007_service_role_grants.sql`, i.e.
  `grant select, insert, update, delete … to authenticated, service_role`.

### 3.10 Realtime

To keep several dais laptops (and a later projector view) in sync:

```sql
alter publication supabase_realtime add table
  public.dais_sessions, public.roll_call_entries, public.speaker_entries,
  public.motions, public.votes, public.vote_ballots;
```

- The client component `useDaisLive(committeeId)` subscribes to `postgres_changes` filtered by
  `committee_id` or `session_id`, and calls `router.refresh()` debounced to 300 ms. Realtime respects
  RLS, so a dais user only receives their own committee's rows.
- If Realtime is unavailable, it falls back to polling with `router.refresh()` every 5 s while a
  timer runs.

## 4. Timers

Timers never tick on the server. Every running thing stores the same four fields, and every client
computes the remaining time from them.

```
duration_ms  = (speaking_time_s | total_time_s + extra_time_s) * 1000
running      = started_at != null && paused_at == null && ended_at == null
elapsed      = elapsed_ms + (running ? serverNow() - started_at : 0)
remaining    = duration_ms - elapsed          // negative = overtime
```

| Action | Server write |
|---|---|
| Start | `started_at = now()` |
| Pause | `elapsed_ms += now() - started_at; paused_at = now()` |
| Resume | `started_at = now(); paused_at = null` |
| End | Same as pause, plus `ended_at = now()`; set `status` |

- **`now()` is always the database clock.** Each action runs as an RPC that does the arithmetic in
  SQL, so two laptops with different clocks cannot disagree.
- **Clock offset.** The client learns its offset from the `server_now` that each RPC returns and
  applies it in `serverNow()`.
- **Rendering.** `components/dais/Countdown.tsx` renders with `requestAnimationFrame` and shows
  `mm:ss`:
  - **amber** at ≤ 10 s;
  - **red, with a `+mm:ss` overtime readout**, below 0.
- **The timer never auto-ends a speaker.** The dais ends the speech; overtime is logged.
- **Caucus total time** for mod, unmod and CoW is the motion's own timer. When it reaches 0 the UI
  shows **"Caucus time has elapsed"** with two buttons, **End caucus** and **Entertain extension**.
  It does not end the caucus by itself, because chairs sometimes let a speaker finish.
- **Mod lists** show two clocks: the current speaker's time, and the caucus total remaining. Total
  remaining keeps running between speakers.

## 5. Procedural logic — `lib/dais/procedure.ts`

All of this is pure functions, unit-testable and shared by server actions and the UI.

### 5.1 Attendance maths

```ts
members        = floor portfolios where !is_observer          // voting members on the roll
present        = entries where status in ('present','present_voting') && !observer
quorum         = Math.ceil(members * rules.quorum_fraction);  quorumMet = present >= quorum
simpleMajority(base)    = Math.floor(base / 2) + 1
twoThirds(base)         = Math.ceil(base * 2 / 3)
```

- The roll-call summary shows majorities computed against `present`, as a guide.
- The actual vote result uses the base from §5.3.

### 5.2 Motion order (most disruptive first)

`sortMotions()` gives the default voting order. The dais can override it by dragging.

1. `adjourn`
2. `suspend`
3. `table_debate` / `resume_debate`
4. `unmod`, then `cow`: longer `total_time_s` first
5. `mod`: longer `total_time_s` first, then longer `speaking_time_s` first
6. `extend`
7. `close_debate`
8. `divide_question`, `introduce_document`
9. `open_gsl`, `set_speaking_time`, `set_agenda`, `other`
10. Ties: earlier `raised_at` first.

This follows the common "most disruptive first" convention. MERITMUN's rulebook overrides it if it
differs (see spec §10). The order is one exported constant, so it is easy to change.

### 5.3 Vote result

```ts
function tally(v: { kind; majority; yes; no; abstain; ballots?; p5NoPortfolio? ; vetoEnabled }) {
  const base   = v.yes + v.no;                         // abstentions excluded
  const needed = v.majority === 'two_thirds' ? twoThirds(base) : simpleMajority(base);
  const vetoed = v.kind === 'substantive' && v.vetoEnabled && v.p5NoPortfolio != null;
  return { base, needed, passed: !vetoed && base > 0 && v.yes >= needed, vetoed };
}
```

- **Procedural votes:**
  - abstain is not allowed;
  - the counts must satisfy `yes + no ≤ present`;
  - the UI warns if `yes + no < present`, because every present member should vote on procedure,
    but it still lets the dais record the result.
- **Placard checks:**
  - `yes + no + abstain ≤ eligible_count`;
  - `abstain` must be 0 if no delegation is `present` (all are present-and-voting);
  - `abstain` must be 0 on procedural votes.
- **Roll-call order.** Order the eligible portfolios by `country_name` (locale `en`,
  `sensitivity: 'base'`). If the dais picks a start country, rotate the list so it comes first.
  Round 2 is the round-1 `pass` countries, in the same order.

## 6. Routes and files

```
app/dais/
  (auth)/login/page.tsx                  reuses LoginForm (portal="dais")
  (portal)/layout.tsx                    requireDaisSession(); DaisChrome (committee name, session pill, nav, theme)
  (portal)/page.tsx                      committee home: start/resume/close session
  (portal)/roll-call/page.tsx            + RollCallClient.tsx
  (portal)/gsl/page.tsx                  + GslClient.tsx
  (portal)/motions/page.tsx              + MotionsClient.tsx (queue, raise form, active caucus panel)
  (portal)/voting/page.tsx               + VotingClient.tsx (setup → placard | roll-call walker → result)
  (portal)/history/page.tsx              sessions list
  (portal)/history/[sessionId]/page.tsx  read-only record of one session (roll call, speeches, motions, votes)
  (print)/session/[sessionId]/page.tsx   printable session record (reuse PrintToolbar)

lib/dais/
  types.ts  auth.ts  data.ts (reads)  actions.ts (server actions)  procedure.ts (pure logic)
  validation.ts  timer.ts (serverNow, remaining)  demo-store.ts

components/dais/
  DaisChrome.tsx  SessionPill.tsx  Countdown.tsx  TimerControls.tsx
  SpeakerQueue.tsx (shared by GSL + mod)  CountryPicker.tsx (present-only search)
  RollCallRow.tsx  RollCallSummary.tsx  MotionForm.tsx  MotionQueue.tsx
  CaucusPanel.tsx  PlacardVoteForm.tsx  RollCallVoteWalker.tsx  VoteResult.tsx
  YieldDialog.tsx  useDaisLive.ts

app/admin/(dashboard)/team/…             role options cd/acd + committee select
app/admin/(dashboard)/committees/[id]/…  Dais, Sessions, Rules cards
```

### 6.1 Server actions (`lib/dais/actions.ts`)

Every action starts with `authorizeDaisAction` and returns `{ ok, message }`, which is the existing
convention.

| Area | Actions |
|---|---|
| Session | `startSession({ label, carryOverGsl })`, `closeSession()` |
| Roll call | `setRollCallStatus(portfolioId, status)`, `saveRollCall()`, `addFloorMember({ portfolioId } \| { countryName, isObserver })` |
| Speakers | `addSpeaker(listId, portfolioId, { position?, speakingTimeS? })`, `reorderSpeaker(entryId, beforeId \| afterId)`, `removeSpeaker(entryId)`, `setListSpeakingTime(listId, s)` |
| Timer | `timerStart(kind, id)`, `timerPause(kind, id)`, `timerResume(kind, id)`, `endSpeech(entryId, { yieldType, yieldToPortfolioId? })` |
| Motions | `raiseMotion(input)`, `recordMotionVote(motionId, { for, against })`, `setMotionStatus(motionId, 'withdrawn' \| 'dilatory')`, `startCaucus(motionId)`, `endCaucus(motionId)`, `logCowFloor(motionId, portfolioId)` |
| Votes | `openVote(input)`, `castBallot(voteId, portfolioId, choice, round)`, `recordPlacardVote(voteId, counts)`, `recordVote(voteId)`, `voidVote(voteId, reason)` |
| Admin | `reopenSession(sessionId, reason)` (admin/eb), `saveCommitteeRules(committeeId, rules)` (admin/eb/academics), and `createTeamMember` with `committeeId`, `updateDaisAssignment(profileId, committeeId, position)` |

Mutations call `revalidatePath('/dais/…')`. Realtime keeps other laptops in sync.

## 7. UI notes

- **Layout:** two columns at ≥ 1024 px. The left column is the working list (queue, roll call,
  ballots). The right column is the "stage": a big timer, the current speaker's country name, and
  the main controls.
- **Mobile layout:** a single column, usable on a tablet, but the target is a laptop.
- **Keyboard shortcuts**, shown in a `?` overlay:

  | Key | Action |
  |---|---|
  | Space | Start or pause |
  | `E` | End speech |
  | `N` | Next speaker |
  | `/` | Focus the country search |
  | `P` / `V` / `A` | Present / Present and voting / Absent, on the roll-call row in focus |
  | `Y` / `N` / `A` / `S` | Yes / No / Abstain / Pass, in the roll-call vote walker |

- **Session pill:** always shown in the chrome. It reads "Session 3 · Open since 10:05", or "No open
  session" with a **Start** button. Pages that need an open session show an empty state that links
  back to `/dais` when none is open.
- **Visual language:** follows `DESIGN.md` and the admin panel's dense ops style. The timer uses the
  display face with tabular numerals. The amber and red timer states also change an icon and a
  label, so the state does not depend on colour alone.
- **Errors:** use the house pattern, with no more than three sentences, saying what happened, why,
  and what to do. Example: *"Pakistan is marked absent in Session 3. Only present delegations can
  join the speakers' list. Mark them present in Roll call first."*

## 8. Edge cases

| Case | Handling |
|---|---|
| A delegate's allotment changes mid-conference | Roll-call rows key on the portfolio, so history keeps the country. The names shown come from the current roster view. The printed session record stores names at close time (`detail` snapshot in the audit log). |
| A country added by the dais is later allotted properly by the EB | It is the same portfolio, so the merit engine skips it. The EB allots it manually. |
| Two dais laptops press Start on the same speaker | The RPC updates only when `started_at is null`. The second call is a no-op and returns the current state. |
| The browser is closed mid-speech | The timer keeps "running" in the DB. When the page is reopened it shows the correct remaining time or overtime. |
| A motion is raised by a country that later turns out absent | Validation fails at raise time; the proposer must be present. |
| A session is closed while a caucus or speech is running | `closeSession` ends all running timers first, then closes. |
| A double-delegate country | One roll-call row, one ballot, two names. Either delegate can be added to a speakers' list, which still shows the country. |
| A P5 country is absent from a UNSC vote | There is no veto from an absent member. Only a cast "no" or "no_rights" vetoes. |
