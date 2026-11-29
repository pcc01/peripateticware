const { Client } = require('pg');
const { loginAsStudent } = require('./helpers');

// Covers MANUAL_TESTING_GUIDE.md section 4 "Activity Flow" (Brief → Orient →
// Inquiry → Reflect, Ask Peri) AND section 6 "Completing an Activity" (submit
// reflection, return to Discover) — both sections walk the same single
// app/activity/[id].tsx screen, just different phases of it, so they're
// covered together in one continuous flow rather than split across files.
//
// Item 4.7 ("Type a question in PeriChat → crow responds") is exercised only
// up to sending the message: asserting on the actual AI reply text would
// require Ollama running on the host (per MANUAL_TESTING_GUIDE.md), which
// isn't guaranteed in CI. We assert the user's own message renders in the
// thread instead, which doesn't depend on the inference backend being up.
describe('Activity Flow (Brief -> Orient -> Inquiry -> Reflect -> Submit)', () => {
  beforeAll(async () => {
    // permissions: { location: 'always' } — without this, reaching the
    // Inquiry phase below (4.4/4.5) mounts useGeofence.ts for the first
    // time in this file's own app session, which calls
    // Location.requestForegroundPermissionsAsync() and triggers a real,
    // undismissed OS permission dialog that then covers every later tap
    // ("View is not visible: System alert is shown on screen" on 4.6/4.7/4.8's
    // "💬 Ask Peri" and 6.1-6.4's "Done capturing — reflect"). Same pre-grant
    // + dismiss pattern geofence.test.js already uses for the identical
    // useGeofence.ts permission prompt.
    await device.launchApp({
      delete: true,
      newInstance: true,
      permissions: { location: 'always' },
    });
    await loginAsStudent();
    await waitFor(element(by.text('Creek Habitat Study'))).toExist().withTimeout(15000);
    await element(by.text('Creek Habitat Study')).tap();
    await waitFor(element(by.id('activity-screen'))).toExist().withTimeout(10000);
  });

  afterAll(async () => {
    // 6.1-6.4 below really submits "Creek Habitat Study" to the backend —
    // that's a durable is_submitted=true row in student_notebooks for the
    // seeded student@test.local account, not local app state.
    // device.launchApp({ delete: true }) only wipes local app storage, so
    // without this cleanup, every run after the first one would find the
    // activity already submitted and fail tapping "Submit field work"
    // (confirmed via a real repro — see that test's own comment). No
    // unsubmit/delete endpoint exists on the backend, and adding one
    // purely for test cleanup would be new production API surface on a
    // children's-data app; deleting the row directly over Postgres from
    // this test-only Node process (never bundled into the app — Metro
    // only bundles what app/ and src/ import, and this runs only under
    // `detox test`) avoids that entirely.
    //
    // Deliberately hardcoded, not read from DATABASE_URL or any other env
    // var: the only thing this should ever be able to reach is the
    // ephemeral local/CI test Postgres this same job already stood up
    // itself (see .github/workflows/mobile-e2e.yml's "Start Postgres +
    // Redis" step and backend/startup.py's seed_test_accounts — same
    // test_user/test_password/test_db/localhost:5432 those use). No
    // configurability means no way to point this at the wrong database by
    // mistake.
    const client = new Client({
      host: 'localhost',
      port: 5432,
      user: 'test_user',
      password: 'test_password',
      database: 'test_db',
    });
    try {
      await client.connect();
      await client.query(
        `DELETE FROM student_notebooks WHERE student_id = (SELECT id FROM users WHERE email = $1)`,
        ['student@test.local']
      );
    } catch (e) {
      // Best-effort — a real submission this run isn't invalidated by a
      // failed cleanup, it just leaves next run's own first attempt to
      // deal with (and log) the same not-yet-reset state again.
      console.log(`[cleanup] could not reset student_notebooks: ${e instanceof Error ? e.message : e}`);
    } finally {
      await client.end().catch(() => {});
    }
  });

  it('4.1 — Brief phase shows title, description, and the start CTA', async () => {
    await expect(element(by.text('Creek Habitat Study'))).toExist();
    await expect(element(by.text("I'm ready — let's go"))).toExist();
  });

  it('4.2/4.3 — advances Brief -> Orient', async () => {
    await element(by.text("I'm ready — let's go")).tap();
    await expect(element(by.text('Arrive & Observe'))).toExist();
    await expect(element(by.text("I'm oriented — begin inquiry"))).toExist();
  });

  it('4.4/4.5 — advances Orient -> Inquiry, showing the question + capture row', async () => {
    await element(by.text("I'm oriented — begin inquiry")).tap();
    // Uses waitFor (not plain expect().toExist(), which doesn't retry)
    // — this specific assertion is the one Session 18's full-matrix run
    // found failing on API 24 (Nexus_5X, the oldest/least-accelerated
    // device), passing everywhere else. Plain expect() checks the current
    // state once; if the Inquiry phase's heavier render (capture row,
    // follow-up card, PeriSpeech/CrowAvatar SVG, useSpeech init) hasn't
    // finished painting yet on a slow device, it fails immediately instead
    // of retrying.
    // 20000ms -> 35000ms: maestro/flows/activity/4-6-activity-flow.yaml's
    // own identical assertion hit this exact API-24-only failure first and
    // already bumped its matching wait 20s -> 35s, confirmed holding across
    // its own later runs — this just mirrors that already-proven number
    // onto the Detox copy of the same assertion, which never got the fix.
    await waitFor(element(by.text('Observe & Capture'))).toExist().withTimeout(35000);

    // Optional dismiss for the OS location dialog — see beforeAll's comment
    // above. The permissions pre-grant hasn't been caught failing to
    // suppress this on Detox specifically, but useGeofence.ts's own
    // requestForegroundPermissionsAsync() call just fired for the first
    // time in this test file as Inquiry mounted above; if a dialog ever
    // does slip through here, it would otherwise sit on screen covering
    // every tap in the next two tests. Cheap, harmless no-op on every run
    // where it doesn't appear — same as geofence.test.js's matching step.
    await element(by.text('While using the app')).tap().catch(() => {});
  });

  it('4.6/4.7/4.8 — opens Ask Peri, sends a message, and dismisses the sheet', async () => {
    await element(by.text('💬 Ask Peri')).tap();
    await waitFor(element(by.id('peri-chat-sheet'))).toExist().withTimeout(10000);
    await expect(
      element(by.text("I'm Peri. Ask me anything about the activity or what you're observing."))
    ).toExist();

    await element(by.id('peri-chat-input')).typeText('What insects live near a creek?');
    await element(by.id('peri-chat-send')).tap();
    await waitFor(element(by.text('What insects live near a creek?'))).toExist().withTimeout(10000);

    await element(by.id('peri-chat-close')).tap();
    await expect(element(by.id('peri-chat-sheet'))).not.toExist();
  });

  it('6.1-6.4 — advances Inquiry -> Reflect, submits, and returns to Discover', async () => {
    await element(by.text('Done capturing — reflect')).tap();
    await expect(element(by.text('Make Meaning'))).toExist();

    await element(by.id('reflection-input')).typeText('The creek water was clearer than I expected.');
    // reflection-input is multiline, so there's no return key to blur it —
    // app/activity/[id].tsx's ReflectPhase renders a dedicated
    // InputAccessoryView "Done" button (testID reflection-input-done,
    // iOS-only) for exactly this. Explicitly dismissing first rather than
    // relying on scrollTo('bottom') alone to reveal the Submit button past
    // the keyboard; harmless no-op cost either way, but see this test's
    // "Submit field work" step below for what actually turned out to be
    // the one real failure mode found chasing this (not a keyboard/layout
    // race after all).
    if (device.getPlatform() === 'ios') {
      await element(by.id('reflection-input-done')).tap();
    }
    // Android's window resizes (adjustResize) rather than overlaying, so
    // there's nothing to explicitly dismiss there (no InputAccessoryView
    // exists on that platform either — see ReflectPhase's own comment), but
    // that still leaves the Submit button sitting right at the new,
    // shorter viewport edge, under Espresso's 75%-visible-area bar. Scroll
    // it fully into view, same idiom progress.test.js already uses for its
    // own scroll testID.
    await element(by.id('activity-content-scroll')).scrollTo('bottom');
    // If this ever comes back "No elements found for Submit field work"
    // with the hierarchy dump showing a disabled "Submitted ✓" button
    // instead: that's this describe block's own afterAll cleanup (above)
    // not having run or having failed to reach Postgres — not a real app
    // bug. app/activity/[id].tsx loads an existing student_notebooks row's
    // is_submitted on mount (fetchNotebookEntryForActivity), and
    // device.launchApp({ delete: true }) only wipes local app storage,
    // never the backend's own persistent DB, so a prior run's real
    // submission otherwise sticks around for every run after it. See the
    // afterAll above for the full story (found via a real repro, before
    // that cleanup existed).
    await element(by.text('Submit field work')).tap();

    // 10000ms -> 20000ms: a real CI run (API 35 only, not 33/30/24 in the
    // same matrix) timed out here with the keyboard still up and no
    // "Submitted! 🎉" toast — submit is a real network round trip (see
    // app/activity/[id].tsx's submit handler), and this run's backend was
    // shared across several concurrent emulator jobs. One-off CI-load flake,
    // not a UI bug; same conservative bump pattern as this suite's other
    // post-action waits.
    await waitFor(element(by.text('Submitted! 🎉'))).toExist().withTimeout(20000);
    await element(by.text('Done')).tap();

    await waitFor(element(by.id('discover-screen'))).toExist().withTimeout(10000);
  });
});
