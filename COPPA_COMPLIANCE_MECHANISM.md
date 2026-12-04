# COPPA Compliance Mechanism — Peripateticware

What legal basis the app relies on for collecting personal information from
students under 13, what it requires operationally, and what's actually
built vs. still open. Written as part of `CHILD_SAFE_SDK_COMPLIANCE_PLAN.md`
item 7 (2026-10-12). **Not a legal opinion** — written by engineering from
the FTC's published COPPA FAQ and this repo's code; have counsel review
before scaling past a pilot with real under-13 students.

## 1. The provision relied on

COPPA (15 U.S.C. §6501 et seq., 16 C.F.R. Part 312) normally requires
**verifiable parental consent** before collecting personal information from
a child under 13. The FTC's COPPA FAQ (section "Can schools consent...")
recognizes a narrower exception: a school may consent on parents' behalf
*when the information is collected for the school's own educational
purposes, nothing else, and the school has a method to notify parents it
will be sharing children's information with the operator*. This is the
"school official"/"school-authorized" exception this app's store listings
describe as "school authorization + guardian consent."

This exception does **not** cover data used for the operator's own
commercial purposes outside the educational context (e.g., marketing,
behavioral ads, selling data). It's consistent with this app's "no ads, no
third-party ad tracking, data never sold" posture — if that posture ever
changes, the exception stops applying and direct verifiable parental
consent becomes necessary.

## 2. What this requires operationally

Per the FTC guidance, relying on school consent requires:
1. The school/district is the one engaging the app for its own educational
   purpose (not the family signing up independently for a consumer product).
2. Personal information is used only for that educational purpose — not
   retained, used, or disclosed for any other commercial purpose.
3. The school has a way to notify parents what's being collected and that
   the school has consented on their behalf (even if the operator isn't the
   one sending that notice).
4. The operator still owes the same data-minimization, security, and
   deletion obligations it would under direct parental consent.

## 3. What's actually built (verified in code, not just docs)

- `backend/routes/classrooms.py::accept_invite` — a student invite with
  `date_of_birth` placing them under 13 does not activate
  (`is_active=False`) until a parental-consent record exists; the account
  is gated, not just logged as needing consent.
- `backend/services/privacy_engine.py` + `wayfinding_consent.py` — a
  second, independent age/jurisdiction-based gate on GPS/location writes,
  checked against real `consent_logs` / `ConsentRecord` tables (not a
  stub) — confirmed live-verified post-deploy per
  `PRIVACY_ENFORCEMENT_HANDOFF.md`.
- `backend/routes/inference.py::_is_third_party_ai_sharing_permitted` — a
  hard floor: an under-13 (or otherwise consent-flagged) student's free-text
  input never reaches a real third-party LLM provider; they get a curated
  question bank instead. This is the control that keeps "Ask Peri" from
  being an uncontrolled channel for a child's personal information to leave
  the school's educational context to Anthropic/OpenAI.

## 4. What's still open

- **`ENFORCEMENT_MODE=log` in prod (confirmed 2026-10-12).** The consent
  gates above compute `would_block` correctly, but the global submission
  enforcement path only *logs* the violation rather than refusing the
  write for enforcement paths that key off `ENFORCEMENT_MODE` (the GPS/
  location-streaming and under-13 AI-sharing gates are hard-coded to block
  unconditionally per the code comments, but `enforce_on_submission()`'s
  general path is not). This is a live decision the user needs to make —
  see `CHILD_SAFE_SDK_COMPLIANCE_PLAN.md` item 4 — not something to flip
  silently given the prior "~100% block rate" regression this surfaced
  during testing.
- **No written notice-to-parents template.** Requirement 3 above (school
  must be able to notify parents) isn't something code can satisfy —
  confirm each onboarded school/district actually sends such a notice, or
  provide one they can use. Worth adding to the school-onboarding checklist
  if one doesn't already exist.
- **Scope creep risk**: if a future feature uses student data for anything
  outside the educational purpose (e.g., product analytics on student
  behavior, even in aggregate, sold or shared outside the school
  relationship), the school-consent exception stops covering it and direct
  verifiable parental consent would be required instead. Flag this in
  design review for any new feature that touches student data.
- **Counsel review** of this whole mechanism hasn't happened yet (per this
  doc's own header) — recommended before onboarding schools at any scale
  beyond a small pilot.
