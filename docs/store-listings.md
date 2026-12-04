# App Store & Google Play listings — Peripateticware

Draft copy for the mobile app submission. Fill the `<…>` placeholders (URLs,
support email, version) before submitting. Character limits noted per field.

---

## 1. Apple App Store (App Store Connect)

### App Name  *(30 chars max)*
```
Peripateticware
```
*(15 chars. If you want keywords in the name: "Peripateticware: Field Learning" — 31, one over; "Peripateticware Field Study" — 27.)*

### Subtitle  *(30 chars max)*
```
Learning in motion, outdoors
```
*(28 chars. Alternatives: "Place-based field learning" (25) · "Guided outdoor learning" (23))*

### Promotional Text  *(170 chars max — editable any time without review)*
```
Turn any park, trail, or street corner into a classroom. Students follow guided field activities, capture evidence where they stand, and reflect on what a place taught them.
```
*(169 chars)*

### Description  *(4000 chars max)*
```
Peripateticware turns the world outside the classroom into where learning happens. Named for Aristotle, who taught while walking with his students, the app guides learners through hands-on activities rooted in real, physical places.

A teacher or parent assigns an activity. The student walks to the site, works through a short guided sequence, and turns their field work in — all from a phone.

HOW AN ACTIVITY WORKS
• Brief — read what you'll be investigating and why it matters
• Orient — arrive on site, look around, notice what's there
• Inquiry — observe closely and capture evidence: photos, voice memos, video, and written notes, tied to the spot where you found them
• Reflect — answer open-ended prompts about what the place taught you
• Submit — send the finished field work to your teacher

SCAVENGER HUNTS & MULTI-POINT HUNTS
Some activities are location hunts. A single-point hunt sends you to one place to find and document something. A multi-point hunt is an ordered route — the app shows distance and direction to the next stop and marks it reached when you arrive. Arrival is detected on your device; no location trail is stored.

ASK PERI
A built-in assistant answers questions about the activity or what you're seeing in the field — a nudge toward the next observation, not an answer key.

BUILT FOR THE FIELD
• Works offline — activities and captures are saved on the device and sync when you're back online
• Read-aloud for prompts and questions
• Gentle reminder if you wander outside the activity area
• Adjustable themes and text

PRIVACY BY DESIGN
Location is optional and off until a teacher turns it on and a guardian signs off. On-device arrival detection records only that a stop was reached — an index and a time, never a coordinate. Richer location features (a coordinate on a photo, a live pin for a supervised trip) are separate opt-ins, each with its own retention limit. Photos, recordings, and notes belong to the student; teachers see only what's submitted. No ads. No third-party ad tracking. Data is never sold.

WHERE ACTIVITIES COME FROM
Teachers and parents build activities on the Peripateticware website (peripateticware.com). Every activity type except scavenger hunts and multi-point scavenger hunts is created there. In the app, students complete assigned activities and can propose their own for approval.

WHAT YOU NEED
A Peripateticware account. Students sign in with credentials from their teacher or school; families can start a homeschool account with a free trial. This is a companion to a class or homeschool setup, not a standalone catalogue of lessons.

Languages: English, with Spanish, French, German, Italian, Portuguese (Brazil), Japanese, Korean, Chinese, Arabic, Hebrew, Turkish, and Canadian French.

Questions or support: <support@peripateticware.com>
```

### Keywords  *(100 chars max, comma-separated, no spaces after commas)*
```
outdoor learning,field trip,place-based,scavenger hunt,nature study,homeschool,fieldwork,geography,STEM
```
*(99 chars)*

### URLs
| Field | Value |
|---|---|
| Support URL | `https://peripateticware.com/support` *(must resolve)* |
| Marketing URL | `https://peripateticware.com` |
| Privacy Policy URL | `https://peripateticware.com/privacy` *(required; must cover children's data, location, media)* |

### Category
- **Primary:** Education
- **Secondary:** Reference *(or Navigation — Education + one is enough)*

### What's New  *(4000 chars — per-version)*
```
• Multi-point scavenger hunts: follow an ordered route with on-device arrival detection at each stop
• Field capture: photos, voice memos, video, and notes, tied to where you took them
• Ask Peri, a built-in assistant for field questions
• Offline support for activities and captures
• Read-aloud for prompts and questions
• 13 languages
```

### Age Rating
- Made for Ages: **9+** *(recommended — the four-phase inquiry flow and reflective writing suit upper-elementary and up; nothing in the content requires a higher rating).*
- Not submitted to the **Kids Category** — the app collects student work and location, includes an AI assistant, and depends on a school/guardian account, which the Kids Category's rules on data collection and external interaction don't accommodate. COPPA/FERPA compliance is handled through school authorization and guardian consent instead, enforced server-side (not just a console declaration) — see `CHILD_SAFE_SDK_COMPLIANCE_PLAN.md` for what's actually wired up (consent gating, the under-13 AI-sharing floor) vs. still open (confirming prod's privacy-engine enforcement mode).
- Questionnaire: no objectionable content in any category. Unrestricted web access: **No** (Ask Peri is a bounded assistant, not a browser).

### App Privacy ("Nutrition Label") — answers
Data collected and **linked to the user**, used only for **App Functionality** (not tracking, not ads):
- **Precise Location** — only while using the app, only when an activity enables it; on-device arrival events store no coordinate.
- **Photos or Videos**, **Audio Data** — field evidence the student captures.
- **Other User Content** — written notes and reflections.
- **Name**, **Email Address** — the account, provided by the school or family.
- **Coarse Location** — geofence "activity area" checks.
- **Device ID / Other Diagnostic Data** — Expo's EAS Update service (`expo-updates`) checks `u.expo.dev` on every app launch to deliver over-the-air JS bundle updates; this sends device/runtime identifiers to Expo (Expo Technology, Inc.), not to us, and isn't used for tracking or ads.
Data **NOT** collected: contacts, browsing history, search history, purchases (billing is web-side via the payment processor), identifiers for advertising, crash/performance analytics (no crash-reporting SDK is integrated — only the platform's own App Store Connect / Play Console crash reports, which aren't app-collected data and don't need a nutrition-label entry).
**Tracking:** None. The app does not track users across apps or websites.

---

## 2. Google Play (Play Console)

### App title  *(30 chars max)*
```
Peripateticware
```

### Short description  *(80 chars max)*
```
Guided outdoor learning — walk to a place, observe, capture field work, reflect.
```
*(78 chars)*

### Full description  *(4000 chars max)*
```
Peripateticware turns the world outside the classroom into where learning happens. Named for Aristotle, who taught while walking with his students, it guides learners through hands-on activities rooted in real, physical places.

A teacher or parent assigns an activity. The student walks to the site, works through a short guided sequence, and turns their field work in — from a phone.

HOW AN ACTIVITY WORKS
• Brief — read what you'll investigate and why it matters
• Orient — arrive on site and notice what's there
• Inquiry — observe closely and capture evidence: photos, voice memos, video, written notes, tied to the spot where you found them
• Reflect — answer open-ended prompts about what the place taught you
• Submit — send the finished work to your teacher

SCAVENGER HUNTS & MULTI-POINT HUNTS
A single-point hunt sends you to one place to find and document something. A multi-point hunt is an ordered route — the app shows distance and direction to the next stop and marks it reached on arrival. Arrival is detected on the device; no location trail is stored.

ASK PERI
A built-in assistant answers questions about the activity or what you're observing — a nudge toward the next observation, not an answer key.

BUILT FOR THE FIELD
• Works offline — activities and captures save on the device and sync later
• Read-aloud for prompts and questions
• A gentle reminder if you leave the activity area
• Adjustable themes and text size

PRIVACY BY DESIGN
Location is optional and stays off until a teacher enables it and a guardian signs off. On-device arrival detection records only that a stop was reached — an index and a time, never a coordinate. Adding a coordinate to a photo, or sharing a live position on a supervised trip, are separate opt-ins with their own retention limits. Photos, recordings, and notes belong to the student; teachers see only what's submitted. No ads, no third-party ad tracking, and data is never sold.

WHERE ACTIVITIES COME FROM
Teachers and parents build activities on the Peripateticware website (peripateticware.com). Every activity type except scavenger hunts and multi-point scavenger hunts is created there. In the app, students complete assigned activities and can propose their own for approval.

WHAT YOU NEED
A Peripateticware account. Students sign in with credentials from their teacher or school; families can start a homeschool account with a free trial. This is a companion to a class or homeschool setup, not a standalone lesson catalogue.

Available in 13 languages: English, Spanish, French, German, Italian, Portuguese (Brazil), Japanese, Korean, Chinese, Arabic, Hebrew, Turkish, and Canadian French.

Support: <support@peripateticware.com>
```

### Category & tags
- **Application type:** App
- **Category:** Education
- **Tags:** outdoor learning, field study, place-based learning, homeschool, scavenger hunt

### Store settings
| Field | Value |
|---|---|
| Email | `<support@peripateticware.com>` *(shown publicly)* |
| Website | `https://peripateticware.com` |
| Privacy Policy | `https://peripateticware.com/privacy` *(required)* |

### Content rating (IARC questionnaire) — answers
- Violence, sexuality, language, controlled substances, gambling: **none**.
- **Users interact / share content:** Yes — students submit work to their teacher; an in-app AI assistant.
- **Shares user's location:** Yes — with the student's teacher, only when an activity enables it.
- **Digital purchases:** No in-app purchases (subscriptions are handled on the website).
- Expected result: **Everyone** / **PEGI 3**, with "Users Interact", "Shares Location", "Users can create/share content" interaction descriptors.

### Data safety form — answers
**Data collected** (encrypted in transit; not sold; used for app functionality):
| Type | Collected | Shared | Purpose | Optional? |
|---|---|---|---|---|
| Approximate location | Yes | No | App functionality (geofence) | Optional (per activity) |
| Precise location | Yes | With teacher | App functionality (activities) | Optional (per activity) |
| Photos / videos | Yes | With teacher | App functionality (field evidence) | Required for capture steps |
| Voice or sound recordings | Yes | With teacher | App functionality | Required for audio capture |
| Name | Yes | No | Account management | Required |
| Email address | Yes | No | Account management | Required |
| User-generated content (notes, reflections) | Yes | With teacher | App functionality | Required to submit |
| Device or other IDs | Yes | With Expo (EAS Update) | App functionality (OTA update delivery) | Not optional — required for the app to receive bug-fix updates without a store resubmission |
**Not collected:** financial info, contacts, calendar, browsing history, search history, installed apps, advertising ID, crash/performance analytics (no third-party crash-reporting SDK is integrated).
- **Data encrypted in transit:** Yes.
- **Users can request deletion:** Yes — via the app account settings / by contacting support.
- **Committed to Play Families Policy: Yes.** The app has real under-13 students (Student role, `age_group='under_13'` is a live account state, not hypothetical) — this is not conditional. Declare the actual age range, including under-13, under **App content → Target audience and content** in Play Console. The Families Policy's SDK restrictions are already satisfied (see `CHILD_SAFE_SDK_COMPLIANCE_PLAN.md` §1), but the console declaration itself must be made — Google can also reclassify an app as child-directed from content/behavior signals regardless of the declared answer, so this isn't optional paperwork.

---

## 3. Assets still to produce (not text)

| Asset | Apple | Google Play |
|---|---|---|
| App icon | 1024×1024 PNG, no alpha | 512×512 PNG |
| Phone screenshots | 6.7" (1290×2796) ×3–10 **and** 6.5" (1242×2688) ×3–10 | 1080×1920+ ×2–8 |
| Tablet screenshots (if "supportsTablet") | 12.9" iPad (2048×2732) ×3–10 | 7" and 10" |
| Feature graphic | — | 1024×500 PNG |
| Promo video (optional) | App Preview (.mov/.mp4) | YouTube URL |

**Screenshot set to shoot** (same six on both platforms, captions baked in):
1. Discover list — "Activities your teacher assigned"
2. Brief phase — "Know what you're investigating before you go"
3. Inquiry + capture row — "Capture evidence where you find it"
4. Multi-point hunt with the map + NEXT STOP panel — "Follow the route; the app knows when you arrive"
5. Reflect phase — "Make meaning from the place"
6. Settings / languages / themes — "13 languages, read-aloud, adjustable text"

---

## 4. Review-notes field (both stores) — paste into the reviewer notes

```
Peripateticware is a companion app for a location-based learning platform used by
schools and homeschool families. A reviewer account is provided below.

Test account (student): <reviewer.student@…> / <password>
It has sample activities assigned, including a single-point scavenger hunt and a
multi-point scavenger hunt. Backend: https://peripateticware.com

Location: used only inside an activity that a teacher has enabled, to detect
arrival at activity waypoints and to warn if the student leaves the activity
area. On-device arrival detection stores an index + timestamp, not coordinates.
There is no background location use.

Activity creation is done on the website, not in the app. The app is for
completing assigned activities and submitting field work.
```
