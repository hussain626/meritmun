# MERITMUN III — Dais Portal: Build Plan

The order the portal described in [specs-daisportal.md](specs-daisportal.md) gets built in, using
the design in [details-daisportal.md](details-daisportal.md).

Each phase ends in something that works and can be demonstrated. Phases 1–2 are the foundation and
must land first. After that, the phases follow the order of a real session:

1. roll call,
2. GSL,
3. motions,
4. voting.

**Before starting:** settle the open questions in spec §10 with the Secretariat. Most of them only
change defaults in `committee_rules`, but #1 (CoW mechanics) and #7 (ACD powers) change the UI.

---

## Phase 0 — Prep (½ day)

- [ ] Read `node_modules/next/dist/docs/01-app/` guides on route groups, layouts, server actions
      and `proxy.ts` before writing route code (required by `AGENTS.md`).
- [ ] Get answers to spec §10, or record that we are going with the defaults.
- [ ] Add the dais portal to `context/architecture.md`, under the folder structure and the
      Supabase Realtime note. No new dependencies are needed.

## Phase 1 — Accounts, auth and the empty portal (1–1½ days)

**Migration `017_dais_portal.sql`, part 1:**
- [ ] Add `cd` and `acd` to the `profiles.role` check and to the `handle_new_user()` allow-list.
- [ ] Create the `dais_assignments` table, the one-CD-per-committee index and `my_dais_committee()`.
- [ ] Create `committee_rules` with its RLS: admin, eb and academics write; dais read own; staff read.
- [ ] Create the `dais_floor_roster` view and its grants.

**Code:**
- [ ] `lib/dais/types.ts`, `lib/dais/auth.ts` (`requireDaisSession`, `authorizeDaisAction`), and
      demo-mode support (`DEMO_ROLE=cd` plus a demo committee).
- [ ] `proxy.ts`: gate `/dais/*` except `/dais/login`.
- [ ] `signInAdmin`: send cd and acd users to `/dais`.
- [ ] `/dais/login`: reuse `LoginForm`.
- [ ] `/dais` layout: `DaisChrome` with the committee name, nav and theme toggle.
- [ ] Admin **Team** page:
  - CD and ACD in the role select;
  - a **Committee** select, shown and required for those roles;
  - `createTeamMember` inserts `dais_assignments` and rolls back on failure;
  - `updateDaisAssignment`;
  - a "Dais" column.
- [ ] Admin **Committee detail**: **Dais** card (read-only list) and **Rules** card (form).

**Done when:**
- An admin creates a CD for UNSC and an ACD for DISEC.
- Each signs in at `/dais/login` and sees only their own committee's name.
- Opening `/admin` sends them back to `/dais`.
- An existing Reviewer or EB login is unaffected.

## Phase 2 — Sessions and roll call (1½–2 days)

**Migration `017`, part 2:**
- [ ] Add `portfolios.added_by_dais` and `portfolios.is_observer`.
- [ ] Create `dais_sessions`, `roll_call_entries`, `dais_audit_log`, the closed-session freeze
      trigger and the RLS policies.
- [ ] Create the RPCs `start_dais_session` and `reopen_dais_session`.

**Code:**
- [ ] `lib/dais/procedure.ts`: attendance maths (quorum, majorities), with unit tests.
- [ ] `/dais` home: start session with an optional label, resume, close, and the session pill.
- [ ] `/dais/roll-call`:
  - rows from the floor roster;
  - three-way status buttons with keyboard shortcuts;
  - "Show countries without delegates";
  - **Add more** (existing country, or new country / observer);
  - **Save roll call**, then the summary card, then late-arrival marking;
  - **Previous sessions** list, read-only.
- [ ] `/dais/history` and `/dais/history/[id]`: roll-call part only for now.
- [ ] Exclude `added_by_dais` and `is_observer` portfolios from:
  - the merit engine (`lib/merit/allot.ts`);
  - seat counts (`lib/admin/seat-matrix.ts`);
  - the public committee country list.

  Show them with a "Dais" badge in the admin Committees page.
- [ ] Admin Committee detail: a **Sessions** card listing sessions read-only, with Reopen for
      admin and eb.

**Done when:**
- The dais runs roll call for Session 1, saves it, closes it, and starts Session 2. Session 1's roll
  call is unchanged and viewable.
- A late arrival is recorded with a time.
- An observer added in Session 1 appears again in Session 2.
- A second browser can't open a second session while one is open.

## Phase 3 — Timers and the GSL (2 days)

**Migration `017`, part 3:**
- [ ] Create `speaker_lists` (after `motions` in the file, or add the `motion_id` foreign key later
      with `alter table`), `speaker_entries` and the presence trigger.
- [ ] Create the timer RPCs (`dais_timer_start`, `dais_timer_pause`, `dais_timer_resume`,
      `dais_end_speech`), which use the database clock and return `server_now`.
- [ ] Add the dais tables to the `supabase_realtime` publication.

**Code:**
- [ ] `lib/dais/timer.ts` (`serverNow`, `remaining`), `Countdown`, `TimerControls`.
- [ ] `SpeakerQueue` (shared), `CountryPicker` (present-only), `YieldDialog`.
- [ ] `/dais/gsl`:
  - set the default time;
  - add speakers (end or next);
  - reorder and remove;
  - start, pause, resume and end, with the yield choice;
  - the speech log underneath.
- [ ] Carry the GSL over when a session starts (a checkbox in the Start dialog).
- [ ] `useDaisLive`: Realtime subscription with a polling fallback.

**Done when:**
- An absent country can't be added, from the UI or from a direct action call.
- A paused timer shows the same remaining time after a refresh and on a second laptop.
- Yield to delegate starts the leftover time for the chosen country.
- Overtime shows `+0:07` in red and is logged.

## Phase 4 — Motions and caucuses (2 days)

**Migration `017`, part 4:**
- [ ] Create `motions` with the parameter check constraint and the one-running-caucus index.

**Code:**
- [ ] `lib/dais/validation.ts`: per-type parameter rules, with unit tests.
- [ ] `lib/dais/procedure.ts`: `sortMotions()` (most disruptive first), with unit tests.
- [ ] `/dais/motions`:
  - **raise form**: the fields change by type, and substantive types have no time fields;
  - **queue**: sorted, draggable, with withdraw and dilatory;
  - **For / Against vote** on each motion, with the majority applied automatically;
  - passing one motion lapses the rest.
- [ ] **CaucusPanel:**
  - **mod**: its own speakers' list, with the individual time and the proposer offered first;
    shows the speaker clock and the caucus total clock;
  - **unmod / CoW**: one total countdown, plus the CoW "floor passed to" log;
  - **expiry prompt**: end the caucus, or entertain an extension, capped by `max_caucus_extensions`;
  - **ending a caucus** returns the dais to the GSL.

**Done when:**
- A passed mod's speakers never show on the GSL.
- An unmod can't take speakers.
- "Close debate" at 25/40 fails under two-thirds.
- Three queued motions sort with the unmod first, then the longer mod, then the shorter mod.

## Phase 5 — Voting (2 days)

**Migration `017`, part 5:**
- [ ] Create `votes` and `vote_ballots`, with the eligibility and ballot-rule triggers.

**Code:**
- [ ] `lib/dais/procedure.ts`: `tally()`, the veto check and roll-call ordering, with unit tests.
- [ ] `/dais/voting`:
  - **setup**: subject, procedural or substantive, method, majority (defaulted from the rules);
  - **placard**: For, Against and Abstain counts with validation, or a recorded placard vote by
    ticking countries;
  - **roll-call walker**: alphabetical or from a chosen start country, with Yes, No, Abstain,
    Pass and the "with rights" choices; abstain is blocked for present-and-voting; then round 2
    for passes;
  - **result**: base, majority needed, Passes or Fails, and the veto banner;
  - **record**, or **void and re-run**;
  - **"Queue rights of explanation"**, which adds `rights` entries on the GSL.
- [ ] History: votes, with each country's position for roll-call votes.

**Done when:**
- The four voting acceptance checks in spec §6.4 pass.
- A voided vote and its re-run both appear in history.

## Phase 6 — Records, print and polish (1 day)

- [ ] `/dais/history/[sessionId]`: full record (roll call, speeches, motions, votes).
- [ ] Printable session record using `PrintToolbar`.
- [ ] Keyboard shortcut overlay. Check focus order and 44 px targets (`context/ui-rules.md`).
- [ ] Empty, error and loading states for every dais route.
- [ ] Both themes, at 1280 × 800 (laptop) and 1920 × 1080 (projector mirror).
- [ ] Update `context/progress-tracker.md`, and fix the out-of-date "no database / no auth" lines
      in `PRODUCT.md`.

## Testing

- **Unit tests** for `lib/dais/procedure.ts`, `validation.ts` and `timer.ts`. These are pure
  functions: majorities at edge bases (0, 1, 2, 3, 40), veto, sort order, pass-then-round-2,
  parameter rules. There is no test runner in the repo yet. Add a minimal Node test file
  (`node --test`) rather than a new dependency, and record it in `architecture.md`.
- **Database checks:** a SQL script in `supabase/` that tries the forbidden writes as a dais user
  and expects each one to fail:
  - another committee's session;
  - an absent speaker;
  - an abstain from a present-and-voting delegation;
  - an edit to a closed session.
- **End-to-end run in the browser preview** in demo mode, then against Supabase. Run a mock
  20-minute session:
  1. roll call;
  2. three GSL speakers, including a yield;
  3. raise three motions;
  4. pass a mod, run two speakers, let it expire, extend it;
  5. an unmod;
  6. close debate;
  7. a roll-call vote with a pass and a with-rights vote;
  8. close the session;
  9. start Session 2 and confirm Session 1 is intact.
- **Two-laptop check:** a second browser profile signed in as the ACD. Timers and queues stay in
  sync within about a second.

## Rollout

1. Apply `017` in the Supabase SQL editor. Split it into `017a` to `017e` if it is applied phase by
   phase, as with `run-011-to-014.sql`.
2. Create the dais accounts from `/admin/team` a few days before the conference, and have each CD
   sign in once.
3. Run a **dais training session** using the mock-session script above, on a test committee.
4. On the day, print roll-call sheets (`/admin/roll-call`) per committee as the offline fallback.

## Estimate

About **10–11 working days** for one developer, including Phase 0 and testing. Phases 3–5 are the
bulk of the work. Phase 6 can shrink if time is short, because the record pages are read-only views
over data that already exists.
