# Standards, Rubrics & Levels

**Source brief — for blog posts.** Companion to `four-features-explained.md`.

Four dials sit on every activity — *what* to teach, *how well* to judge it, *how
deep* the thinking goes, and *how far along* the learner is. How each one is set,
and how each one changes what the student sees.

- **What this is.** A briefing on the pedagogical scaffolding of a Peripateticware activity: standards, rubrics, cognitive taxonomies, grade level, and the chain that carries all four into the learner's experience. Same structure as the companion — *what it is*, *how it works*, *what to say carefully*, *blog angles* — with screenshots from the live teacher tools.
- **How to use it.** Sections 1–4 are the four dials in isolation. Section 5 is the payoff: one activity, six settings, and the six things each one changes downstream — the post most worth writing.
- Reflects the product as of September 2026. Rubrics, taxonomies, and grade level are shipping; the deep standards graph is populated but mid-unification (the GraphRAG migration). Screenshots: local teacher build, demo data.

---

## 1. Standards — the "what to teach" layer

A standard is a criterion some authority — a state, a curriculum, a homeschool
reporting requirement — defines, attached to an activity so anyone can ask: *which
standards does this cover?*

### Two systems, converging

> **How it works.**
> **Uploaded sets (live today).** A teacher or homeschool parent uploads a PDF or
> CSV of their own state's standards; an LLM extracts a flat list of criteria into
> a `StandardsSet` (typed as standards, a rubric, or reporting requirements, and
> optionally scoped to a state). An activity links to individual criteria through a
> mapping table. This is what the teacher UI is wired to now, and the count of
> states covered here is *whatever users have uploaded* — not a fixed target.
> **The CASE graph (populated, being wired).** Separately, standards are loaded in
> CASE shape: a parent link gives hierarchy (domain → cluster → standard), typed
> associations give cross-edges (`isChildOf`, `exactMatchOf`, `precedes`), and
> jurisdictions nest (country → state → district). Every item carries a stable GUID.
> **The GraphRAG migration** unifies them: make retrieval *traverse* the graph —
> ancestors, cross-references, prerequisites — instead of matching the closest-worded
> standard, and align content to GUIDs rather than to text.

### How much of the country — three different numbers

"How many states" has a different answer depending on which layer you mean.
Keeping them apart matters for a post: the ceiling is 50, but what's actually
parsed is far smaller. *(Figures from the current build's database.)*

| Layer | US states | What the number means |
|---|---|---|
| **CASE exists for** | **All 50** | Machine-readable CASE standards for the core four subjects are published for every state through the Satchel Rosetta Exchange aggregator. Roughly 22 states also run their own direct CASE servers (Georgia's SuitCASE, Texas, Florida CPALMS, Wisconsin, North Carolina…). This deployment registers **28 CASE endpoints**. This is the industry ceiling, not our ingestion. |
| **Loaded into the graph now** | **~13** | ~561,000 standards items across ~684 frameworks are in the CASE-shaped tables, but real framework content exists for about **13 states** (ND, NC, AL, WI, MT, OK, KY, TX, FL, ID, DE, VA, GA) plus national issuers (ACT, College Board, WIDA). The all-50 aggregator is registered but *not yet pulled*. Phase 1 *targets* six pilot states (CA, WA, TX, GA, FL, NY). |
| **Parsed from teacher uploads** | **6 (and growing)** | The live upload path has extracted standards documents for **6 states** in this instance (all K–12 math). No fixed target — the number is simply how many states' documents users have uploaded and had the LLM parse. |

![Standards search results: "15 direct matches, 45 related via the standards graph" with hierarchical breadcrumb codes from Wisconsin Standards for Mathematics](assets/blog-briefs/standards_graph.jpg)
*The graph, surfaced to teachers. A search for "fraction equivalence" returns **15 direct matches and 45 related** via the standards graph. Each hit shows its place in the hierarchy (`M.4 › M.4.NF › M.4.NF.A › M.4.NF.A.1`) and its framework.*

![The Learning Standards page: an "Import Standards" button and an "Explore Standards" search that includes structurally related standards](assets/blog-briefs/standards_page.jpg)
*Explore Standards. The search "include[s] structurally related standards (ancestors, cross-references, prerequisites), not just the closest text match" — the graph traversal made visible.*

### Two domains behind "standards"

**Content standards** (what students learn) come from the CASE ecosystem —
machine-readable, GUID-keyed. **Graduation requirements** (credits, required
courses, exit exams) come from statute and administrative code — not an API,
citation-tracked. They stay in separate table families on purpose. Coverage
reporting reads them both: the homeschool portfolio PDF renders a
standards-coverage matrix — criteria met / total, percent complete — and the
activity-log CSV carries a grade and a Bloom column per row.

> **Say it carefully.** The two systems don't fully talk yet. The ~561k-item CASE
> graph is real and populated, but until the GraphRAG migration lands it isn't what
> the live retrieval path reads. Frame the depth as "being unified," not "fully
> wired." LLM extraction of an uploaded standards PDF still needs human review
> before the set is trusted.
>
> Keep the three state counts straight (see the table above): **CASE exists for all
> 50**, but only **~13 states** are actually in the graph today and only **6** have
> been parsed from uploads. "We support all 50 states" is a claim about what CASE
> covers, not about what the product has ingested — don't let a post blur the two.

### Blog angles

- **"Which standards does this cover?"** The question every district and homeschool evaluator asks first, and the two data shapes behind the answer. *Hook: a coverage report is only as trustworthy as the map underneath it.*
- **The graph vs. the list.** Why "related standards" — a prerequisite, a parent cluster, an equivalent in another state — often matters more than the closest-worded standard. *Hook: the standard you're looking for is usually next to the one you searched for.*
- **Upload a PDF, get a portfolio.** The homeschool state-reporting flow end to end. *Hook: your state's reporting form, answered as a by-product of the year.*

---

## 2. Rubrics — the "how well" layer

A rubric is a teacher-authored set of criteria, each with leveled descriptors,
that a submission is scored against. A reusable object, not a per-assignment
afterthought.

> **How it works.**
> **Shape.** A rubric is owned by a teacher and tagged with a framework (Bloom's,
> Marzano, DoK, SOLO, or custom). Its criteria are structured: each criterion has a
> name, a description, a max-points value, and an ordered list of levels — level
> number, name, points, descriptor. The default is four levels: *Exceeds / Meets /
> Approaching / Beginning*.
> **Reuse.** Author once, attach to any number of activities by id. Can also be
> imported from a PDF or CSV.
> **At grading.** A submission's `rubric_scores` is a map of `{criterion → score}`.
> The activity's `assessment_type` (formative or summative) frames how that score
> is read.

![The New Rubric builder: a criterion with a name field, a description field, and four scoring levels — 4 Exceeds, 3 Meets, 2 Approaching, 1 Beginning — each with a "describe this level" field](assets/blog-briefs/rubric_levels.jpg)
*The rubric builder. One criterion, four leveled descriptors. Points total updates live in the header.*

### AI drafts, the teacher keeps control

"Generate with AI" takes the activity's title, description, grade, and taxonomy
target and drafts criteria with 4-level descriptors. The generated criteria are
**appended** to whatever the teacher has already written — never a replacement.
Duplicates by name are flagged before they're added.

![The Generate with AI panel: "Describe the activity below and the AI will draft rubric criteria with 4-level descriptors. Generated criteria are appended below — nothing you've already entered will be removed."](assets/blog-briefs/rubric_ai.jpg)
*Additive by design. The panel says it plainly.*

> **Say it carefully.** The AI generates a *draft*. It appends; the teacher edits
> or deletes. The "never overwrites your work" behaviour is a deliberate trust
> choice — say it that way, not as a limitation. Rubric scores are entered by the
> teacher, per criterion. There is no automated grading of student work against the
> rubric.

### Blog angles

- **The rubric that writes its own first draft** — and never overwrites yours. AI-assisted rubric authoring as a "fill the blank page, keep the pen" pattern. *Hook: the blank rubric is the hardest part. The AI does that part.*
- **One rubric, many activities.** Why assessment criteria are a first-class reusable object. *Hook: you shouldn't rewrite "demonstrates careful observation" twelve times a semester.*
- **Exceeds / Meets / Approaching / Beginning.** Why a leveled descriptor beats a raw point total for a student trying to understand what "good" looks like. *Hook: "7 out of 10" tells a student almost nothing. A descriptor tells them what to do next.*

---

## 3. Taxonomies — the "how deep" layer

A cognitive taxonomy says whether an activity asks a student to *recall*,
*analyze*, or *create*. That target isn't decoration — it's an ingredient in the
prompt that generates the questions.

> **How it works.**
> **Four frameworks, plus custom.** Bloom's Revised (1 Remember → 6 Create),
> Marzano (1 Retrieval → 4 Knowledge Utilization), Webb's Depth of Knowledge (1
> Recall → 4 Extended Thinking), SOLO (1 Prestructural → 5 Extended Abstract).
> **Not mutually exclusive.** An activity picks a `primary_framework` but can carry
> a level in *each* framework at once. Every level has a name, a one-line
> descriptor, and a colour, so cognitive demand reads at a glance in the builder
> and on cards.
> **Auto-classify** runs the activity text through a classification prompt and
> proposes a level for the teacher to confirm.

![The Assessments panel of the activity builder: Map Curriculum Standards, then Cognitive Taxonomy set to Bloom's Revised / "Understand — explain ideas or concepts" with an Auto-classify button, then Attach Rubric](assets/blog-briefs/assess_model.jpg)
*Three dials in one panel. "Apply up to three: state/curriculum standards, a cognitive taxonomy, and your own rubric." Here: Bloom's Revised, level Understand, with Auto-classify.*

**Where the level actually bites:**

- It's injected into the prompt that generates Peri's guiding questions — *"the question should require the student to"* plus the plain-language Bloom target (analyse, justify, produce…).
- It's injected into activity-variation generation — each variation has to *"state the level this targets and why this variation reaches it."*
- The curated offline question bank is indexed by Bloom level, so a no-AI or offline activity still pulls prompts at the right cognitive level.

> **Say it carefully.** The taxonomy is a *target for generation and a label for
> reporting*, not a gate. A student isn't prevented from a higher-order answer on a
> "Remember"-tagged activity. Auto-classify proposes; the teacher confirms.

### Blog angles

- **Bloom, Marzano, DoK, SOLO — all at once.** Four vocabularies for "how hard is the thinking," why teachers disagree about which to use, why the app supports all of them on one activity. *Hook: your PD trained you on one taxonomy. Your colleague on another. The activity holds both.*
- **The taxonomy level is a prompt ingredient.** Same location, subject, grade — change the Bloom target from Remember to Analyze and watch the question Peri asks change with it. *Hook: "What colour is the leaf?" vs. "Why is this side of the tree different?" — one setting apart.*
- **Colour-coded cognition.** A small design choice that makes the cognitive demand of a whole activity list scannable in a second. *Hook: you can see whether a unit is all recall before you read a word of it.*

---

## 4. Grade-level settings — the calibration dial

Grade level is one integer on the activity, and it fans out: vocabulary,
complexity, which question bank is queried, which standards framework applies,
even which crow the student sees.

> **How it works.**
> **On the activity.** `grade_level` is a plain integer — K–12 today — set by
> whoever authors the activity.
> **The curated question bank** is bucketed into grade *bands*: `k-2`, `3-5`,
> `6-8`, `9-12`. The student capture flow queries the bank by `subject ×
> grade_band × bloom_level × observation_type` and picks at random — and because
> that bank ships to the device as a SQLite file, it works with zero network.
> **AI generation** gets the grade directly: *"Match the vocabulary and complexity
> to Grade {n}."*
> **The mascot adapts** — a different Peri renders for `k-6`, `7-12`, and `college`
> age bands.

**College is designed, not shipped.** Grades 13–16 (Freshman–Senior) are specced.
Because `grade_level` is an integer and `activity_type` is a string rather than a
database enum, the extension is a validator widen plus new prompt templates and
question seeds — **no migration**. What's missing: the question bank has no
`college` band, and Peri's system prompt still says "K-12."

> **Say it carefully.** "Grade-level settings" today means the integer on the
> activity plus the band the question bank is keyed to. There isn't a rich
> per-child grade profile that silently re-tunes everything — the activity's
> `grade_level` is the lever, and an author sets it. College support is a scoped
> design, not a live capability.

### Blog angles

- **One number, four downstream effects.** Trace `grade_level` as it cascades into vocabulary, the offline question bank, the standards framework, and the mascot. *Hook: change one field and the app speaks to a different child.*
- **Grade bands and the offline question bank.** Why K-2 and 9-12 get different Aristotelian prompts, and how the whole bank rides along on the device. *Hook: the right question for a second grader is already on the phone, no bars required.*
- **Built K-12, designed to reach college.** The two schema decisions — integer grade, string activity type — that make the jump additive instead of a rebuild. *Hook: the hardest part of supporting college was deciding not to use an enum.*

---

## 5. How it all reaches the learner

An activity is a small bundle of settings — subject, location, grade, one-to-four
taxonomy levels, an optional rubric, zero-or-more standards criteria. Each setting
is an input to something the student actually experiences.

> **How it works — the chain.**
> **1 · Authoring.** The teacher, homeschool parent, or Peri's suggestions set the
> bundle. The builder frames it exactly: *"Apply up to three: state/curriculum
> standards, a cognitive taxonomy, and your own rubric"* — alongside subject,
> grade, and location.
> **2 · Generation.** Grade + taxonomy + subject + location go into the prompt
> that builds the activity's phases and Peri's guiding questions. The Bloom target
> sets the verb the question demands; grade sets the vocabulary; location makes it
> specific ("the plants near the water's edge," not "plants").
> **3 · Doing it.** The student moves through *Brief → Orient → Inquiry → Reflect*.
> In AI-chat mode Peri asks live questions at the set level; in curated-only mode —
> or offline — the prompts come from the on-device Aristotelian bank, filtered by
> grade band and Bloom level.
> **4 · Assessing.** The teacher scores the submission against the attached rubric;
> a value is recorded per criterion; `assessment_type` says formative or summative.
> **5 · Accruing.** Evidence rolls up into competency records — status, progress
> percent, evidence count — and teacher feedback can tag a competency level.
> **6 · Reporting.** The homeschool portfolio PDF renders a standards-coverage
> matrix; the activity-log CSV carries grade and Bloom columns; a standards-coverage
> export lists every criterion and whether an activity hits it.
> **7 · Retrieving (the direction of travel).** GraphRAG makes step 2's standards
> retrieval hierarchy-aware — an activity about fraction equivalence can be related
> to its parent cluster and its prerequisites, not just the nearest-worded standard.

| Setting | What it changes downstream |
|---|---|
| **Subject** | Which question-bank slice is eligible; the framing of AI-generated prompts. |
| **Location** | Pulls real place context into the prompt; makes questions concrete rather than generic. |
| **Grade level** | Vocabulary and complexity of generated text; which grade band the curated bank is queried by; which standards framework is relevant; which mascot renders. |
| **Taxonomy level** | The cognitive verb the generated question demands; the Bloom filter on the offline bank; a scannable colour on the activity card. |
| **Rubric** | The criteria a teacher scores the submission against; the descriptors a student reads to know what "good" looks like. |
| **Standards criteria** | What the coverage report can claim; what a district or state filing sees; (with GraphRAG) which related standards surface. |

> **Say it carefully.** The through-line matches the companion brief: the AI
> *proposes* — suggested activities, drafted rubric criteria, auto-classified
> taxonomy, extracted standards — and a teacher *disposes*. Nothing in this chain
> grades a student automatically. Steps 5–6 depend on a teacher entering scores and
> feedback; the competency roll-up and the portfolio are only as complete as that
> input.

### Blog angles

- **Anatomy of an activity.** The six settings, and the six things each one changes for the learner — the table above, expanded into a narrated walkthrough of one real activity. *Hook: six fields on a form become a lesson tuned to one child, in one park.*
- **From "Analyze, Grade 5" to a question about the creek in front of you.** The generation chain traced end to end. *Hook: the activity doesn't know your creek. The question it asks does.*
- **The portfolio is a query.** How standards + rubric + competency data become a one-click homeschool report at filing time. *Hook: you don't write the year-end report. You run it.*

---

## The common thread

Standards, rubrics, taxonomies, and grade level are four answers to one question:
**what does "the right level" mean for this learner, in this place?**

| | |
|---|---|
| **Standards** | say *what* — the criterion this activity is meant to cover, and what a coverage report can honestly claim. |
| **Rubrics** | say *how well* — the leveled descriptors a submission is judged against, authored once and reused. |
| **Taxonomies** | say *how deep* — the cognitive verb, fed straight into the prompt that writes the question. |
| **Grade level** | says *how far along* — one integer that sets vocabulary, question bank, framework, and mascot. |

**Suggested umbrella post:** "What makes an activity the right level" — take one
location-based activity and walk it through all four dials, showing how a generic
prompt gets calibrated, then done, then assessed, then reported — with a person
setting every dial.

---

*Peripateticware · internal source brief · September 2026 · companion to "Four Features, Explained" · not for publication as-is.*
