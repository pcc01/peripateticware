const path = require('path');
const { execFileSync } = require('child_process');
const { loginAsStudent } = require('./helpers');

// Covers MANUAL_TESTING_GUIDE.md section 10 "Geofence (Location-Based
// Guard)". Uses "Creek Habitat Study", one of the 3 activities seeded by
// backend/startup.py::seed_sample_activities() — location_latitude=37.8716,
// location_longitude=-122.2727, location_radius_meters=500 (hardcoded
// default in the seed INSERT).
//
// ROOT-CAUSED (real device investigation, not guessed): Detox's own
// device.setLocation() on Android is just `adb emu geo fix <lon> <lat>`
// (see node_modules/detox/src/devices/common/drivers/android/exec/ADB.js).
// On this system image (Pixel_6_API_35, "sdk_gphone64_x86_64") that
// console command is simply broken — confirmed via `adb shell dumpsys
// location` that the gps provider's "last location" stays null even when
// `geo fix` is issued directly, completely outside any app or test
// framework, with zero location clients ever registering at all. The
// *proper*, modern Android testing API — `adb shell cmd location
// providers add-test-provider/set-test-provider-location` — works
// correctly on the same emulator and populates not just the gps provider
// but the fused provider FusedLocationProviderClient actually reads from
// (confirmed via the same dumpsys output showing a real, non-null fused
// location immediately after). That shell command needs root
// (`MOCK_LOCATION not allowed` otherwise, even with the app's own
// android:mock_location appop granted — the *shell* identity needs it,
// which plain `appops set` by package name doesn't reach; `adb root`
// does), which is why Android below drives location directly through adb
// rather than through device.setLocation() at all. iOS keeps using
// device.setLocation() — its own setLocation path isn't affected by any
// of this and was already confirmed working earlier in this suite's
// history (see git blame / useGeofence.ts's own comments on the iOS-side
// fix).
//
// Flagging two caveats verified on-device:
//   1. On iOS, `device.setLocation()` works as Detox documents it.
//   2. On Android, the `permissions: { location: 'always' }` launch option
//      must actually grant the runtime permission for
//      src/hooks/useGeofence.ts's `Location.requestForegroundPermissionsAsync()`
//      call to succeed — if it silently stays unset, the watcher never
//      starts and both tests below will time out waiting for
//      `geofence-toast`.
//
// KNOWN LIMITATION — API 30 (Android 11): confirmed on-device that `cmd
// location providers ...` doesn't exist at all on this API level (`cmd
// location` only offers help/set-location-enabled/send-extra-command; the
// `providers` subcommand group was added in a later AOSP version). The
// legacy `adb emu geo fix` path is also confirmed broken here (same
// propagation failure as API 35, independent of this file's own fix). No
// working adb-level location-mocking mechanism was found for this API
// level — expected to keep failing here, same as API 24's already-accepted
// no-Play-Services limitation (see mobile-e2e.yml's API 24 leg comment).
//
// API-LEVEL DIFFERENCE for the fix above — confirmed on-device: on API 35,
// AppOpsManager's MOCK_LOCATION check auto-passes for uid 0 (root) once
// `adb root` succeeds. On API 33 (Android 13), root is NOT special-cased —
// the identical SecurityException fires even as root — the fix there is
// explicitly granting the appop to the "root" identity (not "android" or
// "shell", both tried first and still threw); see
// setupAndroidTestLocationProvider()'s own comment below.

function resolveAdbPath() {
  const sdkRoot = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (!sdkRoot) return 'adb'; // fall back to PATH
  return path.join(sdkRoot, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb');
}
const ADB_PATH = resolveAdbPath();

function adb(...args) {
  return execFileSync(ADB_PATH, args, { encoding: 'utf8' });
}

// One-time per test run: root the adbd connection (needed for the shell
// identity itself to pass LocationManagerService's MOCK_LOCATION appop
// check) and register+enable a "gps" test provider. add-test-provider
// throwing on a second call (provider already exists — e.g. a prior run
// against the same still-booted emulator) is expected and harmless, not
// swallowing a real failure: set-test-provider-enabled right after it
// would itself throw loudly if the provider genuinely never got added.
//
// RACE (found via a real CI failure — passed locally every time, failed
// every time in CI): `adb root` restarts adbd in the background and
// returns before that restart actually completes. Locally, the natural
// gap between separate interactive commands was enough to mask this; in
// CI's tight synchronous script, the very next shell command landed on
// the daemon mid-restart and still hit the pre-root session, producing
// the exact same `MOCK_LOCATION not allowed` SecurityException as having
// never rooted at all. `adb wait-for-device` only confirms the transport
// is back, not that the daemon's permission state has fully settled, so
// this retries with a short backoff instead of trusting a single attempt.
async function setupAndroidTestLocationProvider() {
  const rootOutput = adb('root');
  console.log(`[geofence setup] adb root: ${rootOutput.trim()}`);
  adb('wait-for-device');
  console.log(`[geofence setup] adb shell id: ${adb('shell', 'id').trim()}`);
  // API-level-dependent: on API 35 (confirmed on-device), AppOpsManager's
  // MOCK_LOCATION check auto-passes for uid 0 (root) — this call is
  // provably unnecessary there. On API 33 (confirmed on-device, Android
  // 13's LocationManagerService.addTestProvider), root is NOT special-cased
  // and the same SecurityException fires even as root — confirmed the
  // *only* fix is granting the appop explicitly, and specifically to the
  // "root" identity, not "android" or "shell" (both tried first and still
  // threw the identical exception; "root" was the one that actually
  // worked). Harmless no-op on API levels where it isn't needed.
  try { adb('shell', 'appops', 'set', 'root', 'android:mock_location', 'allow'); } catch (e) { console.log(`[geofence setup] appops set root mock_location (best-effort): ${e.stderr || e.stdout || e.message}`); }
  let lastErr;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      try { adb('shell', 'cmd', 'location', 'providers', 'add-test-provider', 'gps'); } catch (e) { console.log(`[geofence setup] add-test-provider attempt ${attempt} (expected if already exists): ${e.stderr || e.stdout || e.message}`); }
      adb('shell', 'cmd', 'location', 'providers', 'set-test-provider-enabled', 'gps', 'true');
      return;
    } catch (e) {
      lastErr = e;
      console.log(`[geofence setup] set-test-provider-enabled attempt ${attempt} failed: ${e.stderr || e.stdout || e.message}`);
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  throw lastErr;
}

async function setLocationReliable(lat, lon) {
  if (device.getPlatform() === 'ios') {
    await device.setLocation(lat, lon);
    return;
  }
  adb('shell', 'cmd', 'location', 'providers', 'set-test-provider-location', 'gps', '--location', `${lat},${lon}`);
}

describe('Geofence (Location-Based Guard)', () => {
  const INSIDE = { latitude: 37.8716, longitude: -122.2727 };  // Creek Habitat Study center
  const OUTSIDE = { latitude: 37.95, longitude: -122.35 };     // ~10+ km away, outside the 500m radius

  beforeAll(async () => {
    if (device.getPlatform() === 'android') await setupAndroidTestLocationProvider();

    await device.launchApp({
      delete: true,
      newInstance: true,
      permissions: { location: 'always' },
    });
    await setLocationReliable(INSIDE.latitude, INSIDE.longitude);

    await loginAsStudent();
    await waitFor(element(by.text('Creek Habitat Study'))).toExist().withTimeout(15000);
    await element(by.text('Creek Habitat Study')).tap();
    await waitFor(element(by.id('activity-screen'))).toExist().withTimeout(10000);

    // Geofence watcher is only enabled during the Inquiry phase (see
    // useGeofence({ enabled: phase === 'inquiry' && ... }) in
    // app/activity/[id].tsx), so advance Brief -> Orient -> Inquiry first.
    await element(by.text("I'm ready — let's go")).tap();
    await element(by.text("I'm oriented — begin inquiry")).tap();
    // waitFor, not plain expect() — same fix and same reasoning as
    // activity-flow.test.js 4.4/4.5 (this is the identical assertion,
    // also flagged failing on API 24 in Session 18's run).
    await waitFor(element(by.text('Observe & Capture'))).toExist().withTimeout(20000);

    // Optional dismiss for the OS location dialog — mirrors
    // capture.test.js's 12.1/12.2/12.3/12.4 (and the equivalent Maestro
    // flows' own comment): the `permissions: { location: 'always' }`
    // pre-grant above hasn't been caught failing to suppress this on
    // Detox specifically the way it was on Maestro, but this test is the
    // one actually depending on useGeofence's own, separate
    // requestForegroundPermissionsAsync() call resolving promptly — if a
    // dialog ever does slip through here, it would silently hang that
    // promise and explain 10.2/10.3's otherwise-unexplained timeout
    // (everything else in this beforeAll only needs the main screen to
    // render, not that permission call to resolve). Cheap, harmless
    // no-op on every run where it doesn't appear.
    await element(by.text('While using the app')).tap().catch(() => {});
  });

  it('10.1 — no warning while inside the activity radius', async () => {
    await setLocationReliable(INSIDE.latitude, INSIDE.longitude);
    await expect(element(by.id('geofence-toast'))).not.toExist();
  });

  it('10.2/10.3 — shows a non-blocking toast when the student leaves the radius', async () => {
    // CONFIRMED (adb logcat) — Android only: GMS's FusedLocationProviderClient
    // rate-limits mock-location delivery to a given client independent of our
    // own requested 3s interval (useGeofence.ts's ACCURACY_BALANCED default).
    // Without this wait, logcat showed `FusedLocation: location delivery to
    // .../com.peripateticware.app/... blocked - too fast` even ~12s after
    // 10.1's setLocationReliable() call, and the toast never appeared.
    // 30s -> 60s: a real CI run (API 33, uncontended queue, everything else
    // in the suite passing — 33/35) still hit this exact "toast never
    // appeared" timeout at 30s, meaning that API level's GMS throttle
    // window is longer than API 35's (where 30s was independently verified
    // sufficient, multiple consecutive local runs). 60s is a generous
    // margin above either observed value rather than re-tuning per API
    // level. Not needed on iOS — its device.setLocation() path isn't
    // GMS-mediated and isn't subject to this.
    if (device.getPlatform() === 'android') {
      await new Promise((resolve) => setTimeout(resolve, 60000));
    }
    await setLocationReliable(OUTSIDE.latitude, OUTSIDE.longitude);
    // 20000ms -> 45000ms, kept even after the setLocationReliable() fix
    // above (see this file's header comment for the real root cause) —
    // maestro/flows/geofence/10-geofence.yaml's own matching step bumped
    // its wait 20s -> 35s for API 24/iOS 18 independently, and 45s here is
    // a bit more generous than that to cover this suite's own
    // independently-observed CI-load slowness; genuine delivery latency
    // after a location change is still real even once delivery itself is
    // no longer broken. useGeofence.ts also logs (__DEV__) on permission
    // status and every boundary crossing, so a future failure's device
    // log can show directly whether an update arrived at all within the
    // window.
    await waitFor(element(by.id('geofence-toast'))).toExist().withTimeout(45000);

    // 10.3: non-blocking — the student can still proceed with the activity.
    await expect(element(by.text('Done capturing — reflect'))).toExist();
  });
});
