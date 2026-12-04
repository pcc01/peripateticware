# Spec v1: spontaneous discovery — Peri grounded in a place nobody pre-authored

Repo: pcc01/peripateticware. For a Claude Code agent. Companion to
**PERI_OFFLINE_SPEC_v2.md**, not a replacement — that spec makes offline Peri
work well for a *pre-authored* activity; this one closes the remaining gap
between the marketing ads (peripateticware.com creatives: Redwood Forest,
Eiffel Tower, Grand Canyon, Chrysler Building, Golden Gate, a mushroom on the
forest floor, Cliff Palace, a glacier ice cave) and the current product: every
one of those ads shows a student standing *somewhere nobody set up in
advance* and Peri already has a grounded question. Today that requires a
teacher or homeschool parent to have created an `Activity` for that exact
place first. Written from a read-only research pass (see below); each
"Verify" item must be checked against the code before editing.

## Requirement

A student (or homeschool parent) can stand at an unplanned place, tap one
button, and get a real, place-grounded Peri question within seconds — with no
teacher having authored anything for that location beforehand. It must not
weaken any existing safety invariant in this codebase, cost the hosting org
an unbounded AI bill, or regress the "never send a coordinate by default"
privacy posture `WAYFINDING_CONSENT_LADDER.md` already established for a
different feature.

## What the code shows about this today (verified read-only pass)

- **Every Peri question is currently activity-scoped.** Live chat
  (`routes/inference.py`'s `/chat`) and the offline script
  (`Activity.peri_script`) both key off a `location_name` +
  `location_wiki_data` that live on a pre-existing `Activity` row. There is no
  path from "GPS coordinate" to "grounded Peri question" that doesn't pass
  through creating a full `Activity` first.
- **The closest existing "student creates something" feature is a different
  shape entirely.** `routes/proposals.py` + `mobile/app/(tabs)/propose.tsx`
  ("Reverse Scavenger Hunt"): a student writes a free-text challenge
  (`title`, `challenge_description`, `location_hint` as a string like "any
  stream" — not lat/lng, not wiki-grounded), submits via `POST
  /api/v1/proposals`, and a teacher must approve it
  (`POST /teacher/proposals/{id}/approve`,
  `routes/student_activities.py:1536-1561`) before it becomes a real
  `Activity` (with `is_student_proposed=TRUE`,
  `proposed_by_student_id` set). Async, text-only, teacher-gated — not a
  foundation to build on, but evidence the product already has a concept of
  student-initiated content with a review step.
- **The hard part — place lookup from a coordinate — is already fully
  built**, just never wired to a student-facing spontaneous flow:
  `POST /api/v1/locations/search` (`routes/privacy_locations.py:280`) takes
  `latitude`/`longitude`/`radius_meters` and returns candidate named places;
  `GET /locations/{place_id}/enrich` (`:385`) returns `description`,
  `keywords`, `architect_or_artist`, `historical_significance`,
  `wikidata_id`, `content_language`, `source` (→ `aiGenerated` when
  `'ai_generated'`) — the exact shape mobile's `LocationWikiData` already
  expects (`mobile/src/api/activities.ts`). Pipeline: OSM → Wikidata →
  Wikipedia → AI fallback, cached after the first lookup.
- **That router has no auth gate at all today** — `routes/privacy_locations.py`
  has no `dependencies=[Depends(get_current_user)]` and neither endpoint
  takes a `current_user` param. Pre-existing gap, not introduced by this
  spec, but this spec is what would put real mobile-app traffic through it
  for the first time, so closing it is a prerequisite here (see Design D).
- **Mobile has no one-shot GPS read.** The only GPS code in `mobile/src` is
  `useGeofence.ts` and `useWayfinding.ts`, both `watchPositionAsync`
  (continuous tracking for an in-progress hunt). There is no
  `getCurrentPositionAsync()` single-read call anywhere to reuse.
- **The wayfinding consent ladder doesn't directly apply, and that's
  intentional, not an oversight.** `WAYFINDING_CONSENT_LADDER.md`'s rungs
  (A-E) govern *tracking a student's progress through an already-authored
  route* — Rung A is "no GPS read at all, student taps 'I found it'
  manually." This feature is a different thing: a one-time, explicit,
  student-initiated "where am I" read used to *author* a brand-new place,
  the same category of action a teacher already does (manually, via
  `frontend/src/components/teacher/LocationPicker.tsx`) when creating any
  activity. It needs its own, smaller consent gate — see Design C.
- **`ActivityBase` requires 9 fields with no default**
  (`schemas/activities.py:155-171`): `title`, `description`,
  `location_latitude`, `location_longitude`, `location_name`,
  `grade_level`, `subject`, `estimated_duration_minutes`,
  `learning_objectives` (≥1 item), `bloom_level`. A spontaneous flow must
  auto-fill every one of these or the walk-up-and-go promise breaks at the
  first form field.
- **`ai_rate_limit` (`core/rate_limit.py`) is per-ORG, not per-student or
  per-activity**, tier-scoped (free: 5/min up to enterprise: 1000/min),
  fails open if Redis is down. Today only `/peri-script/generate` (teacher-only)
  and `/chat`/`/inquiry` draw from it. This spec would be the first
  student-triggered path into that same shared budget.
- **The existing age-floor check already does the right kind of gating for a
  different risk** — `_is_third_party_ai_sharing_permitted()`
  (`routes/inference.py`) blocks an under-13/consent-flagged student's raw
  text from reaching the third-party LLM in chat. Sending a live GPS
  coordinate to an external geocoding/Wikidata pipeline is a comparable
  category of "this student's real-time data leaves the device to a
  third-party-backed service" — same gate should apply here (Design C).

## Core idea: reuse the authoring pipeline, replace the author

Nothing about *how a script is generated or validated* needs to change — item
14's `generate_peri_script()`, `peri_script_validator.py`, and the on-device
engine already do the hard part. What's missing is a **fast, auto-filled path
onto `Activity`** that a student can trigger themselves, standing at an
unplanned place, that produces something the *same* generator can turn into a
script in seconds — plus a narrower safety story for the one invariant this
necessarily bends: a script a student generates for themselves, to use
themselves, right now, has no teacher in the loop to approve it before they
see it.

## Design

### A. Mobile: one-shot "Create an activity here"

1. New entry point on the student Discover tab (`mobile/app/(tabs)/index.tsx`
   — **verify** exact file/current content first): a single button, e.g.
   "I'm somewhere new — ask Peri about it."
2. Two paths to a place, so GPS is never the only option:
   - **"Use my location"** — one `Location.getCurrentPositionAsync()` call
     (new code; nothing to reuse per the research above), only reachable
     past the age/consent gate in Design C. Calls `POST /locations/search`
     with the coordinate, shows up to ~5 named candidates for the student to
     confirm (never silently picks the nearest one — the student taps which
     place they're actually at).
   - **"Type where you are"** — always available, no GPS, no gate. A plain
     text field (e.g. "Golden Gate Bridge", "the big redwood trail"). Needs a
     name-only variant of the enrich lookup — **verify** whether
     `services/wikimedia_service.py`'s pipeline already supports a
     name-only (no lat/lng) query path, or whether `/locations/search` needs
     a sibling endpoint for this. If no coordinate is available at all,
     `location_latitude`/`location_longitude` on the resulting `Activity`
     fall back to `0.0`/`0.0` with a flag (see Design B) — the existing
     schema requires real floats, not null.
3. Either path ends at one short screen: place name (editable), a subject
   chip-picker (reuse the existing `SUBJECTS` list pattern from
   `mobile/app/teacher-create-scavenger-hunt.tsx`), and a single "Go" button.
   No grade picker, no duration picker, no learning-objectives textbox — all
   auto-filled per Design B. This is the whole point: three taps, not a form.

### B. Backend: auto-filled `Activity` + immediate generate

New endpoint, e.g. `POST /student/activities/spontaneous`, STUDENT-role only
(today's generate/approve endpoints are TEACHER/HOMESCHOOL/ADMIN-only — this
is deliberately a new, narrower surface, not a relaxation of those).

1. Resolve required fields the student never sees:
   - `title` = `"{place_name} Discovery"`; `description` = a fixed template
     sentence naming the place.
   - `location_name`/`lat`/`lng` from Design A's chosen place (or the 0.0/0.0
     + flag fallback for the name-only, no-GPS path).
   - `grade_level`: reuse the **exact same resolution** as item 21's
     `_resolve_student_grade_band()` (`routes/auth.py`) but need the
     student's numeric grade, not just the band — pull from
     `homeschool_children.grade_level` or the student's classroom's
     `grade_level`, same two sources, same order; fall back to grade 5 if
     neither resolves. (Reuses existing data; collects nothing new.)
   - `subject`: from the chip the student tapped.
   - `estimated_duration_minutes`: fixed default, e.g. `20` (ad hoc, not a
     planned lesson).
   - `learning_objectives`: one auto-generated line, e.g.
     `["Observe and describe {place_name}"]` (matches the pattern used for
     manual testing this session).
   - `bloom_level`: default `3` (apply) unless the student's own
     classroom/homeschool record has one on file.
   - `ai_interaction_mode`: **default `curated_only`**, not `ai_chat` — a
     teacher-authored activity defaults to `ai_chat` because an author chose
     that; a spontaneous, unreviewed activity has no author in that sense,
     so live freeform AI chat (real-time, unreviewed, per-message cost)
     should not be the default here. A teacher who later reviews/claims the
     activity can turn it on.
   - `status`: `published` immediately (nothing to review before the student
     can use their own activity — see the approval question in Design C).
2. In the same request, synchronously call `generate_peri_script()`
   (item 14/16's generator, unchanged) using `location_wiki_data` from
   Design A's enrich call, then `validate_peri_script()` (unchanged).
3. **The central open question**: does this script auto-approve? See
   Decisions below — this is the one place this spec bends an existing
   invariant ("no unreviewed LLM content reaches a learner") and it should
   not be decided silently.
4. Mark the row distinctly from both a normal teacher activity and the
   existing `is_student_proposed` flow — e.g. a new
   `origin = 'spontaneous' | 'teacher' | 'student_proposed'` column (cheap,
   additive) rather than overloading `is_student_proposed`, since that flag's
   existing meaning ("went through the proposals+approval flow") is already
   taken.

### C. Privacy / consent gate for the GPS path

- Reuse `_is_third_party_ai_sharing_permitted()`'s age/consent predicate
  (or a copy of its logic) to gate the **"Use my location"** button
  specifically — an under-13 or consent-flagged student sees only "Type
  where you are." This is a new application of an existing check, not a new
  mechanism.
- The coordinate is used exactly once, synchronously, to call
  `/locations/search` and then is discarded — never persisted as "where the
  student was," only as `Activity.location_latitude/longitude` (the place's
  location, same as any teacher-authored activity already stores — this is
  not new student-tracking data, it's landmark data).
- Consistent with the wayfinding ladder's spirit even though its rungs don't
  literally apply: never send a coordinate silently or by default — this
  flow only ever sends one after an explicit, single-purpose tap.

### D. Prerequisite fix: auth on `/locations/search` and `/locations/{id}/enrich`

Both are open to any caller today, authenticated or not. This spec is what
would put real student mobile traffic through them for the first time, so add
`current_user: User = Depends(get_current_user)` to both before shipping
this — otherwise a spontaneous-discovery feature is also, incidentally, the
thing that finally exposes an unauthenticated, externally-backed geocoding
proxy to real traffic. Independent of this spec's main feature; blocking for
it regardless.

### E. Rate limiting / cost guardrail

`ai_rate_limit` is per-org and shared with everything else that org does.
Add a narrower guard scoped to this endpoint specifically — e.g. N
spontaneous-activity creations per student per day (suggest 3-5), checked
before the enrich + generate calls run, independent of the org-wide limiter.
Without this, one curious kid tapping the button at every lamppost on a walk
can burn through a whole school's shared AI budget in an afternoon.

## Tests

- **Backend**: spontaneous endpoint requires STUDENT role; auto-filled
  `Activity` passes all 9 required-field validators with no student input
  beyond place + subject; `ai_interaction_mode` defaults to `curated_only`;
  `origin` column set correctly; per-student daily cap enforced and returns a
  clear error once exceeded; grade_level resolution matches item 21's
  existing tests' fixtures/expectations.
- **Backend**: `/locations/search` and `/enrich` reject an unauthenticated
  request once Design D lands (regression test for the fix itself).
- **Mobile**: age/consent gate hides "Use my location" for an under-13/
  consent-flagged student and shows it otherwise (unit-testable against the
  same predicate used for chat's age gate); "Type where you are" path works
  with a 0.0/0.0 lat/lng fallback without crashing anything downstream
  (activity cache, engine, builder).
- **Manual/parity**: for 3-5 real unplanned places (not in any existing
  activity list), confirm the end-to-end flow produces a question
  comparable in groundedness/quality to a teacher-authored one for the same
  kind of place — this is the actual ad-parity check.

## Out of scope (this version)

Wayfinding/hunts for a spontaneous place (no multi-stop route exists to
generate for); mixed-age wording for a spontaneous activity (it's
single-student by construction); turning a spontaneous activity into a
shareable classroom activity later (plausible follow-up, not this spec);
changing the consent ladder itself; any change to teacher-authored activities
or their defaults.

## Decisions needed (not decided here)

1. **Auto-approve or not.** Recommended default above: auto-approve, scoped
   narrowly to "this script is only ever served back to the student who
   generated it" (never surfaced to a classroom/roster the student didn't
   create). If a teacher later wants to publish it for others, require real
   approval at that point, same as any other activity. This is the one
   genuine tension with an established safety invariant in this codebase and
   deserves an explicit yes/no before building, not an assumption.
2. **Daily cap size** (Design E) — 3-5 is a placeholder, not a researched
   number.
3. **Name-only enrichment** (Design A's no-GPS path) — whether
   `wikimedia_service.py` already supports this or needs new work is a
   genuine unknown from this research pass, flagged rather than guessed.
4. Whether `origin='spontaneous'` activities should be excluded from a
   teacher's or school's shared-library discovery surfaces by default (they
   have no teacher review at all) — recommend yes, but worth confirming.
