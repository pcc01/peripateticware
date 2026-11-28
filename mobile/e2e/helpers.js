// e2e/helpers.js
// Shared Detox helpers for the new test files added alongside starter.test.js.
// `element`/`by`/`waitFor`/`device` are Detox globals injected by
// detox/runners/jest/testEnvironment — they only exist once a test file is
// running, so these helpers must be called from inside `it`/`beforeAll`/etc,
// never at module-load time.

// Seeded by backend/startup.py::seed_test_accounts() (student@test.local /
// Test1234! by default — see mobile/.env.test, copied from .env.test.example).
const STUDENT_EMAIL = process.env.TEST_STUDENT_EMAIL;
const STUDENT_PASSWORD = process.env.TEST_STUDENT_PASSWORD;

/**
 * Resolves with whichever of `ids` becomes visible first, within `timeout`
 * overall. Polls each id in turn with a short per-attempt timeout rather
 * than firing one `waitFor` per id concurrently — Detox only tolerates one
 * in-flight expectation/action at a time and throws "Detox has detected
 * multiple interactions taking place simultaneously" if two `waitFor(...)
 * .toBeVisible()` calls are ever pending at once (confirmed in CI: it broke
 * every remaining test in the run, not just this one, once that error hit).
 * Rejects only if none of `ids` show up before the overall deadline.
 */
async function waitForFirstVisible(ids, timeout) {
  const deadline = Date.now() + timeout;
  const pollTimeout = 2000; // granularity for switching between candidates, not a real per-id budget
  do {
    for (const id of ids) {
      try {
        // toExist(), not toBeVisible() — see the root-cause comment below.
        await waitFor(element(by.id(id))).toExist().withTimeout(pollTimeout);
        return id;
      } catch {
        // Not this one yet — try the next candidate.
      }
    }
  } while (Date.now() < deadline);
  throw new Error(`None of [${ids.join(', ')}] became visible within ${timeout}ms`);
}

// ROOT CAUSE, confirmed on real hardware (iPhone 17 Simulator / iOS 26.5 on
// an M-series Mac, not just CI logs): every iOS Detox test was hanging for
// minutes at whichever .toBeVisible() wait ran first, independent of
// timeout value and of device.disableSynchronization() (tried first, had
// no effect). `sample <pid>` while a test was stuck showed the app process
// pinned at 90-150% CPU, and the actual stack was:
//   ToBeVisibleExpectation._evaluate() -> Element.isVisible(with:) ->
//   Element.view.getter -> Element.views.getter ->
//   +[NSObject(DetoxUtils) dtx_genericElementDebugAttributes] ->
//   -[UIWindowScene(DetoxUtils) dtx_recursiveDescription] ->
//   _DTXAppendRecursiveXMLDescription (dozens of recursive frames deep)
// i.e. Detox's own .toBeVisible() matcher builds a full recursive XML
// description of the ENTIRE window's view hierarchy on every single poll
// attempt — not just on failure for error reporting, as the name
// "DebugAttributes" would suggest — and that walk is disproportionately
// expensive against this app's view trees (RNSVGCircle-heavy decorative
// illustrations on the onboarding screens were a visible contributor, but
// 41 SVG nodes alone shouldn't cost this much — most of the cost is
// Detox's own per-node ObjC runtime introspection, confirmed in the same
// sample: protocol_conformsToProtocol_nolock / cache_getImp /
// flushCaches high in the "sort by top of stack" summary). Retried every
// ~100-300ms (ws-client:APP_STATUS's own polling interval), this pins the
// main dispatch queue indefinitely and is what Detox reports as the app
// being perpetually "busy ... work items pending on the dispatch queue" —
// a real, self-inflicted performance pathology in Detox's iOS matcher,
// not a true deadlock, app bug, or false-positive sync check.
// toExist() does NOT go through ToBeVisibleExpectation at all, so it
// skips this path entirely: switching every wait in this file from
// .toBeVisible() to .toExist() took e2e/settings.test.js from failing
// every test at multi-minute timeouts to failing (for an unrelated,
// much more mundane reason — see loginAsStudent()'s own comment) in
// ~50 seconds flat, confirmed by direct, repeated local runs. Not
// upstream-reported as of writing (closest match, a different symptom of
// the same new-architecture/iOS-Fabric view-tree cost class: wix/Detox
// #4506, "freezes at startup... only with the new architecture enabled").
// device.disableSynchronization() below is kept anyway (harmless, and
// still the documented escape hatch for the DIFFERENT "sync never reaches
// idle" class of problem) but is not what fixes this.
// Reentrancy guard: completeOnboardingIfPresent() wraps itself with this (so
// auth.test.js/starter.test.js, which call it directly rather than through
// loginAsStudent(), still get the fix), and loginAsStudent() ALSO wraps its
// own, larger span that calls completeOnboardingIfPresent() internally. Only
// the outermost call actually toggles synchronization — a naive nested
// disable/enable would have the inner call's `finally` re-enable sync (and
// start waiting for idle) before the outer span's remaining steps run.
let syncDisableDepth = 0;

async function withSyncDisabledOnIOS(fn) {
  const isIOS = device.getPlatform() === 'ios';
  if (!isIOS) return fn();
  if (syncDisableDepth === 0) await device.disableSynchronization();
  syncDisableDepth++;
  try {
    return await fn();
  } finally {
    syncDisableDepth--;
    if (syncDisableDepth === 0) {
      // device.enableSynchronization()'s own docs warn this resolves only
      // once the app goes idle, and could hang "forever" if called
      // somewhere that never settles. Best-effort here: if the app
      // genuinely never idles on this architecture, this fails the current
      // test via jest's own testTimeout rather than silently leaving sync
      // off for every test after it, which would be a worse,
      // harder-to-diagnose failure mode.
      await device.enableSynchronization();
    }
  }
}

/**
 * On a fresh install (`launchApp({ delete: true })`), AuthGuard
 * (app/_layout.tsx) now lands an unauthenticated device on the onboarding
 * tour instead of straight to /login — see mobile/FEATURE_PLAN.md section
 * 3.4. Detox can't pre-seed the app's AsyncStorage `@ppw_has_onboarded`
 * flag before launch, so tests that need the login screen tap through the
 * tour once instead. This is a no-op (returns immediately) if the device
 * has already onboarded — e.g. `newInstance: false` relaunches, or a
 * second call within the same test.
 */
async function completeOnboardingIfPresent() {
  // See withSyncDisabledOnIOS's own comment above: this whole function is
  // where the iOS New-Architecture "busy forever" hang was actually
  // observed in CI. No-op on Android. Reentrant-safe against
  // loginAsStudent() also wrapping its own, larger span that calls this.
  await withSyncDisabledOnIOS(() => completeOnboardingIfPresentImpl());
}

async function completeOnboardingIfPresentImpl() {
  // 180s, not a quick probe: cold app launch on GitHub-hosted CI runners
  // has been measured up to ~100s to first paint under real CI load
  // (Font.loadAsync's ~5s escape-hatch timeout plus RootLayout/AuthGuard's
  // AsyncStorage checks plus general CI resource headroom, all slower here
  // than on a local dev machine, and apparently load-dependent — 45s
  // wasn't enough, then 75s wasn't either). This used to be tuned tight
  // against jest.config.js's testTimeout; that's backwards — testTimeout
  // (see its own comment) is now sized to leave slack *after* this, not
  // the other way around.
  //
  // This used to be a plain `waitFor(onboarding-splash).withTimeout(45000)`
  // wrapped in try/catch-and-return-on-timeout, on the theory that a
  // timeout meant "already past onboarding". That's a race, not a check:
  // a slow-but-still-coming cold launch also times out, and the catch
  // swallowed that identically to "not on this screen", silently returning
  // and leaving every caller's own login-screen wait to fail instead (that
  // was the actual failure signature in CI — a login-screen timeout, not
  // an onboarding-splash one, because this bailed first).
  // waitForFirstVisible() polls for both possible outcomes instead of
  // guessing off one fixed deadline, whichever is real wins as soon as it
  // appears — but only ever one at a time, per its own comment: Detox
  // rejects a *concurrent* waitFor of both ids outright.
  let first;
  try {
    first = await waitForFirstVisible(['onboarding-splash', 'login-screen'], 180000);
  } catch {
    return; // Neither appeared — let the caller's own login-screen wait surface the real error.
  }
  if (first === 'login-screen') return; // Already onboarded — nothing to do.
  await element(by.id('onboarding-splash-cta')).tap();
  // toExist(), not toBeVisible(), throughout this function — see the
  // root-cause comment above waitForFirstVisible().
  // 10000ms -> 25000ms: once past the toBeVisible() CPU pathology (see
  // above), a real CI run still hit this exact 10s window on two separate
  // steps here (onboarding-first-activity, and this function's own final
  // login-screen wait) — ordinary CI-load tightness on intermediate
  // onboarding transitions, the same class of fix already applied
  // elsewhere in this suite, not a recurrence of the pathology (toExist()
  // is cheap now; these screens just take a moment to actually render
  // under real CI load).
  await waitFor(element(by.id('onboarding-name'))).toExist().withTimeout(25000);
  await element(by.id('onboarding-name-input')).typeText('Detox Tester');
  await element(by.id('onboarding-name-cta')).tap();
  await waitFor(element(by.id('onboarding-location'))).toExist().withTimeout(25000);
  // Skip rather than Allow — avoids a real OS location permission dialog
  // blocking the test run (see maestro/flows/capture/12.1-note-capture.yaml's
  // comment on why that dialog is worth avoiding when it isn't the point of
  // the test).
  await element(by.id('onboarding-location-skip')).tap();
  await waitFor(element(by.id('onboarding-first-activity'))).toExist().withTimeout(25000);
  await element(by.id('onboarding-first-activity-open')).tap();
  await waitFor(element(by.id('login-screen'))).toExist().withTimeout(25000);
}

/**
 * Logs in as the seeded Detox test student from the login screen and waits
 * for the post-login redirect to the Discover tab (see app/_layout.tsx
 * AuthGuard, which replaces the route to /(tabs) once `user` is set).
 */
async function loginAsStudent() {
  if (!STUDENT_EMAIL || !STUDENT_PASSWORD) {
    throw new Error(
      'TEST_STUDENT_EMAIL / TEST_STUDENT_PASSWORD are not set. Copy ' +
      'mobile/.env.test.example to mobile/.env.test and fill in real values ' +
      '(see mobile/.env.test.example and backend/startup.py::seed_test_accounts).'
    );
  }
  // See withSyncDisabledOnIOS's own comment: this whole span, from right
  // after launch through the post-login redirect, is where a real iOS CI
  // run got stuck "busy" forever on this architecture. No-op on Android.
  await withSyncDisabledOnIOS(async () => {
    await completeOnboardingIfPresent();
    // toExist(), not toBeVisible() — see waitForFirstVisible()'s own
    // root-cause comment.
    await waitFor(element(by.id('login-screen'))).toExist().withTimeout(30000);
    await element(by.id('email-input')).typeText(STUDENT_EMAIL);
    await element(by.id('password-input')).typeText(STUDENT_PASSWORD);
    await element(by.text('Sign in')).tap();
    // A local run testing the toExist() fix above once saw this never
    // reach the backend within 30s (confirmed via the backend's own
    // access log) — resolved: a real CI run after this fix landed showed
    // e2e/auth.test.js's 1.5 ("logs in as a student and lands on the
    // Discover tab") passing cleanly, so that was specific to the ad hoc
    // local build/env used to debug the pathology above, not a real app
    // or CI bug. Left unconverted to toBeVisible() regardless — toExist()
    // is correct and sufficient here too, consistent with the rest of
    // this flow.
    await waitFor(element(by.id('discover-screen'))).toExist().withTimeout(30000);
  });
}

module.exports = { loginAsStudent, completeOnboardingIfPresent, STUDENT_EMAIL, STUDENT_PASSWORD };
