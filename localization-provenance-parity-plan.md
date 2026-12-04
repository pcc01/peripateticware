# Localization Provenance Parity Plan

Bring the peripateticware localization provenance chain up to parity with
`content-provenance` (github.com/pcc01/content-provenance), and add three
interactive model choosers — **translation model**, **review model**, and
**redrive translation model** — that record every model and every human
actor into each locale's XLIFF / W3C-PROV file.

Generated 2026-09-02. Repos read: `C:\dev\peripateticware`, `C:\dev\CP\content-provenance`.

---

## Part -1 — Implementation status (2026-09-02)

All 8 steps of Part 7 are implemented and unit/integration-tested offline.
Working-tree footprint: 6 modified + 3 new scripts under `frontend/scripts/`;
zero locale-file changes.

| # | Deliverable | State |
|---|---|---|
| 1 | `localization_provenance.py` — `Actor`, `QualityAssessment`, `build_prov_graph`, `EXTENDED_PROV_CONTEXT`, `upgrade_legacy_graph`, operator helpers, back-compat `build_or_update_prov_graph` shim; XLIFF toolkit moved here + re-exported from `translate_sync.py` | ✅ `--selftest` green |
| 2 | `model_registry.py` — live discovery (Ollama / Anthropic / Gemini / OpenAI / LMStudio / vLLM / TOWER-GGUF) + `choose_model` + fail-soft `FALLBACK_PRESETS` | ✅ `--selftest`: Ollama 6 live, Claude 11 live |
| 3 | `review_pipeline.py` — `choose_translation_model` / `choose_offline_review_model` / `choose_redrive_model` / `choose_operator`; config cached to `frontend/qa/last_pipeline_config.json`; the 3 "new pipeline" flows (opts 1/2/3) wired to pass every choice through | ✅ choosers drive live discovery |
| 4 | `qa_review_llamacpp.py` — `--gguf-repo/--gguf-file/--ollama-model/--ollama-url/--operator`; `TowerReviewer.as_actor()`; `reviewer_actor` + `operator` in the report; per-item reviewer `@id` stamp | ✅ smoke run OK |
| 5 | `mt_fallback.py` (`engine_actor()`, `LLMEngine`, ledger tolerates `llm`), `retranslate_mt.py` (`--redrive-provider/--redrive-model/--operator`, structured `rec`, LLM-redrive path), `retranslate_flagged.py` (`_redrive_graph_update`: typed `Translation`+`QualityAssessment` activities, `wasInformedBy`, `wasRevisionOf`, operator) | ✅ integration test: all acceptance nodes present |
| 6 | `translate_sync.py` — wizard model chooser + `--model/--operator`; `UniversalOrchestrator(model=…)` + `.as_actor()`; translate path emits structured `build_prov_graph` | ✅ actor/agent-node verified |
| 7 | `upgrade_xliff_prov.py` — in-place graph backfill, `--dry-run`, `--locales`; only the `<meta>` block is rewritten, trans-units untouched | ✅ verified on `it.xlf` (2655 strings preserved, trans-units byte-identical, 11 legacy agents → 5 structured), then restored |
| 8 | End-to-end offline validation | ✅ |

**Left for the operator (needs network / a deliberate bulk write):**
- Run `python scripts/upgrade_xliff_prov.py --dry-run` then without `--dry-run` to backfill all locale `.xlf` files (decision 3).
- One real end-to-end run of `review_pipeline.py` option 1 against live Ollama / an API key, picking a model at each of the three prompts, then open the touched `.xlf` and check Part 5's boxes.
- `pip install huggingface_hub` in the pipeline's Python if the GGUF review-model picker should enumerate repo files (falls back to a manual filename prompt otherwise).

---

## Part 0 — TL;DR

peripateticware already has the *loop* (translate → review → redrive) and a
per-key XLIFF-1.2 file carrying a W3C-PROV JSON-LD graph. What it lacks
versus `content-provenance`:

1. **Structured agents.** Today an agent is one label string
   (`"Translation Engine Profile: OLLAMA-mistral …"`). CP records
   `agent_type` (SoftwareAgent vs Person), `model_version`, `organization`,
   provider — as real fields.
2. **Human actors.** peripateticware has *no* concept of a named human
   translator/reviewer/operator in the graph. CP makes a human a
   first-class `prov:Person` agent written into the file itself.
3. **Distinct activities.** Every peripateticware activity is
   `activity:translation-<key>-<ts>`. CP separates `Translation`,
   `Review`, and `QualityAssessment` activities, each with its own agent
   and `wasInformedBy` links.
4. **The review model is never recorded.** The QA reviewer
   (TowerInstruct) leaves only a free-text `prov:qaEvaluatorNote` and a
   `qa_score=NN` substring inside `prov:overwriteReason`. There is no
   `agent:` node for it, no activity, and `retranslate_mt.py` drops the
   report's `reviewer` label entirely at write-back.
5. **No model selection in the recommended pipeline.**
   `review_pipeline.py` options 1–3 (the "new pipeline") never prompt for
   a model — the reviewer is a hard-coded GGUF (env-var only) and the
   redrive is the fixed Lara→DeepL→Microsoft NMT chain. The three
   choosers that *do* exist are only wired into the legacy crawler flows
   (options 6–8). `translate_sync.py`'s wizard picks a *provider* but
   never a *model*.
6. **No live model discovery** beyond `ollama list`. CP has
   `GET /api/v1/models/{provider}` for Ollama, Anthropic, Gemini, OpenAI,
   LMStudio, vLLM.
7. **Missing relations / nodes.** No `prov:wasRevisionOf`, no
   `wasInformedBy`, no quality-score node.

The plan closes 1–7 with two new shared modules, changes to five existing
scripts, an expanded JSON-LD `@context`, and a one-off backfill for
existing `.xlf` files.

---

## Part 1 — What exists today

### 1.1 content-provenance (the reference)

| Capability | Where |
|---|---|
| `ProvenanceAgent{name, agent_type, model_version, organization, metadata}` | `app/models/schemas.py:197` |
| Human translator / reviewer resolved to a `Person` agent by name | `app/api/translations.py:52-79`, `prov_builder.py:373` |
| Distinct activities: `Translation`, `Review`, `QualityAssessment`, `StyleAssessment` | `app/core/prov_builder.py` |
| `QualityAssessment` activity carries `provx:score`, `provx:reasons`; redrive `wasInformedBy` it | `prov_builder.py:207-240` |
| Per-version agent attribution (`TranslationUnitVersion.translated_by_agent_id`, `source_event ∈ initial\|human_edit\|import\|redrive`) | `schemas.py:275`, `xliff_service.py:320-328` |
| `wasRevisionOf` chain emitted per version | `prov_builder.py:195-206` |
| Agent details embedded in XLIFF notes (`name`, `agentType`, `modelVersion`, `organization`) | `xliff_service.py:260-267` |
| Live model discovery `GET /api/v1/models/{provider}` (ollama/anthropic/gemini/openai/lmstudio/vllm) | `app/api/models.py`, `app/core/llm_clients.py:88-165` |
| Per-request provider **and** model for translate / evaluate / redrive — three independent axes | `TranslateRequest.model`, `RedriveRunRequest.scoring_model` / `redrive_model`, `EvaluateRequest.model` (Phase 16/18) |
| UI: provider dropdown reveals a live model dropdown; Redrive Console has separate "Evaluate with" / "Retranslate with" pickers | `RedriveConsole.tsx`, `LocaleSelect.tsx` |

CP has **no interactive CLI** — model choice is the web UI's provider +
live-model dropdowns. peripateticware has no such UI, so the interactive
scripts *are* peripateticware's equivalent surface.

### 1.2 peripateticware localization pipeline

Scripts under `frontend/scripts/` (local-only, gitignored unless force-added):

| Script | Role | Model selection today |
|---|---|---|
| `translate_sync.py` (1660 ln) | Stage 1 — EN→locale bulk translate; also holds the XLIFF/PROV toolkit | Wizard picks **provider only**; model from env (`CLAUDE_MODEL`, `OLLAMA_MODEL_TEXT`, `GEMINI_MODEL`) with hard-coded fallbacks |
| `qa_review_llamacpp.py` (860 ln) | Stage 2 — offline file-based reviewer/ranker, TowerInstruct via llama-cpp or Ollama | **Env only** (`TOWER_GGUF_REPO`, `TOWER_GGUF_FILE`, `TOWER_OLLAMA_MODEL`); no CLI, not promptable |
| `localization_qa_crawler.py` (748 ln) | Legacy Stage 2 — Playwright crawl + QE model | `--model` CLI |
| `mt_fallback.py` (789 ln) | Redrive engines — Lara→DeepL→Microsoft NMT + `UsageLedger` | Fixed engines, `label` per engine, nothing to pick |
| `retranslate_mt.py` (551 ln) | Stage 2+3 driver — ranked report → MT chain → JSON + `.xlf` write-back | None (uses `mt_fallback` chain) |
| `retranslate_flagged.py` (467 ln) | Legacy Stage 3 — crawler report → one chosen provider/model | `--provider` / `--model` CLI |
| `review_pipeline.py` (648 ln) | Interactive orchestrator | `choose_review_model()` + `choose_retranslate_provider_and_model()` — **only used by legacy options 6–8** |

### 1.3 The current provenance graph (per `{code}.xlf`)

XLIFF 1.2, graph in `<header><meta-group category="w3c-prov-jsonld"><meta type="provenance-graph">`.
Built by `translate_sync.build_or_update_prov_graph()` (line 1044); overwrites
applied by `retranslate_flagged.apply_xliff_overwrites()` (line 212) and
`retranslate_mt.apply_ns_xliff_overwrites()` (line 236).

Node shapes emitted now:

```jsonc
// Agent — a bare label, nothing structured
{ "@id": "agent:OLLAMA-mistral_Profile__Dynamic_Routing___Temp__0.3_",
  "@type": "prov:Agent",
  "prov:label": "Translation Engine Profile: OLLAMA-mistral [Profile: Dynamic Routing | Temp: 0.3]" }

// Activity — no activityType; translate / review / redrive all look identical
{ "@id": "activity:translation-<key>-<ts>",
  "@type": "prov:Activity",
  "prov:startTime": "<ts>",
  "actor": { "@id": "agent:OLLAMA-mistral…" } }

{ "@id": "entity:source-<key>", "@type": "prov:Entity", "prov:value": "<en>" }

{ "@id": "entity:target-<key>-v<N>", "@type": "prov:Entity", "prov:value": "<tgt>",
  "generated_by": { "@id": "activity:translation-<key>-<ts>" },
  "used_source":  { "@id": "entity:source-<key>" },
  "derived_from": { "@id": "entity:target-<key>-v<N-1>" },      // v>1 only
  // added on redrive/overwrite:
  "prov:overwroteTranslationBy": "<old actor label>",
  "prov:overwriteReason": "qa_score=12: placeholder_broken",
  "prov:qaEvaluatorNote": "<TowerInstruct raw error analysis>" }
```

`@context` today defines only `prov`, `xsd`, `actor`, `generated_by`,
`used_source`, `derived_from` (`translate_sync.py:1035`). Every
`prov:overwrote* / prov:qaEvaluatorNote` term is currently undefined
JSON-LD.

---

## Part 2 — Target state

### 2.1 Structured actor model

New dataclass in a shared module (`frontend/scripts/localization_provenance.py`):

```python
@dataclass
class Actor:
    kind: str                 # "ai" | "human"
    name: str                 # "claude-sonnet-4-6"  OR  "Paul Cerda"
    role: str                 # "translator" | "reviewer" | "redriver" | "operator"
    provider: str | None = None      # "CLAUDE" | "OLLAMA" | "MICROSOFT" | None (human)
    model: str | None = None         # exact model id / gguf file / engine id
    model_version: str | None = None # resolved build id when the API returns one
    organization: str | None = None  # "Anthropic" | "Google" | "Microsoft" | "Unbabel" | "Translated" | employer
    metadata: dict = field(default_factory=dict)   # temperature, n_ctx, quant, gguf repo, api_base, threshold…
```

`PROVIDER_ORG` map (`OLLAMA→"local"`, `CLAUDE→"Anthropic"`, `GEMINI→"Google"`,
`DEEPL→"DeepL"`, `MICROSOFT→"Microsoft"`, `GOOGLE_TRANSLATE→"Google"`,
`LARA→"Translated"`, `TOWER→"Unbabel"`).

### 2.2 Agent node — new shape

```jsonc
{ "@id": "agent:CLAUDE:claude-sonnet-4-6",
  "@type": "prov:SoftwareAgent",
  "prov:label": "claude-sonnet-4-6",
  "provx:provider": "CLAUDE",
  "provx:model": "claude-sonnet-4-6",
  "schema:softwareVersion": "claude-sonnet-4-6-20250219",   // when the Models API returns it
  "provx:organization": "Anthropic",
  "provx:role": "translator",
  "provx:parameters": { "temperature": 0.3, "profile": "Dynamic Routing" } }

// Human — structurally identical, agentType is the only real difference (CP's design)
{ "@id": "agent:person:paul-cerda",
  "@type": "prov:Person",
  "prov:label": "Paul Cerda",
  "provx:role": "reviewer",
  "provx:organization": "Peripateticware" }
```

### 2.3 Activity node — typed

```jsonc
{ "@id": "activity:translate-<key>-<ts>",   "@type": "prov:Activity",
  "provx:activityType": "translate",        // translate | review | redrive
  "prov:startTime": "<ts>", "prov:endTime": "<ts>",
  "prov:wasAssociatedWith": [ { "@id": "agent:CLAUDE:claude-sonnet-4-6" },
                              { "@id": "agent:person:paul-cerda", "provx:role": "operator" } ] }

{ "@id": "activity:review-<key>-<ts>",      "@type": "prov:Activity",
  "provx:activityType": "review",
  "prov:startTime": "<ts>",
  "prov:wasAssociatedWith": [ { "@id": "agent:TOWER:TowerInstruct-7B-v0.1-Q4_K_M" } ],
  "prov:used": { "@id": "entity:target-<key>-v<N>" },
  "provx:qualityScore": 12,
  "provx:qaReasons": ["placeholder_broken"],
  "provx:qaEvaluatorNote": "<raw model text>" }

{ "@id": "activity:redrive-<key>-<ts>",     "@type": "prov:Activity",
  "provx:activityType": "redrive",
  "prov:startTime": "<ts>",
  "prov:wasAssociatedWith": [ { "@id": "agent:MICROSOFT:azure-cognitive-v3" },
                              { "@id": "agent:person:paul-cerda", "provx:role": "operator" } ],
  "prov:wasInformedBy": { "@id": "activity:review-<key>-<ts>" } }   // the formal "redriven BECAUSE flagged" link
```

### 2.4 Target entity — revision chain

```jsonc
{ "@id": "entity:target-<key>-v<N>", "@type": "prov:Entity", "prov:value": "<tgt>",
  "prov:wasGeneratedBy": { "@id": "activity:redrive-<key>-<ts>" },
  "prov:wasAttributedTo": { "@id": "agent:MICROSOFT:azure-cognitive-v3" },
  "prov:used":            { "@id": "entity:source-<key>" },
  "prov:wasRevisionOf":   { "@id": "entity:target-<key>-v<N-1>" },
  "provx:overwroteTranslationBy": { "@id": "agent:OLLAMA:mistral" },
  "provx:overwriteReason": "qa_score=12: placeholder_broken" }
```

### 2.5 `@context` additions

Add to `_PROV_CONTEXT`: `schema` (`http://schema.org/`), `provx`
(`urn:peripateticware:provenance:`), `softwareVersion`
(`schema:softwareVersion`), plus term mappings for `wasAssociatedWith`,
`wasGeneratedBy`, `wasAttributedTo`, `used`, `wasRevisionOf`,
`wasInformedBy`, `activityType`, `provider`, `model`, `organization`,
`role`, `parameters`, `qualityScore`, `qaReasons`, `qaEvaluatorNote`,
`overwroteTranslationBy`, `overwriteReason`. Keep the legacy short terms
(`actor`, `generated_by`, `used_source`, `derived_from`) as aliases so old
files stay resolvable. Backfill in place, same self-healing pattern the
code already uses for `@context` (`translate_sync.py:1054-1063`).

---

## Part 3 — The three interactive choosers

### 3.1 New module `frontend/scripts/model_registry.py`

Port of CP's `app/core/llm_clients.py` list functions + `app/api/models.py`:

```python
def list_models(provider: str, *, timeout=10) -> list[str]:
    # OLLAMA     -> GET {OLLAMA_URL}/api/tags           -> [m["name"]]
    # CLAUDE     -> GET https://api.anthropic.com/v1/models  (x-api-key, anthropic-version)
    # GEMINI     -> GET .../v1beta/models  filter supportedGenerationMethods ∋ generateContent
    # LMSTUDIO   -> GET {LMSTUDIO_URL}/v1/models
    # VLLM       -> GET {VLLM_URL}/v1/models
    # OPENAI     -> GET https://api.openai.com/v1/models  filter id ∋ gpt / o1 / o3
    # DEEPL/GOOGLE_TRANSLATE/MICROSOFT -> []   (single fixed engine, nothing to pick)
    # TOWER      -> huggingface_hub.list_repo_files(repo) filtered to *.gguf   (review model)

def choose_model(role_label: str, provider: str, *, default: str | None = None,
                 allow_custom: bool = True) -> str | None:
    # live list -> numbered menu -> "Type a custom name…" -> free text
    # returns None for the no-model NMT providers
```

Fail-soft: any network/credential error → fall back to the existing static
presets in `review_pipeline.py` (move those into this module as
`FALLBACK_PRESETS[provider]`) plus free-text entry. Never blocks the run.

### 3.2 `choose_translation_model()` — Stage 1 + LLM redrive

Provider menu (`OLLAMA / CLAUDE / GEMINI / DEEPL / GOOGLE_TRANSLATE /
MICROSOFT`) → `choose_model("translation", provider)`. Returns
`(provider, model)`. Used by:
- `translate_sync.py` wizard (new — currently provider-only).
- `choose_redrive_model()` when the operator picks "LLM redrive".

### 3.3 `choose_review_model()` — Stage 2

Backend menu:
- `llama.cpp (GGUF)` → `choose_model("review", "TOWER")` lists `*.gguf` in
  `TOWER_GGUF_REPO` (or accept `repo::file`), plus custom HF repo entry.
- `Ollama` → `choose_model("review", "OLLAMA")`.
- `Hosted judge (Claude / Gemini)` → **new capability**, see Part 6; mirrors
  CP's `scoring_provider`. Optional, phase 2.
- `Deterministic checks only` → no model.

Returns an `Actor(kind="ai", role="reviewer", provider=…, model=…,
organization=…, metadata={quant, n_ctx, n_gpu_layers, gguf_repo})`.

### 3.4 `choose_redrive_model()` — Stage 3, deliberately independent

Two modes:
1. **Free-tier NMT chain** (default, existing) — Lara→DeepL→Microsoft.
   Each engine already carries a `label`; wrap each as an `Actor`
   (`provider`, `organization`, `metadata={tier, monthly_limit}`). The
   *effective* engine per key is known only after `mt_fallback` runs, so
   the per-key `Actor` is taken from `result["engine_name"]` at write-back
   (already tracked — `retranslate_mt.py:464`).
2. **Single LLM** — `choose_translation_model()` again, but stored under
   `role="redriver"` and asked separately so it can be a stronger/different
   model than Stage 1 (CP's "Retranslate with" picker). Routes through
   `retranslate_flagged.py`'s existing `--provider/--model` path instead of
   the NMT chain.

### 3.5 `choose_operator()` — the human in the loop

Prompt once per `review_pipeline.py` session:
`name` (default from `git config user.name` → `$USERNAME`), `role`
(`operator` default; `reviewer` if they will sign off), `organization`
(default `"Peripateticware"`). Produces an `Actor(kind="human")` attached
via `prov:wasAssociatedWith` (role `operator`) to every activity the
session generates — the missing "who ran this" that CP gets from
`translator_name` / `reviewer_name`. A `--operator "Name <role>"` CLI arg
on each sub-script for non-interactive runs.

### 3.6 Wiring (the actual gap in `review_pipeline.py`)

`flow_offline_review`, `flow_mt_retranslate`, `flow_full_offline_pipeline`
today collect **zero** model info. Change:

| Flow | Add |
|---|---|
| `flow_offline_review` (opt 2) | `choose_review_model()` → pass `--backend/--gguf-repo/--gguf-file/--ollama-model` + `--operator` to `qa_review_llamacpp.py` |
| `flow_mt_retranslate` (opt 3) | `choose_redrive_model()` + `choose_operator()` → pass engine mode + `--redrive-provider/--redrive-model` + `--operator` to `retranslate_mt.py` |
| `flow_full_offline_pipeline` (opt 1) | all three choosers up front, threaded into both sub-calls |

---

## Part 4 — File-by-file changes

### 4.1 NEW `frontend/scripts/localization_provenance.py`
- `Actor` dataclass, `PROVIDER_ORG`, `actor_to_agent_node(actor) -> dict`.
- `build_prov_graph(key, src, tgt, *, activity_type, actors, version,
  ts, existing_graph, quality=None, informed_by=None, revision_of=None)` —
  supersedes `build_or_update_prov_graph`; emits typed activity, structured
  agents (1..n), `wasRevisionOf`, `wasInformedBy`, quality block.
- `EXTENDED_PROV_CONTEXT`.
- `upgrade_legacy_graph(graph) -> dict` — parses old
  `"Translation Engine Profile: PROVIDER-model […]"` labels into structured
  agent nodes; adds missing `@context` terms; idempotent.
- Keep `build_or_update_prov_graph` as a thin shim calling the new fn with
  `activity_type="translate"`, one AI actor — **backward compatible**.

### 4.2 NEW `frontend/scripts/model_registry.py`
- `list_models(provider)`, `choose_model(role, provider)`,
  `FALLBACK_PRESETS`, `resolve_org(provider)`.
- Depends only on `requests` + optional `huggingface_hub` (already a dep).

### 4.3 `translate_sync.py`
- Import the toolkit from `localization_provenance` (move
  `build_or_update_prov_graph`, `_PROV_CONTEXT`,
  `parse_existing_xliff_with_prov`, `write_xliff_prov_file` there; re-export
  for callers). *Mechanical; no behaviour change on its own.*
- `run_interactive_wizard()` → after provider pick, call
  `model_registry.choose_model("translation", provider)`; return `model`.
- `sync_pipeline()` → add `--model` arg; pass to `UniversalOrchestrator`.
- `UniversalOrchestrator.__init__(provider, content_type, style, model=None)`
  — use `model` over the env default; keep env as fallback.
- Line ~1561: replace
  `build_or_update_prov_graph(key, …, engine.get_method_string(), …)`
  with `build_prov_graph(key, …, activity_type="translate",
  actors=[engine.as_actor(), operator_actor], …)`.
  Add `UniversalOrchestrator.as_actor() -> Actor`.
- Prompt `choose_operator()` in the wizard (skip on `--non-interactive`
  unless `--operator` given).

### 4.4 `qa_review_llamacpp.py`
- New CLI: `--backend {llamacpp,ollama,none}`, `--gguf-repo`, `--gguf-file`,
  `--ollama-model`, `--operator` (override the env-only config).
- `TowerReviewer.as_actor() -> Actor` (kind=ai, role=reviewer, provider,
  model, organization="Unbabel", metadata={quant,n_ctx,n_gpu_layers,repo}).
- Report: add `reviewer_actor` (full dict) alongside the existing
  `reviewer` string, **and** stamp each item with `item["reviewer"] =
  reviewer_actor["@id"]` so write-back can attribute per key even if a
  future run mixes reviewers.
- *Optional (phase 2):* `--write-xliff` — emit a `review` activity into
  each `.xlf` at review time so a review that flags nothing still leaves a
  provenance trail (today only an overwrite writes provenance).

### 4.5 `mt_fallback.py`
- Each engine class grows `as_actor() -> Actor` (`LaraEngine` →
  org "Translated", `DeepLEngine` → "DeepL", `MicrosoftEngine` →
  "Microsoft"; metadata `{tier, monthly_limit, api_version}`).
- `FallbackTranslator.translate_one` result already returns
  `engine_name`/`engine`; add `engine_actor` to the returned dict.

### 4.6 `retranslate_mt.py`
- Read `report["reviewer_actor"]` (+ per-item `reviewer`); build the
  reviewer `Actor`.
- `--redrive-provider` / `--redrive-model` / `--operator` args. When
  `--redrive-provider` is an LLM, delegate to `retranslate_flagged.py`'s
  path instead of the NMT chain (or import its translate fn).
- `rec` gains `reviewer_actor`, `redrive_actor`, `quality={score,reasons,note}`.
- `apply_xliff_overwrites` / `apply_ns_xliff_overwrites` calls pass the new
  fields.

### 4.7 `retranslate_flagged.py`
- `find_actor_for_version` → return the agent `@id` (structured) not the
  label; tolerate both old and new graph shapes.
- `apply_xliff_overwrites(locale, updates, fallback_actor)` — `updates[key]`
  may carry `redrive_actor` (Actor), `reviewer_actor` (Actor),
  `quality` (dict). Emit a `redrive` activity + a `review` activity
  (`wasInformedBy` link) via `build_prov_graph`; set `wasRevisionOf` on the
  new target entity; move `overwriteReason`/`qaEvaluatorNote` onto the
  review activity (keep a copy on the entity for one release for
  compatibility).
- `--operator` arg → operator `Actor` on every activity.

### 4.8 `review_pipeline.py`
- Move `CLAUDE_MODEL_PRESETS` / `GEMINI_MODEL_PRESETS` →
  `model_registry.FALLBACK_PRESETS`.
- Replace `choose_review_model()` / `choose_retranslate_provider_and_model()`
  bodies with `model_registry.choose_model(...)` calls (keep the function
  names / return shapes).
- Add `choose_translation_model()`, `choose_redrive_model()`,
  `choose_operator()`.
- Wire the three "new pipeline" flows (Part 3.6). Persist the session's
  choices to `frontend/qa/last_pipeline_config.json` so re-runs pre-fill.

### 4.9 NEW `frontend/scripts/upgrade_xliff_prov.py`
One-off: walk every `public/locales/{code}.xlf` and
`public/locales/{code}/{ns}.xlf`, run `upgrade_legacy_graph`, rewrite via
`write_xliff_prov_file`. `--dry-run` diff first. Idempotent — safe to run
repeatedly and safe to skip (new writes self-heal `@context`, but agent
nodes only upgrade where touched, so a batch pass is worth it).

### 4.10 Docs
- Update `localization-qa-improvement-plan.md` §Part 5 (provenance) and
  `CONTENT_MANAGEMENT_GUIDE.md` with the new graph shape + chooser flow.
- Short `frontend/scripts/README-provenance.md`: the node vocabulary and a
  worked before/after example (Part 2.2–2.4 of this doc).

---

## Part 5 — Data captured per XLIFF file (acceptance criteria)

For any translated key, the `.xlf` graph must let a reader answer, without
any external DB:

- [ ] **Which model** produced the current target — provider, model id,
      resolved build/version, organization, key parameters (temp, quant).
- [ ] **Which model reviewed** it — same fields — and **what it said**
      (score, reason codes, raw note).
- [ ] **Which engine redrove** it, and the **formal link** that the redrive
      happened *because* the review flagged the prior version
      (`wasInformedBy`).
- [ ] **Which human** ran each stage (operator) and **who signed off**
      (reviewer), by name, as a `prov:Person` node in the file.
- [ ] The **full version chain** v1→vN via `wasRevisionOf`, each version
      attributed to its own agent (AI or human), each with its
      `provx:overwroteTranslationBy`.
- [ ] Graph is **resolvable JSON-LD** — every term defined in `@context`.
- [ ] Round-trips: `parse_existing_xliff_with_prov` → `build_prov_graph`
      → `write_xliff_prov_file` is stable (no data loss, no dupe nodes).

Parity check against CP: agent fields = `xliff_service.py:260-267`;
activity typing + `wasInformedBy` = `prov_builder.py` §4c; `wasRevisionOf`
chain = `prov_builder.py:195-206`; per-version agent = `xliff_service.py:320`.

---

## Part 6 — Optional: hosted review judge (closer CP parity)

CP's evaluator is multi-provider (`scoring_provider` ∈ claude / openai /
gemini / mprometheus / …). peripateticware's reviewer is TowerInstruct
only. To match:

- Add a `HostedJudge` backend to `qa_review_llamacpp.py` (or a sibling
  `qa_review_hosted.py`) using the same `[INST]…[/INST]` error-span prompt,
  provider `CLAUDE`/`GEMINI`, returning the same
  `score = max(0, 100 − 25·crit − 10·maj − 3·min)`.
- `choose_review_model()` gains the "Hosted judge" branch (3.3).
- Keeps scores comparable: identical prompt + weights, only the model
  differs. Mark hosted-judge scores in the report so a downstream reader
  knows which model judged.

Lower priority — the three choosers + full provenance capture (Parts 3–5)
are the core ask; this is the stretch item.

---

## Part 7 — Implementation sequence

1. **`localization_provenance.py`** — `Actor`, `actor_to_agent_node`,
   `build_prov_graph`, `EXTENDED_PROV_CONTEXT`, `upgrade_legacy_graph`,
   back-compat shim. Unit-test round-trip + legacy upgrade offline. *No
   other script changes yet — everything still calls the shim.*
2. **`model_registry.py`** — `list_models` + `choose_model` +
   `FALLBACK_PRESETS`. `--selftest` prints each provider's live list (or the
   fallback + reason). No credential needed to test the fallback path.
3. **`review_pipeline.py`** — new choosers + wire the three new-pipeline
   flows; persist `last_pipeline_config.json`. Choices are collected and
   **passed as args** but sub-scripts can still ignore unknown args → no
   breakage while 4–6 land.
4. **`qa_review_llamacpp.py`** — CLI overrides + `as_actor()` +
   `reviewer_actor` in the report.
5. **`retranslate_mt.py` / `retranslate_flagged.py` / `mt_fallback.py`** —
   consume `reviewer_actor`, emit typed `review`+`redrive` activities,
   `wasInformedBy`, `wasRevisionOf`, operator actor.
6. **`translate_sync.py`** — wizard model pick + `--model` +
   `UniversalOrchestrator.as_actor()` + typed `translate` activity +
   operator.
7. **`upgrade_xliff_prov.py`** — dry-run, eyeball a diff on `it.xlf`, then
   full run across all locales/namespaces.
8. **End-to-end**: full offline pipeline on one locale (`it`), pick a
   model at each of the three prompts, confirm the resulting `it.xlf` graph
   satisfies every box in Part 5. Re-review to confirm stability.

Order rationale: the provenance module is the shared contract and the
highest-risk piece (graph correctness, round-trip, back-compat), so it is
built and tested first behind the shim; the choosers are pure input
collection and can land next without forcing the write-path changes;
write-path scripts follow; the destructive-ish backfill is last, after the
new shape is proven.

---

## Part 8 — Decisions (resolved 2026-09-02)

1. **`provx:` IRI base** — **`urn:peripateticware:provenance:`** (URN, no
   need to resolve). If external consumption is needed later, do a backfill
   pass to a real `https://` namespace then.
2. **XLIFF 1.2 vs 2.0** — **stay on 1.2** for now. XLIFF 2.0 alignment is a
   separate future project, not in this scope.
3. **Backfill scope** — **one-off `upgrade_xliff_prov.py` pass** over all
   locales × (root + 4 namespaces) now (§4.9).
4. **Operator identity** — default to `git config user.name` → `$USERNAME`,
   editable at the prompt, overridable with `--operator`. **Make the
   default source configurable** via env var `LOCALIZATION_OPERATOR`
   (and `LOCALIZATION_OPERATOR_ROLE` / `LOCALIZATION_OPERATOR_ORG`).
5. **Hosted judge (Part 6)** — **deferred.** Ship the three choosers +
   full provenance capture first.
6. **Activity / version vocabulary** — **mirror CP exactly.** Activity
   types `Translation` / `Review` / `QualityAssessment`; version
   `source_event ∈ initial | human_edit | import | redrive | revert`.
7. **Toolkit location** — **move** `build_or_update_prov_graph`,
   `parse_existing_xliff_with_prov`, `write_xliff_prov_file`, `_PROV_CONTEXT`
   into `localization_provenance.py`; re-export from `translate_sync.py`
   for back-compat.
8. **Config persistence** — **confirmed.** Session picks →
   `frontend/qa/last_pipeline_config.json`, git-ignored with the rest of
   `frontend/qa/`.
