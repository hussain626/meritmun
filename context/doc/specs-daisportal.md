# MERITMUN III — Dais Portal: Product Spec

**What this is:** a separate, sign-in-only portal where each committee's **Committee Director (CD)** and
**Assistant Committee Directors (ACDs)** run their committee during sessions: roll call, the
General Speakers' List (GSL), motions and caucuses, and voting.

Companion docs:
- [details-daisportal.md](details-daisportal.md): how it works under the hood (data model, auth, timers, voting maths).
- [build-plan-daisportal.md](build-plan-daisportal.md): the order it gets built in and how each phase is checked.

---

## 1. Goals

1. The dais runs an entire committee session from one laptop, without paper, spreadsheets or a separate timer app.
2. Every roll call, speakers' list, motion and vote is **saved per session** and stays readable afterwards. Session 1 is never overwritten by Session 2.
3. The portal enforces the procedural rules the dais would otherwise check by hand:
   - only present delegations get on a speakers' list;
   - a delegation marked "present and voting" cannot abstain;
   - two-thirds and simple majorities are computed for the dais;
   - a P5 "no" counts as a veto in the Security Council.
4. Admins create dais accounts from the existing admin panel. A dais account can only ever see its own committee.

## 2. Non-goals (this version)

- Delegates do not log in. There is no delegate-facing app, chat, note passing or document submission.
- No crisis-committee tooling (crisis updates, directives, backroom).
- No award or scoring sheets. A later version could build these on top of the speech log (see §9).
- No public projector display page in v1. The data model allows one later (see §9).
- No offline mode. The portal needs a connection. Paper roll-call sheets (`/admin/roll-call`) remain the fallback.

## 3. Users and roles

| Role | Who | Can do |
|---|---|---|
| **CD** (Committee Director) | Chairs the committee. 1 per committee. | Everything in their committee's portal. |
| **ACD** (Assistant Committee Director) | Supports the CD. 1–3 per committee. | Everything in their committee's portal. v1 gives ACDs the same powers as the CD, because on the day they often swap who drives the laptop. |
| **Admin / EB** (existing roles) | Secretariat | Create, assign and remove dais accounts. Read any committee's session records from the admin panel. They do **not** need to sign in to the dais portal. |

A dais account belongs to **exactly one committee**. Moving someone to another committee is an
admin edit. CDs and ACDs never see the admin panel's registrations, payments, pricing or team pages.

## 4. Where it lives

- Portal at **`/dais`**, with its own sign-in page at **`/dais/login`**. It does not share the admin panel's navigation.
- A dais user who opens `/admin/*` is sent to `/dais`. An admin who opens `/dais` sees a committee picker in read-only mode.
- Same brand and dark-default theme as the admin panel. The layout is built for **one laptop, on a desk, possibly mirrored to a projector**: large timer, large current-speaker name, controls reachable without scrolling.

### Portal navigation

```
/dais                 Committee home: current session card, "Start session N" / "Resume"
/dais/roll-call       Roll call for the current session + past sessions
/dais/gsl             General Speakers' List
/dais/motions         Motion queue + active caucus (mod speakers / unmod & CoW countdown)
/dais/voting          Procedural & substantive votes (roll-call or placard)
/dais/history         Read-only record of every past session
```

## 5. Core concept: the session

A **session** is one sitting of the committee, for example "Session 3, Day 2, morning".

- The dais presses **Start session**. This creates Session N (numbered per committee) and opens its roll call.
- While the session is open, GSL, motions and votes are recorded against it.
- **End session** closes it. A closed session is read-only (§8 covers the one exception).
- Only **one open session per committee** at a time.
- The GSL is the committee's running list across sessions. When a new session starts, the dais chooses whether to **carry over** the queued speakers or clear the list (§6.2).

## 6. Features

### 6.1 Roll call

**Purpose:** record who is in the room at the start of each session. Attendance decides who can speak and vote.

- The list holds every **confirmed allotment** in the committee, one row per country (portfolio), sorted alphabetically by country name, which is how the chair calls it.
  - In double-delegate committees (for example the UNSC), the row shows both delegates' names, but the country is marked present once.
  - Countries with no delegate allotted are hidden by default. A toggle shows them, so a delegate who gets a seat on the day can be added.
- Each row has three buttons:

  | Status | Meaning |
  |---|---|
  | **Present** | May speak. May vote yes, no or **abstain** on substantive votes. |
  | **Present and voting** | May speak. Must vote yes or no on substantive votes. **Cannot abstain.** |
  | **Absent** | Default. Cannot be added to speakers' lists or vote. |

- **Add more.** The dais can add a delegation that is not on the allotment list:
  - (a) an existing committee country with no allotment, for example a delegate placed by the EB on the day;
  - (b) a new country or observer typed in by name, for example "Holy See (Observer)". Observers can speak but **cannot vote** on substantive matters.

  Additions belong to the committee, not just the session, so they show up again in later roll calls. Each addition is marked *added by dais*.
- **Late arrivals.** After the roll call is saved, a delegation that arrives late can still be marked present. They send a note to the chair, who records it. The row shows *arrived late, 10:42*. Changing a delegation's status from present to present-and-voting is also allowed mid-session, but not the other way round.
- **Save roll call** freezes the initial roll call and shows a summary:
  - Present: 38 / 45
  - Present and voting: 12
  - Quorum: met (one-third of members needed; adjustable)
  - Simple majority: 20
  - Two-thirds majority: 26
- **Previous sessions** list every earlier roll call (date, time, counts) and open read-only. Nothing in a past roll call can be edited.

**Acceptance:**
- Starting Session 4 never changes the stored roll calls of Sessions 1–3.
- The counts and majorities shown match the saved roll call plus any late arrivals.

### 6.2 General Speakers' List (GSL)

**Purpose:** the formal debate queue. When "the floor opens", the dais takes speakers and runs them one at a time.

- **Speaking time** is set per speaker, defaulting to the committee's GSL time (90 seconds). The dais can change the default for the list, or override it for a single entry.
- **Add speaker.** A search box lists **only delegations that are present** in the current session's roll call. Absent countries do not appear. Observers may be added, as observers can speak.
  - Adding the same country twice is allowed, as most rulebooks allow it as long as they are not back to back. The portal warns but does not block.
- **Queue controls:** drag to reorder, remove, and "Add to end" or "Add next".
- **Running a speaker:**
  - Start, Pause, Resume and End. A big countdown shows the time left. It turns amber at 10 seconds left and red, counting into overtime, past zero.
  - On **End**, the dais records what happened to leftover time:
    - **Yield to the Chair** (default; the time is lost);
    - **Yield to another delegate** (pick a present delegation; the remaining time starts for them);
    - **Yield to questions** (a "Questions" timer runs for the remaining time).
- **Speech log.** Every finished speech is logged with country, list, start and end time, time used and yield. This feeds history and any future awards sheet.
- **Interrupt for a motion.** When the floor opens for motions, the dais goes to Motions. The GSL keeps its queue and current position, and the dais returns to it when the caucus ends.

**Acceptance:**
- A country marked absent cannot be added, from the UI or by calling the server action directly.
- A paused timer resumes from the same point after a page refresh or on a second dais laptop.

### 6.3 Motions

**Purpose:** record every motion raised, vote on it, and run the ones that pass.

**Raising a motion.** The dais picks the **type**, the **delegation that raised it** (present delegations only), and the type's parameters:

| Motion | Parameters | Default vote needed |
|---|---|---|
| **Moderated caucus (Mod)** | Topic, **total time**, **individual speaking time** | Simple majority |
| **Unmoderated caucus (Unmod)** | **Total time** only | Simple majority |
| **Consultation of the Whole (CoW)** | **Total time** only; optional topic | Simple majority |
| Extend previous caucus | Extra time (once per caucus) | Simple majority |
| Open GSL / Set speaking time | Speaking time | Simple majority |
| Set the agenda | Topic | Simple majority |
| Introduce draft resolution / amendment | Document code (e.g. DR 1.1, A1) | Chair's discretion / simple majority |
| Divide the question | Clauses | Simple majority |
| Close debate / Move into voting procedure | none | **Two-thirds** |
| Suspend / Adjourn the meeting | Optional duration | Simple majority |
| Table the debate / Resume debate | none | Two-thirds |
| Other | Free-text title, majority chosen by dais | Simple majority |

- Time parameters only apply to caucus-type motions. **Substantive motions** (introduce, divide, close debate, move into voting) **have no time parameters** and the form does not ask for them.
- The thresholds above are defaults taken from common rules of procedure. Each committee can change them in a small **Rules** panel, because MERITMUN's own rulebook decides.

**Motion queue.** When the floor is open, several motions are usually raised. They all go in a
queue showing type, proposer and parameters. The dais can sort the queue by **most disruptive
first**, which is the order they are normally voted on (§details 5.2). The dais can also reorder
the queue by hand, or mark a motion "ruled dilatory" or "withdrawn".

**Voting on a motion.** Each procedural motion gets a quick **placard vote**: For and Against
counters, with no abstentions on procedural matters. The portal applies the required majority
and marks the motion **Passed** or **Failed**. The first motion that passes is run, and the
remaining queued motions lapse and are kept in the log.

**Running a passed caucus:**

- **Mod:** opens a **moderated speakers' list that is separate from the GSL**.
  - It has the motion's individual speaking time, present delegations only, and the same Start, Pause and End controls as the GSL.
  - The proposer is offered the **first speaking slot** (and optionally the last), which is the common convention.
  - A second timer counts the **total caucus time** down. When it runs out the caucus ends, even if speakers are still queued.
  - Yields are not used in a moderated caucus. The End button just ends the speech.
- **Unmod / CoW:** no speakers' list, only one large **total-time countdown** with Pause and End early.
  - A CoW also has a simple optional "floor passed to…" log, because in a CoW delegates hand the floor to each other. The dais can record who spoke, but no timer runs per person.
- **Extension:** when a caucus expires the dais can open the floor to an extension motion. If it passes, time is added to the same caucus. Only one extension per caucus is allowed by default.
- When the caucus ends, the portal returns the dais to the GSL.

**Acceptance:**
- A mod's speakers never appear on, or change, the GSL.
- An unmod or CoW cannot be given speakers or individual times.
- A motion to close debate does not pass with 25 of 40 votes when two-thirds is required.

### 6.4 Voting

**Purpose:** the final, recorded vote on draft resolutions and amendments (substantive voting), plus any procedural vote the dais wants a full record of.

- **Start a vote:**
  - choose **what** is voted on: a resolution or amendment code and title, or a motion from the queue;
  - choose the **method**: **Placard** or **Roll call**;
  - choose the **majority**: simple or two-thirds; substantive votes default to simple, and the committee's rules can override this.
  - Eligible voters are **present, voting members** from the current session's roll call. Observers and absent delegations are listed greyed out and cannot vote.
- **Placard method:** the dais counts placards and enters three numbers, **For**, **Against** and **Abstain**. Abstain is only allowed if at least one "present" delegation exists.
  - The portal checks that the total does not exceed the number of eligible voters, then computes the result.
  - Optionally, the dais can tick countries instead of typing numbers, which gives a recorded placard vote.
- **Roll-call method:** the portal walks the eligible countries **in alphabetical order**. The CD can choose to start from a random country, which some conferences do. For each country the dais clicks one of:
  - **Yes**, **No**, **Abstain** (blocked for "present and voting"), or **Pass**;
  - **Yes with rights** or **No with rights**, if the committee allows rights of explanation.
  - **Pass** sends the country to a **second round** at the end. In the second round the country must vote **Yes or No**; it cannot pass again or abstain.
  - After all votes, delegations that voted "with rights" are listed for their right of explanation, on a 30-second timer by default.
- **Result screen:**
  - the For, Against and Abstain tally;
  - the majority needed, computed from members **present and voting**, so abstentions do not count against;
  - **Passes** or **Fails**;
  - in a committee flagged *Security Council*, any **P5 "No" on a substantive vote** is a veto and the resolution fails, whatever the tally;
  - a printable record of how every country voted, for the roll-call method.
- **Votes are final** once the dais presses **Record result**. If a mistake was made, the vote is
  **voided** with a reason and re-run, and both records are kept.

**Acceptance:**
- A "present and voting" country cannot abstain in a roll-call vote.
- A country that passed must vote Yes or No in round two.
- The tally excludes abstentions from the majority base.
- A P5 "No" fails a substantive vote in a Security Council committee.

## 7. Admin panel changes

On the existing **Team** page (`/admin/team`):

- New roles **CD** and **ACD**. These are separate from the existing Admin, EB, Reviewer and Academics roles.
- **Create dais account:** name, email, temporary password, role (CD or ACD), and **committee** (required).
  - One CD per committee; the UI warns if a CD already exists.
  - Any number of ACDs.
- Change committee, reset password and remove account, with the same rules as other team members.
- A **"Dais" column or filter** on the Team page shows who sits on which dais.

On the **Committee detail** page (`/admin/committees/[id]`):

- A **Dais** card lists the CD and ACDs for that committee.
- A **Sessions** card is a read-only list of the committee's session records, for EB oversight and dispute checks.
- A **Rules** card holds the committee's procedural settings:
  - default GSL time;
  - quorum fraction;
  - thresholds;
  - "allow rights of explanation";
  - "Security Council veto".

  Academics and EB can edit it.

The existing printed roll-call sheet stays as the paper backup.

## 8. Rules that protect the record

- Closed sessions are read-only for CDs and ACDs. **Admin and EB** can reopen a session to fix a mistake. The reopen is logged with who and why.
- Nothing is hard-deleted from a session. Speakers are "removed" (struck through), motions "withdrawn", and votes "voided".
- Every write records **who** did it and **when**. Disputes like "the chair skipped us" or "our vote was recorded wrong" can be settled from the log.

## 9. Later (designed for, not built)

- **Projector view** (`/dais/display`): a read-only, full-screen timer, current speaker and next three speakers, driven live from the same data.
- **Awards helper:** speech counts and time per delegation from the speech log, plus dais notes per delegate.
- **Delegate-facing "am I on the list" view.**
- **Crisis tools.**

## 10. Open questions for the Secretariat

These are the things that MERITMUN's own rules of procedure should settle. Until they are answered, the portal uses the defaults marked above.

1. **CoW mechanics.** Our default treats CoW like an unmod: total time only, with no individual speaking time and no list. Some rulebooks run it as a self-moderated discussion where delegates pass the floor; others cap it at 10 minutes, extendable once to 20 total. Which applies at MERITMUN?
2. **Close debate threshold.** Two-thirds (most common) or simple majority?
3. **Quorum.** One-third of members present (common), or a majority?
4. **Present vs present-and-voting.** Do we use both statuses, or only "present"?
5. **Rights of explanation** in roll-call votes: allowed? For how long?
6. **Yields on the GSL.** Which of the three (Chair, delegate, questions) are in use?
7. **ACD powers.** Should any action (recording a final vote, ending a session) be CD-only?
8. **Double-delegate committees.** One placard per country is assumed (both delegates share a vote). Confirm.
9. **Observers.** Are any planned (Press Corps, NGOs)? Can they speak in mods?

## 11. Research notes and sources

MUN rules differ between conferences. The defaults in this spec follow the most common pattern
across the rulebooks below, and every threshold is a committee setting rather than hard-coded.

- **Roll call statuses.** "Present" may abstain; "present and voting" may not. ([NMUN voting handout, Valdosta State](https://www.valdosta.edu/academics/mun/documents/nmun-voting-procedure-handout.pdf))
- **Roll-call votes.** Countries are called alphabetically. A delegation that passes must vote yes or no when called again. "With rights" allows a short explanation after the vote. ([Model Diplomat glossary: roll-call vote](https://modeldiplomat.com/learn/glossary/motion-for-a-roll-call-vote), [motion for roll call vote](https://modeldiplomat.com/learn/glossary/motion-for-roll-call-vote))
- **Placard voting** is the default for most votes; roll call is optional and at the chair's discretion. ([Model Diplomat](https://modeldiplomat.com/learn/glossary/motion-for-a-roll-call-vote), [BYU MUN Parli Pro 101](https://kennedy.byu.edu/0000017f-fbbe-dc15-abff-fbffca130000/byumun32parlipro101-pdf))
- **Mod and unmod caucus mechanics.** A mod has a total time and a speaking time, and the chair calls speakers in place of the speakers' list; an unmod suspends the rules. ([UMass Lowell MUN rules](https://www.uml.edu/FAHSS/Model-UN/Resources/Rules-of-UMLMUN.aspx))
- **Consultation of the Whole.** Rules are suspended for an informal discussion. It is capped at 10 minutes, extendable once to 20, and passes by simple majority. ([UFS MUN Rules of Procedure](https://events.ufs.ac.za/event/3440/attachments/277/527/MUN_Rules_of_Procedure.pdf), [MUNI guide to the rules](https://mun.fss.muni.cz/media/4130860/guide-to-the-rules.pdf))
- **Procedural vs substantive votes.** Closure of debate and division of the question commonly need two-thirds, with abstentions excluded from the base. ([Model Diplomat: substantive vote](https://modeldiplomat.com/learn/glossary/motion-for-substantive-vote), [procedural voting](https://modeldiplomat.com/learn/glossary/procedural-voting-procedure), [UN GA Rules of Procedure](https://www.un.org/en/node/228888))
- **Order of precedence of motions.** This is conference-specific; NMUN and GTMUN publish ranked lists. ([NMUN short form](https://www.nmun.org/assets/documents/nmun-rules-short.pdf), [GTMUN 2024](https://gtmun.gatech.edu/wp-content/uploads/2024/10/GTMUN-2024-Rules-of-Parliamentary-Procedure.pdf), [LUMUN Rules of Procedure](https://lumun.lums.edu.pk/wp-content/uploads/2024/12/Rules-Of-Procedure.pdf), the nearest Pakistani reference)
- **Existing chair tools**, for feature comparison. MUN Command has live speakers' lists, mode switching, timers, a motion queue, roll call and voting. wxMUN automatically calculates substantive votes, including veto rules. ([MUN Command](https://mymun.com/mun-command), [wxMUN](https://sourceforge.net/projects/wxmun/), [ODUMUNC Chair Tools](https://sourceforge.net/projects/odumunc-chair-tools/))
