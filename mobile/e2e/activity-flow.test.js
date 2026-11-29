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
    // reflection-input is multiline, so there's no return key to blur it and
    // dismiss the keyboard (see app/activity/[id].tsx's own comment above
    // ReflectPhase) -- on Android the window resizes (adjustResize) rather
    // than overlaying, but that still leaves the Submit button sitting right
    // at the new, shorter viewport edge, under Espresso's 75%-visible-area
    // bar. Scroll it fully into view first, same idiom progress.test.js
    // already uses for its own scroll testID.
    await element(by.id('activity-content-scroll')).scrollTo('bottom');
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
