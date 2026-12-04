# Notes from porting jurisdiction data into content-provenance (2026-08-04)

While building a site-audit toolkit in a different project
(`content-provenance`), I ported the *data* from
`backend/config/jurisdictions/*.json` (9 files: GDPR, CCPA, LGPD, PIPEDA,
PDPA-Singapore, Mexico, Argentina, POPIA, Australia) to drive a
region→regulation mapping there. Three things came up during the port.
Short version: **two of them turned out not to be peripateticware bugs at
all** — I want to correct the record rather than send you chasing
something that isn't broken. One was a real bug, but it was in my own new
code, not in this codebase.

## 1. `framework` field shared across jurisdictions — not a bug

`aepd_ar.json` (Argentina) and `pdpa_singapore.json` both have
`"framework": "pdpa"`. My first read was "collision, needs fixing" — but
`docs/ADDING_A_JURISDICTION.md` is explicit that `jurisdiction_id` is the
one canonical, must-be-unique key, and `framework` is a looser category
("unknown frameworks are normalised to `custom` rather than rejected").
I then checked where `framework` is actually *used* in this codebase:

- `privacy_catalog_service.list_catalog(framework=...)` — an intentional
  "browse by law family" filter (line 132), operating on the DB catalog,
  not the static files.
- `find_catalog_matches()` (the function `resolve_jurisdictions()` — the
  actual compliance-resolution path — calls) keys off `country_code` /
  `subdivision_code` / `region_text`, never `framework`.

So a shared `framework` value across two countries doesn't cross-
contaminate anything in the real resolution path. Both files have
correct, distinct `jurisdiction_id`s (`aepd_ar`, `pdpa_singapore`), which
is the field that actually matters. **No action needed here** — I was
wrong to flag it as a collision worth fixing.

## 2. Education-domain framing in `requirements`/`warnings` — not a bug

GDPR's top `requirements` bullet in `gdpr_eu.json` is "Obtain explicit
parental consent before any data collection." That reads oddly if you
reuse the array outside an education context (which is exactly what I was
doing) — but for peripateticware's actual domain (a platform serving
schools/students), that framing is correct and intentional, matching the
whole `student_age_categories`/`consent_requirements` structure documented
in `ADDING_A_JURISDICTION.md`. This was a **context mismatch on my end**,
not a defect here. I wrote separate general-business summary text in the
other project instead of reusing these arrays verbatim.

## 3. The one real bug — but it was mine, not yours

I wrote a `requires_cookie_consent()` function in the *new* project that
initially checked for ANY `compliance_checks` key overlap, which
incorrectly matched CCPA's `opt_out_mechanism` key (that check doesn't
exist anywhere in this codebase — I invented it while building the port).
Fixed there by scoping it to GDPR/LGPD jurisdiction_ids explicitly. Flagging
here only so this note is a complete record, not because it needs any
change in peripateticware.

## Net result

I didn't find anything to fix here. If you want a second pass, the one
place worth a deliberate look (not something I found broken, just an area
I didn't have time to fully trace) is whether any *other* consumer of the
static jurisdiction files ever assumes `framework` is unique the way I
initially, incorrectly assumed — I checked `privacy_catalog_service.py`,
`privacy_config_loader.py`, `privacy_discovery_service.py`, and
`privacy_engine.py`'s framework references and didn't find one, but I
didn't read every line of those files.
