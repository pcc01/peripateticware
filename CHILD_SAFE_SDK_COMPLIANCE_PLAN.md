# Child-Safe SDK / Children's-Privacy Compliance — Evaluation & Plan (2026-10-12)

Scope: `mobile/` (iOS + Android, Expo/React Native). Evaluated against Google
Play's Families Policy (SDK requirements + Target Audience/Content/Data
Safety) and Apple's App Store Review Guideline 1.3 (Kids Category) + App
Privacy, with COPPA as the shared legal backbone both stores build their
rules on.

## 1. What's already compliant (verified against code, not docs)

Checked directly: `mobile/package.json`, `mobile/android/**/*.gradle`,
`mobile/ios/Podfile.lock`, `mobile/android/app/src/main/AndroidManifest.xml`.

- No ad network SDKs (AdMob, AppLovin, Unity Ads, ironSource, Chartboost, …)
- No third-party analytics/tracking SDKs (Firebase Analytics, Mixpanel,
  Amplitude, Segment, AppsFlyer, Branch, OneSignal, …)
- No crash-reporting SDK (Crashlytics, Sentry, Bugsnag — none found)
- No `com.google.android.gms.permission.AD_ID` in the manifest
- Google Maps is used in its default form (no Ads/ID-linked add-ons)
- Everything else is Expo/React Native first-party modules or Expo's own
  EAS Update infrastructure

**Conclusion**: the app's actual SDK footprint already satisfies Google's
child-safe-SDK bar and Apple's third-party-analytics restriction, by virtue
of using almost no third-party SDKs at all. The real risk is everything
below — declarations and enforcement that don't yet match that clean state,
or aren't locked down to stay that way.

## 2. Gaps to close before submitting with child/student users

### P0 — blocking

1. **✅ RESOLVED 2026-10-12 — the "Crash Data" claim.** Removed from both
   Apple App Privacy and Google Data Safety tables in
   `docs/store-listings.md` (no crash-reporting SDK exists in the
   codebase; a note now explains platform-native App Store Connect / Play
   Console crash reports aren't app-collected data and don't need an
   entry). If a real diagnostics tool is added later, it must go through
   the SDK allowlist check (item 6) first.

2. **✅ RESOLVED 2026-10-12 — disclose EAS Update.** Added to both the
   Apple App Privacy answers ("Device ID / Other Diagnostic Data") and the
   Google Data Safety form ("Device or other IDs", shared with Expo for
   App Functionality / OTA update delivery, not ads) in
   `docs/store-listings.md`.

3. **◐ PARTIALLY RESOLVED 2026-10-12 — Target Audience / Families Policy
   declaration.** `docs/store-listings.md` no longer hedges with "if you
   keep under-13 users" — it now states plainly that the app has real
   under-13 students (`age_group='under_13'` is a live account state) and
   that Families Policy applies. **Still manual**: actually setting
   **Play Console → App content → Target audience and content** to
   declare the real age range, including under-13, isn't something this
   session can do (no Play Console API access) — do this before
   submission. Same for confirming the Apple age-rating questionnaire
   answers match. Google can also reclassify an app as child-directed from
   content/behavior signals regardless of the console declaration — the
   declaration documents intent, it doesn't substitute for keeping the
   actual data practices (no ads, no tracking, consent-gated location)
   true.

4. **✅ FIXED 2026-10-12 — the GDPR under-16 consent-gating gap.**
   `routes/classrooms.py::accept_invite`'s age gate was COPPA-only
   (hardcoded `age < 13`); a GDPR-jurisdiction student aged 13-15 was
   activated immediately with `requires_parental_consent` left at its
   `False` default, which silently exempted them from all three downstream
   gates keyed off that column (the third-party-AI-sharing floor in
   `inference.py`, the wayfinding age floor in `wayfinding_consent.py`, and
   the GPS-consent gate in `sessions.py`) — a real EU minor's data could
   reach Anthropic's API with zero parental consent collected anywhere.
   Fixed by making the 13-15 branch jurisdiction-aware: it now calls the
   same `identify_jurisdiction()`/`merge_jurisdictions()` the GPS-consent
   enforcement path already uses, and gates (deactivates pending consent,
   same as the under-13 flow) only when the org's resolved jurisdiction has
   a `consent_rules` entry requiring it for `under_16` (true for `gdpr_eu`,
   `aepd_ar`, per the seeded catalog) — a COPPA-only US org's 14-year-old
   is unaffected, same as before. Because the three downstream gates all
   key off `requires_parental_consent`, fixing it at the source
   automatically closes all three without touching their code. One
   behavioral nuance worth knowing, not a bug: once a gated GDPR under-16
   student's parent *does* consent, `age_group` stays `under_16` (not
   `under_13`), so the AI-sharing floor correctly re-permits real-LLM access
   post-consent — unlike under-13, where the floor is a hard "no consent
   path unlocks this" product decision. That asymmetry matches GDPR's
   actual legal shape (processing is fine *with* valid consent) rather than
   COPPA's stricter-than-required product choice for under-13, but it's a
   judgment call worth being aware of, not something I verified against
   counsel.
   **Not yet done**: no automated test covers this new branch (local
   `pytest` couldn't run — this machine's Python env is missing
   `sqlalchemy`/the backend's deps entirely, not just a DB). Syntax-checked
   only (`python -m py_compile`). **Run the backend test suite in CI before
   merging** — tracked in §4 below.

5. **◐ RESOLVED WHERE POSSIBLE — third-party AI vendor terms for minors,
   now against Anthropic's primary sources (fetched directly 2026-10-12,
   not secondary trackers).** Confirmed at anthropic.com/legal/aup:
   "minor" = anyone **under 18**, and organizations letting minors interact
   directly with an Anthropic-API-based product must follow
   [a support article](https://support.claude.com/en/articles/9307344) and
   "all applicable laws." That article's actual requirements (fetched
   directly) are a checklist, not an age-based hard block:
   - Age verification "to ensure only intended users can access the
     product" — **have this**: `date_of_birth` at classroom-invite time.
   - Content moderation/filtering for inappropriate content — **status
     unconfirmed**, didn't find a moderation layer on the Ask Peri path in
     this review; check before relying on this box being checked.
   - Use Anthropic's optional **child-safety system prompt** alongside your
     own safeguards — **not currently used**; `SYSTEM_PERI`
     (`services/prompt_library.py`) is a persona prompt only. Worth
     requesting this from Anthropic given real under-18 users.
   - **Disclose to users they're interacting with AI, not a human** — the
     backend system prompt doesn't say this explicitly, and I didn't check
     the mobile chat UI (`PeriChatSheet.tsx`) for an explicit disclosure
     string — the "Ask Peri" branding implies it but Anthropic's wording
     says "must disclose," which reads as wanting it stated, not just
     implied. Worth an explicit line in the chat UI.
   - A public-facing compliance statement on the organization's own
     website — **status unconfirmed**, no local copy of the live privacy
     policy was found in this repo to check against.
   - Monitoring/reporting mechanisms for issues — **status unconfirmed**.
   - Comply with COPPA specifically for under-13 — **have this** (item 5's
     original finding, now also covers GDPR under-16 via item 4's fix).
   - Anthropic "may periodically audit" and can suspend/terminate the
     account for a high violation rate without the above in place.
   
   **So the earlier framing (extend the age floor to 18) was the wrong
   shape of fix** — Anthropic doesn't ask for an age-based block on 13-17
   year-olds, it asks for these specific safeguards regardless of exact
   age under 18. I didn't implement any of the unconfirmed/missing ones
   above (chat-UI disclosure copy, content moderation, requesting the
   child-safety system prompt, monitoring mechanism) since each needs a
   decision or UI copy I can't write blind — tracked in §4 below, not
   fixed.

### P1 — process hardening (prevents regressing out of compliance later)

6. **✅ RESOLVED 2026-10-12 — SDK allowlist check.** Added
   `mobile/sdk-allowlist.json` (allowed npm dependencies + a denylist of
   known ad/analytics/crash Android gradle groups) and
   `mobile/scripts/check-sdk-allowlist.js`, wired into
   `.github/workflows/tests.yml` as a new `mobile-sdk-allowlist` job. It
   fails CI if a new npm dependency isn't on the allowlist, if
   `android/app/build.gradle` references a denylisted group, or if
   `AD_ID` gets requested in the manifest. Review against the
   [Google Play SDK Index](https://play.google.com/sdk-index) and Apple's
   analytics restrictions before adding anything new to the allowlist.
   Note: it doesn't cover iOS CocoaPods, since `ios/` isn't committed to
   git (regenerated via `expo prebuild`) — the npm + Android gradle checks
   catch the overwhelming majority of how a non-compliant SDK would
   actually get added in this codebase.

7. **✅ RESOLVED 2026-10-12 — COPPA mechanism memo.** Written to
   `COPPA_COMPLIANCE_MECHANISM.md`: the specific COPPA/FTC provision
   relied on (school-consent exception), what it requires operationally,
   what's actually built (verified against code) vs. still open. Still
   needs counsel review before scaling past a small pilot, per that doc's
   own header.

8. **✅ RESOLVED 2026-10-12 — international/GDPR DPA annex.** Added
   "Addendum D — International schools (GDPR and other non-US
   jurisdictions)" to `docs/legal/FERPA_DPA_TEMPLATE.md`: transfer
   mechanism clause, supplementary measures, the GDPR-16 consent threshold
   (now that item 4 actually enforces it), 30-day data-subject-rights
   response, 72-hour breach notice, Turkey's 5-day post-mechanism KVKK
   filing, subprocessor flow-down, and an EU-representative placeholder.
   Explicitly flagged inside the addendum: don't check the "transfer
   safeguard in place" box until one actually exists (item 2 in §4 below).

## 3. Data residency / cross-border transfer exposure by locale (added 2026-10-12)

**The structural issue**: prod is a single server on the user's home
network (`pcc@192.168.50.76`, behind a `cloudflared` tunnel to
`peripateticware.com` — no regional failover, no in-region replicas). The
app ships 13 language locales. A locale pack existing doesn't by itself
create legal exposure — what matters is whether real students/schools are
physically in a given country, which this plan can't determine from the
repo. But if any are, their personal data (including a minor's location,
photos, audio, and account PII) is being transferred to and stored
exclusively in whatever country the server physically sits in (presumed
US given the rest of this deployment's context — confirm this), with no
regional hosting and, as far as this review found, no signed cross-border
transfer safeguard (Standard Contractual Clauses, Data Privacy Framework
certification, Binding Corporate Rules) in place for any of them.

This is **not** primarily a "data must stay in-country" problem for most
of these — most regimes permit transfer abroad if a recognized safeguard
is in place. The real gap today is that no such safeguard appears to
exist yet. Severity below reflects how hard each regime makes that
safeguard to get, and which ones additionally restrict children's/location
data specifically (both of which this app collects).

| Locale | Likely jurisdiction(s) | Regime | Severity | Why |
|---|---|---|---|---|
| German | Germany (EU/EEA) | GDPR Ch. V | **High** | No EU adequacy for a non-DPF-certified US server. A single home server is almost certainly not EU-U.S. Data Privacy Framework-certified. Needs SCCs + a Transfer Impact Assessment at minimum; heightened scrutiny because the data includes minors. |
| French | France (EU/EEA) *and/or* Quebec, Canada — ambiguous, see Canadian French row | GDPR Ch. V (if France) | **High** | Same as German. |
| Italian | Italy (EU/EEA) | GDPR Ch. V | **High** | Same as German. |
| Spanish | Spain (EU/EEA) **or** Latin America (varies by country, generally lighter) — ambiguous | GDPR Ch. V if Spain | **High if Spain / Medium if Latin America** | Confirm which Spanish-speaking market is actually targeted — the legal exposure is very different. |
| Portuguese (Brazil) | Brazil | LGPD | **Medium** | LGPD permits transfer abroad with a safeguard (SCCs or equivalent, similar to GDPR's model) — less severe than GDPR because enforcement/thresholds are lighter so far, but the same "no safeguard signed yet" gap applies. |
| Canadian French | Quebec, Canada | Law 25 (Quebec) | **High** | Quebec's Law 25 §17 requires a **Privacy Impact Assessment be completed before any transfer of personal information outside Quebec** — not after. If Quebec users exist today, this should already have been done and wasn't found in this review. |
| Turkish | Turkey | KVKK (amended 2024, Law No. 7499) | **High** | Turkey has designated **no country as adequate**, including the US, as of the most recent sources found. Transfer requires an approved safeguard (Board-published standard contract, approved undertaking, or BCRs) **and notifying the KVKK Board within 5 business days** of executing it. Nothing like that appears to be in place. |
| Hebrew | Israel | Privacy Protection Law + transfer regs | **Medium-High** | Israel requires the destination country to provide an adequate level of protection or a contractual safeguard; the US doesn't have blanket recognition from Israel's privacy authority. Needs a contractual mechanism. |
| Arabic | Ambiguous — could be any of several Gulf/MENA countries (UAE, Saudi Arabia, Egypt, etc.), each with its own law | Varies (e.g., UAE PDPL, Saudi PDPL) | **Needs clarification** | "Arabic" as a locale doesn't identify a jurisdiction. Saudi Arabia's PDPL in particular has stricter data-localization leanings for sensitive categories. Identify the actual target country before assessing. |
| Japanese | Japan | APPI | **Medium** | APPI requires disclosure/consent for transfer to a country not recognized as providing equivalent protection, or a self-assessed adequate safeguard; the US isn't blanket-recognized. Less severe than GDPR/KVKK in practice but still an open item. |
| Korean | South Korea | PIPA **+ Act on the Protection and Use of Location Information** | **Critical** | Two separate problems: (1) PIPA's cross-border transfer rules, similar in shape to GDPR's; (2) South Korea's location-information law has historically **required a government-approved permit to export location information collected from Korean users, and sources found in this review indicate Korea has not approved such a permit for a foreign supplier despite applications over the past decade.** Since this app's core feature is on-device *and* server-synced location data, serving real location features to Korean users from a foreign server may not be something a permit path reliably solves — flag this to counsel before treating Korea as a live market, not just a translated one. |
| Chinese | Ambiguous — mainland China (PIPL) vs. Taiwan/Hong Kong/overseas Chinese-speaking communities, each very different | PIPL if mainland China | **Critical if mainland China** | PIPL classifies **minors' personal information (under 14) as "sensitive personal information,"** which drops the mandatory-security-assessment/standard-contract threshold to just **10,000 individuals** (vs. 1,000,000 for ordinary PI) — a threshold a children's ed-tech app can cross quickly. A single home server almost certainly doesn't meet the compliance bar PIPL sets for this. If mainland China isn't an actual target market, this risk doesn't apply — confirm before treating the Chinese locale as implying mainland China specifically. |

**Caveat on all of the above**: researched via web search against secondary
sources (law firm summaries, compliance trackers), not primary statutory
text or counsel — current as this review could get it, but **do not rely
on this table alone for a legal filing or regulator response; have counsel
verify the current state of each regime that actually has real users**
before treating any single row as a go/no-go decision.

**Recommended next step, in order of effort vs. risk**: (1) find out which
of these locales actually correspond to real enrolled schools/students
today, not just shipped translations — that determines which rows matter
at all; (2) for any EU/EEA country with real users, get SCCs executed
first — it's the most standardized, lowest-effort safeguard and covers
German/French/Italian/Spanish-in-Spain at once; (3) treat South Korea and
mainland China as **provisionally blocked markets** (don't actively market
or onboard schools there) until counsel confirms a workable transfer
mechanism exists, given both have the most severe and least standardized
requirements found; (4) Turkey and Quebec need the same SCC-style paperwork
as the EU, just under their own instruments — lower urgency than Korea/
China but still open.

## 4. Tracked — open items needing a decision, legal review, or a manual step

Nothing here was fixed in this pass. Grouped by who needs to act.

**Needs your go/no-go (product or business decision):**

1. **Flip `ENFORCEMENT_MODE` to `block` in prod.** Confirmed `log` in both
   prod and the committed `.env`. Everything in item 4 above (the new
   under-16 gate) still only produces a correctly-set `requires_parental_consent`
   flag and `is_active=FALSE` at signup time — that part is unconditional,
   not gated by `ENFORCEMENT_MODE`. But the *other* enforcement path,
   `enforce_on_submission()`'s general per-request consent check, is still
   log-only, so anything relying on that path (not the three hardcoded
   gates) isn't really blocking yet. Known prior regression risk on
   flipping this — see §2 item (old) 4's writeup above. Still waiting on
   your explicit go-ahead.

2. **Decide whether to build real enforcement for `transfer_rules`/
   `DataTransferRule`.** New finding, not previously surfaced: the
   jurisdiction catalog already models cross-border-transfer requirements
   as data (`gdpr_eu`'s config sets `requires_model_clauses: True`,
   `requires_adequacy_decision: True`) via the `DataTransferRule` dataclass
   in `privacy_engine.py` (lines ~158-164) — but grepping the whole
   backend found **zero call sites that ever read `transfer_rules`,
   `requires_model_clauses`, or `requires_adequacy_decision`**. It's parsed
   from the seed data and then never enforced. Concretely: nothing stops a
   GDPR-jurisdiction *adult* (teacher/parent, not just a minor) from having
   their free-text sent to Anthropic's US servers today, even though that
   jurisdiction's own seeded config says a transfer safeguard is required
   first and none exists yet (§3's whole finding). A real fix would extend
   `_is_third_party_ai_sharing_permitted` (or add a sibling check) to also
   block when the student's merged jurisdiction config has
   `requires_model_clauses` or `requires_adequacy_decision` set and no
   safeguard is on record — which today would mean blocking **all**
   GDPR/Argentina-jurisdiction users from real-LLM Ask Peri, not just
   minors, until SCCs/DPF are actually in place. That's a bigger blast
   radius than item 4 (hits paying-customer adults, not just a consent
   gap), so I didn't implement it without asking. Say go and I will.

3. **South Korea / mainland China** — confirm whether either is an actual
   target market (vs. just a shipped translation). If yes, this needs
   counsel before onboarding any school there, not an engineering fix —
   see §3.

**Needs a human to click through a console (no API access):**

4. Play Console → **App content → Target audience and content**: set the
   real age range including under-13. Confirm the Apple age-rating
   questionnaire matches.

**Needs content/UI work outside this repo's backend (not blind-written):**

5. Mobile chat UI (`PeriChatSheet.tsx`) — add an explicit "you're talking
   to Peri, an AI assistant" disclosure string if one isn't already
   visually present, per Anthropic's requirement (item 5 above).
6. The live privacy policy at `peripateticware.com/privacy` — no local copy
   in this repo to check or edit. Needs: the international-transfer
   disclosure (§3), and ideally the public compliance statement Anthropic's
   minors-serving guidelines ask for (item 5 above).

**Needs a vendor/legal relationship, not code:**

7. Request Anthropic's optional child-safety system prompt for this
   deployment (item 5) — requires contacting Anthropic, not a config
   change.
8. Confirm/implement a content-moderation layer and a monitoring/reporting
   mechanism for Ask Peri conversations (item 5) — unconfirmed status,
   didn't find one in this review; scope unclear without knowing if one
   already exists elsewhere.
9. Appoint an EU Art. 27 representative (Addendum D §D.7's placeholder).
10. Evaluate whether a DPO is formally required (Art. 37) and complete a
    ROPA (Art. 30) — `gdpr_eu`'s own seeded config already sets
    `requires_data_protection_officer: True` and
    `requires_privacy_impact_assessment: True`, so the jurisdiction catalog
    itself says yes; whether that's been acted on organizationally is
    outside what a repo review can confirm.
11. Counsel review of `COPPA_COMPLIANCE_MECHANISM.md` and Addendum D before
    signing either with a real school.

**Needs engineering follow-up (mechanical, just not done yet):**

12. Add test coverage for the new jurisdiction-aware branch in
    `routes/classrooms.py::accept_invite` (item 4) — this machine's Python
    env is missing the backend's dependencies entirely, so only a syntax
    check ran locally; get a real CI run on it before merging.

## 5. Explicitly out of scope here (tracked elsewhere)

Android signing key / External Purchase Link / IAP questions are
submission-mechanics items already tracked in
`docs/app-store-launch-guide.md` §6 — not SDK or children's-privacy issues,
not duplicated in this plan.
