# Four Features, Explained

**Source brief — for blog posts.** Companion file: `standards-rubrics-levels.md`.

How scavenger hunts, the privacy engine, AI-assisted standards alignment, and
localization *actually work* — written as raw material a writer can turn into posts.

- **What this is.** A briefing on four Peripateticware capabilities, each broken into *what it is*, *how it works*, *what to say carefully*, and a handful of *blog angles*. Meant to be quarried, not published.
- **How to use it.** The "How it works" notes are load-bearing detail — they're what makes a post credible rather than brochure copy. The "Say it carefully" notes are the claims that would be wrong or premature if a post overstated them. Read those before drafting.
- **One naming note.** Internally the hunt-navigation layer is called *wayfinding*. That word is kept out of user-facing copy — to families and teachers it's simply "a multi-step scavenger hunt with a map." Posts should follow that.
- Reflects the product as of September 2026. Standards alignment is specced and partly built; hunts, the privacy engine, and localization are shipping. Screenshots are from the running app (local teacher build and the public pages), demo data.

---

## 1. Multi-step scavenger hunts

A location-based activity used to be a single dropped pin: one latitude, one
longitude, one radius. A multi-step hunt replaces that with an **ordered set of
stops** and an optional **route line** — and turns the phone into a compass that
walks a learner from one stop to the next.

![Two landing-page cards — "Follow the Map" and "Your Location Stays on Your Phone"](assets/blog-briefs/hunt_cards.jpg)
*How it's framed to families, from the student view of the landing page. The term used is "multi-step scavenger hunt," not "wayfinding."*

### What a hunt is made of

Each stop (a *waypoint*) carries a name, a clue, an arrival radius in metres,
whether it's required, an optional "take a photo / write a note here" prompt, and
a rule for when its clue unlocks — immediately, on arrival, or after a set number
of minutes. Stops are held in sequence, with an optional route line drawn between
and around them.

Three route styles:

- **Ordered** — stops must be reached in sequence.
- **Free choice** — any order counts; the app points to the nearest unreached stop.
- **Guided path** — ordered, and the drawn route line is the intended trail.

### Building one

Two authoring paths, both matching how single-pin discovery activities are already
made: a **web builder** (drop numbered pins on a map, drag to reorder, edit each
stop) and a **mobile quick-create** where a teacher standing in the field captures
each stop where they're standing. Either way a route can be **imported from a GPX
file** — a track exported from Gaia GPS, CalTopo, or AllTrails — and the finished
hunt can be **exported back to GPX**.

> **How it works — who can do what.** Authoring is open to `TEACHER`, `HOMESCHOOL`,
> and `ADMIN` roles — the same guard as every other activity type. Students don't
> author hunts; they can *propose* a challenge that a teacher approves into an
> activity. Doing a hunt is a student action. A hunt is a `discovery`-type activity
> with extra `discovery_*` fields, so it inherits the existing model.

![The per-stop editor in the web builder](assets/blog-briefs/hunt_stop.jpg)
*One stop, configured: name, clue, arrival radius, whether it's required, an optional photo/note prompt, and when the clue unlocks. The Leaflet map above lets the teacher drop and drag pins; the route line connects them.*

### Navigating on the phone

During the hunt the learner sees a map with the route and stops, a "next stop"
card with live distance, and a bearing arrow that rotates to point the way.
Arrival is confirmed on the device: the phone compares its own GPS position to the
stop's coordinates and, after a couple of consecutive in-radius fixes, marks the
stop reached.

> **How it works — what leaves the phone.** The navigation math runs entirely on
> the device. What the app sends back is a single event: *"reached stop 3, in
> sequence, at 14:22."* An index and a timestamp — never a latitude or longitude.
> The teacher's view is a count ("5 of 8 stops"), not a position. This is the
> default behaviour, and it's the reason a hunt can run with essentially no
> location data collected. (Section 2.2 covers the opt-in rungs that go further.)

### Working with no signal

A hunt is built to survive a dead zone — the exact place a nature hunt tends to
happen. If the activity has been opened once with a connection:

- the full hunt (stops, clues, route) is cached on the device;
- the map's base tiles for the route's area are pre-downloaded;
- arrivals are recorded to a local queue and the hunt keeps advancing — "2 of 5 stops" — with no connection;
- when signal returns, the queued arrivals sync to the server automatically.

> **How it works — offline continuity.** A verified end-to-end test: open a hunt
> online, switch the phone to airplane mode and stop the backend, walk all three
> stops (progress advances 0→1→2→3 with the device fully offline), then restore the
> network — the three queued arrivals replay to the server, and the hunt shows
> complete from merged local + server state. A related fix along the way: a cold
> app start with no signal now restores the session from a cached profile instead
> of bouncing to a login screen it can't reach.

### Blog angles

- **"Your phone is the compass, not the tracker."** The decision to resolve navigation on the device and send back only a stop index. Contrast with how most "kid tracker" apps work. *Hook: a hunt collects less about where a child is than a single geotagged photo would.*
- **From a GPX track to a lesson.** Walkthrough: export a trail from AllTrails or CalTopo, import it, add a clue and photo prompt per stop, publish. *Hook: the trail you already hike, turned into fieldwork in ten minutes.*
- **Designed for the dead zone.** Why offline-first isn't a nice-to-have for outdoor learning, and the specific things that keep working with no bars. *Hook: the best spots for a nature hunt are exactly where your phone has no signal.*
- **Three route styles, three kinds of thinking.** Ordered vs. free-choice vs. guided-path as pedagogy. *Hook: the order you visit the stops in is part of the lesson.*

---

## 2. Privacy: the engine, and inside a hunt

Two things wear the word "privacy" here. One is an app-wide **compliance engine**
that decides what a given jurisdiction allows. The other is a feature-specific
**consent ladder** that governs how much of a child's movement a scavenger hunt
can see. Same principle — the rules are data, and the strictest one wins — but
separate systems.

### 2.1 The privacy engine

The founding rule: **jurisdiction logic lives in a database table, not in code**.
Each regulation — COPPA, FERPA, GDPR, CCPA, PIPEDA, LGPD, PDPA, POPIA, the
Australian Privacy Principles, and more — is a versioned row in `compliance_rules`
whose `rule_definition` is a JSON document: age bands, prohibited data categories,
consent types, retention windows, transfer rules, rights deadlines.

> **How it works — resolution.** At signup an organisation is tagged with the
> jurisdiction IDs that apply to it. When a submission comes in, the engine
> collects every applicable rule — the org's jurisdictions, the FERPA baseline,
> plus COPPA for any under-13 user — and merges them **strictest-wins**: the
> shortest retention, the union of "requires encryption," the intersection of "is
> allowed." Rules are cached in Redis and invalidated on edit.

![Four-step diagram: Student submits evidence → System identifies jurisdiction → Loads active compliance rules → Encrypts & stores](assets/blog-briefs/privacy_flow.jpg)
*The path a submission takes, from the public `/privacy` page.*

![The /privacy landing page: "Peripateticware Privacy Engine — Your data stays yours", complies with COPPA, GDPR, FERPA, CCPA, PIPEDA, LGPD, PDPA](assets/blog-briefs/privacy_hero.jpg)
*The families-facing version — the same compliance surface, stated for a parent rather than a schema.*

**The audit trail.** Every enforcement decision writes an **insert-only** row to
`rule_audit_log` — never updated, never deleted. Student identifiers in that log
are hashed (SHA-256 with a server salt), so the log can prove *what was decided*
without itself being a store of who did what.

**Enforcement modes.** Enforcement runs at *submission* time, not capture time,
and has three modes set by one config value: `log`, `warn`, `block`. In `block`
mode an evidence write that fails a consent check is refused outright and the app
quietly steps down to the level below.

> **Say it carefully.** The engine ships in `log` mode by default — it records what
> it *would* do. Moving to `warn` then `block` is a deliberate rollout step. A post
> should not claim the engine "blocks" non-compliant collection in production until
> that switch is flipped; "evaluates every submission and is built to block" is the
> honest framing. The legal documents the engine supports — DPA template, COPPA
> direct notice, generated DPIA — are drafts pending counsel review; describe them
> as tooling, not legal advice.

**What sits on top of the engine:** data-subject-request endpoints for GDPR
Articles 15/16/17/20 (erasure clears the email blind-index and anonymises names —
genuine deletion, not a tombstone); a DPIA generator (GDPR Art. 35); CCPA
"Do Not Sell or Share" plus automatic honouring of the browser Global Privacy
Control signal; single-use HMAC-signed parental-consent tokens (COPPA); a
scheduled retention sweep that hard-deletes past-window data; field-level
encryption, 1-hour access tokens, and short-lived signed media URLs.

> **How it works — adding a country.** Onboarding a new jurisdiction is *data and
> configuration, never code*: drop a rule-definition JSON file, POST it through the
> admin rules endpoint (which validates it against one canonical schema and returns
> field-level errors on bad input), and it's live.

### 2.1 blog angles

- **Rules as data, not code.** Why compliance logic is a versioned table row instead of `if country == "DE"` branches. *Hook: the privacy policy is a database you can diff.*
- **Strictest-wins, with a worked case.** A German school with an under-13 student: FERPA baseline + GDPR + COPPA merge into one effective rule set. *Hook: three privacy laws, one answer, always the most protective.*
- **An audit log you can't quietly edit.** Insert-only tables and hashed identifiers as a trust mechanism. *Hook: the safest way to hold a record is so that even we can't rewrite it.*

### 2.2 The consent ladder (inside a hunt)

Navigation wants a continuous read of where a learner is standing. The design
holds three rules: **optional by default** (the hunt runs with zero location
data), **minimise at the source** (the cheapest anonymisation is the coordinate
that's never sent), and **retention follows the choice** (a richer capability is
kept for a shorter time).

Every location capability is a rung on a ladder — each exposes strictly more of a
child's movement than the one below, and each carries its own retention rule. A
hunt author picks the highest rung the activity needs; a guardian's sign-off
decides how high any individual child actually goes.

![The scavenger-hunt panel of the activity builder, showing the Capability ceiling dropdown set to "B — On-device navigation only" and the note that D/E are pending review](assets/blog-briefs/hunt_builder.jpg)
*The ladder, as the teacher sets it. The **capability ceiling** is labelled "what families are asked to consent to." Set to `B` here; the note below spells out that rungs **D and E are held** — "pending review and not yet available."*

| Rung | What it does | What's stored | Kept for |
|---|---|---|---|
| **A · 0/5** | Static route. Stop list, clues, route on the map. Learner taps "I found it." GPS never read. | Manual check-offs with the submission. | With the submission. |
| **B · 1/5** | On-device arrival. The recommended default. Phone shows live distance and bearing; confirms arrival locally. | Stop index + timestamp. Never a coordinate. | 90 days linked, then class-total aggregates only. |
| **C · 2/5** | Geotag on evidence. A photo/note submitted at a stop is stamped with where it was taken. | One point per submitted item. Nothing between submissions. | Precise 30 days, then blurred to ~110 m; up to a year with the schoolwork. |
| **D · 3/5** | Live position to the teacher during a supervised session. Foreground only. | Position samples while the session is live. | Deleted 7 days after the session ends. Never archived. |
| **E · 4/5** | Breadcrumb track — the full path walked, saved for post-hunt route comparison. | A continuous movement trace for the whole hunt. | 30-day hard delete, or the moment a guardian asks. |
| **F · 5/5** | Background alerts with the phone locked. *Deliberately not built for v1.* | — | — |

> **How it works — the effective level.** A learner's actual capability is the
> **lowest** of three independent limits: `effective = min(activity ceiling,
> consent ceiling, age floor)`. The *activity ceiling* is the highest rung the
> teacher enabled. The *consent ceiling* is the highest rung with an active,
> unexpired, non-withdrawn consent. The *age floor* caps an under-13 child with no
> linked guardian account at rung B, regardless of any consent screen. If nothing
> matches, the hunt drops to rung A and still runs. Consent gates the *write*,
> never the hunt.

**After the window:** *coarsening* (round a stored coordinate to ~110 m, or snap
it to the nearest stop), *de-linking* (drop student/session keys, keep only what
rolls up to the activity), and a *cohort floor* — any aggregate covering fewer
than **5 distinct students** is deleted rather than rolled up.

> **How it works — two analytics lanes.** The de-link step feeds a second,
> permanent lane. The product still wants to know *what kinds of hunts get built*
> and *how they perform in aggregate* after the operational rows are gone. That's
> legitimate only if the analytics lane **structurally cannot carry an
> identifier** — not a student ID, session ID, activity ID (which links to a
> teacher), fine-grained timestamp, or free text. Two tables hold only enums,
> buckets, and counts, with the cohort floor on every cell. That structure is what
> takes the lane outside COPPA's scope under the FTC's three-part de-identification
> test.

> **Say it carefully.** Rungs **D and E are held behind a feature flag** pending
> counsel review of the continuous-tracking consent language. In the shipping
> product a hunt goes up to rung C. Describe the full ladder as the design, but say
> D/E are "in review, not yet enabled," not "available." The consent-ladder
> document is an internal design brief — retention windows and defaults are
> proposals pending sign-off. "Works fully offline" is true *after the hunt has
> been opened once with a connection* — keep that qualifier.

### 2.2 blog angles

- **A ladder, not a switch.** Why location privacy is six rungs instead of an on/off toggle. *Hook: most of the lesson lives at rung one.*
- **Retention that shortens as the data gets richer.** The more revealing a capability, the faster its data is coarsened, de-linked, or deleted. *Hook: the most detailed thing we can collect is the first thing we delete.*
- **The k = 5 rule and the four-child pod.** Why an "activity-level average" over a tiny homeschool group is still personal data. *Hook: an average of four children is just four children.*
- **Maya, age 11 — a worked example.** Teacher enables C and D; guardian grants C, leaves D unchecked. Follow exactly what her phone does. *Hook: three numbers decide what one child's app is allowed to do.*

---

## 3. AI in standards alignment

Schools and homeschool families evaluate learning tools by standards coverage:
*which fourth-grade Ohio science standards does this activity satisfy?* The
Standards Alignment Engine is how AI drafts an answer — and, just as importantly,
how a human signs off on it.

### Two content domains, not one

| Domain | What it is | Authoritative source | Machine-readable? |
|---|---|---|---|
| **Content standards** | What students learn, per grade and subject. | State agencies via the CASE ecosystem (1EdTech). | Yes — JSON APIs, each standard carrying a stable global GUID. |
| **Graduation requirements** | Credits, required courses, diploma pathways, exit exams. | State statute and administrative code. | No — statute and agency web pages; needs structured, AI-assisted ingestion with citation tracking. |

### How AI is used

The AI's job is **suggestion**, retrieved and reasoned over, not authoring.

> **How it works — the suggestion pipeline.** Standards text is embedded into a
> vector index (each item embedded with its human code and its ancestor path,
> because a terse standard needs its parent chain for context). When an activity is
> published or edited, the engine retrieves the top handful of candidate standards
> — filtered to the target state, grade, and subject — and an LLM scores each,
> emitting an **alignment type** (teaches / assesses / requires / extends), a
> **confidence**, and a plain-language **rationale**. Each becomes a row marked
> `ai_suggested` / `suggested`. It runs on the same provider switch as the rest of
> the app — a local model by default, a hosted one when configured.

![A standards search for "fraction equivalence" returning "15 direct matches, 45 related via the standards graph" with hierarchical breadcrumbs from Wisconsin Standards for Mathematics](assets/blog-briefs/standards_graph.jpg)
*The retrieval, made visible. A search returns **15 direct matches and 45 related** through the standards graph — each with its place in the hierarchy and its framework. This is the corpus the alignment LLM reasons over.*

### The human gate

Lead a post about "AI standards alignment" with this, don't bury it.

- Learner- and educator-facing surfaces read **only** alignments with `status = 'approved'`. A suggestion is invisible until a person approves it.
- An admin works a review queue: the activity on one side, the suggested standard with its code, full statement, ancestor breadcrumb, confidence, and rationale on the other. Approve, reject, or edit.
- For any state without a direct CASE feed, standards are extracted from official PDFs by an LLM — and **no bulk-extracted set is marked authoritative until a human has reviewed the extracted items**.

> **How it works — why the gate is non-negotiable.** A validation spike ran the
> extractor against Washington's 123-page math standards PDF. It worked, and found
> real content — but one chunk produced roughly ten near-duplicate degenerate
> entries, an LLM repetition-loop failure on a cross-cutting section, and no
> automated check caught it. Extraction of normative text will contain errors; the
> provenance claim "aligned to the official curriculum" is only as good as the
> human review behind it.

**Provenance is a hard invariant.** Every learner-visible alignment traces to a
CASE GUID plus the state's own citable source URL. Every graduation requirement
carries a statute citation plus the source URL. Alignments key on the GUID, never
on the human-readable code or the text — the code and text can be revised while
the GUID persists.

**Standards change; the system watches.** Sources are polled on a schedule; change
is detected by each item's last-changed timestamp plus a content hash. A detected
change opens a review task; it **never silently drops a learner-visible
alignment** — an approved alignment stays approved but is queued for re-review.

> **How it works — outside the US.** The CASE ecosystem is US-centric. Elsewhere,
> the pipeline becomes: fetch the official document → LLM structures it into
> candidate items in the original language → **a human verifies** → publish
> internally. A `verification_status` gate keeps anything `llm_extracted_unreviewed`
> admin-only. Machine translations of standards text are labelled and never
> impersonate the source.

> **Say it carefully.** This engine is **specced and partly built**, not a shipped
> all-50-states feature. Phase 1 targets six pilot states in one or two subjects.
> Frame posts as "how we're building this," not "the product tells you your
> coverage in every state today." Don't imply the AI decides alignments — it
> *proposes*; every learner-facing alignment is human-approved.

### Blog angles

- **AI proposes, a human disposes.** The review-queue design as principle, with the Washington-PDF near-miss as the reason why. *Hook: the AI writes the first draft of "this activity teaches CCSS.MATH.4.NF.A.1." It never gets the last word.*
- **Why we align to a GUID, not a standard's name.** Standards get re-worded and re-numbered constantly. *Hook: the standard's text can change tomorrow. Its ID can't.*
- **Two very different problems wearing one word.** "Standards" means both a machine-readable framework and a paragraph of state law. *Hook: one of these you can query. The other you have to read.*
- **Provenance as a product feature.** Every alignment links to the state's own page; every graduation rule cites the statute. *Hook: "trust us" isn't a coverage report. A link to the source is.*

---

## 4. Localization

The app ships in thirteen locales. What's interesting isn't the count — it's that
every translated string carries a **provenance record**: which engine or person
produced it, when, from what source text, and what quality review it passed.

![The /privacy page in Japanese — heading stays English, body translated, legal acronyms kept English, but the body transliterates the product name](assets/blog-briefs/l10n_ja.jpg)
*The privacy page in Japanese — guardrails at work, and a gap. The product name in the heading stays "Peripateticware" and the legal acronyms stay English inside the translated sentence (the do-not-translate list doing its job). But the body paragraph still transliterates the name — exactly the failure the list exists to catch, and a good illustration of why the review stage matters.*

### What ships

English, Spanish, French, Canadian French, Arabic, Hebrew, Japanese, Korean,
Brazilian Portuguese, German, Italian, Turkish, Chinese. The runtime uses an
**override pattern**: a locale file holds only the keys that differ from English,
and anything missing resolves up a fallback chain (Canadian French → French →
English), so regional variants never duplicate their parent's content.

### The three-stage loop

> **How it works — translate, review, redrive.**
> **1 · Translate.** A bulk English→locale pass with a choice of engine — a local
> model, or Claude, Gemini, DeepL, Microsoft, Google.
> **2 · Review.** A dedicated quality-estimation model (TowerInstruct-7B) reads
> each pair and flags error spans by severity, producing a ranked list — worst
> score first, across all locales. Deterministic checks run first and for free: a
> target identical to English, a broken placeholder variable, or the wrong script
> for a non-Latin locale scores zero before any model is consulted.
> **3 · Redrive.** Flagged strings are re-translated through a fallback chain of
> machine-translation engines with **hard character-budget tracking** — the budget
> is checked on exact character counts *before* any request is made, so a monthly
> free-tier cap can't be crossed. Each key records which engine actually produced
> it.

### Provenance, per string

Alongside each locale's JSON there's an **XLIFF file carrying a W3C-PROV graph**.
Per translation key it records the source text node, each target version, and the
translation activities that produced them — with a start time, an actor, and an
engine label on every one. An in-flight upgrade makes the agents structured
(software agent vs. named person, with model version and provider), splits
translation / review / quality-assessment into distinct linked activities, and
adds interactive model pickers so the exact model chosen at translate, review, and
redrive time is written into the file.

> **How it works — the guardrails.** A **do-not-translate list** is enforced in
> code: the product name, legal acronyms (FERPA, GDPR, CCPA…), email addresses,
> external brand names, and technical terms are copied verbatim into every locale.
> (This exists because they were once mangled — "Peripatetische Ware" in German, a
> broken TLD on an email in Turkish.) **Output sanitizers** reject wrong-script
> text for Japanese/Chinese/Korean/Arabic/Hebrew, lost placeholder variables,
> altered embedded emails, stray control characters, and non-string values — bad
> output triggers one retry, then falls back to the English source. **Stale
> detection** compares a translation against the source text recorded in its XLIFF
> at the last translation — not against today's English, which would falsely flag
> every cognate and brand name forever.

**Editable in place.** An admin page lets someone override a copy block per locale
at runtime — a live edit wins over the shipped translation, with the shipped value
as the fallback.

> **Say it carefully.** Much of the translated content is machine-produced. The
> story is the *process* — the review model, the guardrails, the provenance trail
> — not a claim of hand-crafted translation in every language. "Every string is
> traceable and quality-checked" is the accurate boast. The provenance-parity
> upgrade (structured agents, split activities, model pickers) is implemented and
> tested but not yet run as a bulk backfill across the shipped locale files.

### Blog angles

- **Every translated word has a paper trail.** The W3C-PROV graph per string: what it records, why an EdTech product bothers. *Hook: ask where this sentence came from and the file has an answer.*
- **The machine that grades the machine.** A purpose-built quality-estimation model scoring and ranking machine translations worst-first. *Hook: the cheapest way to catch a bad translation is to notice it's still in English.*
- **Words that must never be translated.** The do-not-translate list as a small human story. *Hook: "GDPR" is not a phrase to be helpfully rendered into French.*
- **Budgets that can't be blown.** Character-count accounting that checks the cost of a batch before sending it. *Hook: the translation pipeline knows it's about to go over budget, so it doesn't.*

---

## The common thread

Four features, one recurring idea: **a machine can propose, but a human approves,
and every step leaves a record.** Worth a standalone post.

| Feature | The pattern |
|---|---|
| Scavenger hunts | The phone decides you've arrived, but it reports only *that* you arrived — the record is deliberately thin about where you are. |
| Privacy engine | Rules resolve automatically, but every decision writes to an insert-only log that even the operator can't rewrite. |
| Standards alignment | An LLM drafts "this activity teaches standard X," but nothing reaches a parent until a person approves it — and it links back to the state's own page. |
| Localization | Most strings are machine-translated, but each one carries a provenance graph: which engine, when, from what, reviewed how. |

**Suggested umbrella post:** "Automate the work, not the judgement" — how an EdTech
product built for children can lean on AI and automation everywhere *except* the
moments where a person needs to be accountable, and why the audit trail is the
feature that makes that credible.

---

*Peripateticware · internal source brief · September 2026 · not for publication as-is.*
