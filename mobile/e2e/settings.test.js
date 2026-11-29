const { loginAsStudent, STUDENT_EMAIL } = require('./helpers');

// Covers MANUAL_TESTING_GUIDE.md section 9 "Settings Screen", items
// 9.1/9.2/9.3/9.4. 9.5 is not in that guide — it's a regression test added
// for the i18n reactivity fix in commit 6fa7fe9 (see its own comment
// below).
//
// 9.3 (change language) was previously SKIPPED with a comment claiming
// "there is no language picker in app/(tabs)/settings.tsx" — that's no
// longer true. settings.tsx now has a real LANGUAGE section
// (SUPPORTED_LOCALES chips, see src/i18n/locales.ts) wired to
// handleSelectLocale(), which persists to AsyncStorage under
// LANGUAGE_STORAGE_KEY ('@ppw_language') AND calls
// i18nInstance.changeLanguage() so the switch takes effect immediately.
//
// IMPORTANT CAVEAT confirmed by reading every locale file
// (src/i18n/locales/{en,es,fr,ar,ja,ko,pt-BR}.json): all 7 locale JSON
// files are byte-for-byte identical to en.json — every translation is an
// untranslated English stub (verified by flattening and diffing all keys;
// 0 differences across all 76 keys in every locale). This is true for
// every key in the bundle, not just this screen's. That means there is
// currently NO visible string anywhere in the app that actually changes
// when the locale switches — the task of finding "a settings-screen key
// that differs across locales" turned up nothing to assert on, because
// translation content itself doesn't exist yet (a product/content gap,
// not a wiring bug — the plumbing above is real and correct). Rather than
// fabricate an assertion against text that doesn't actually change, this
// test instead verifies the parts that ARE real and independently
// verifiable: (a) selecting a chip updates the picker's own selected
// state (accessibilityState + the same visible checkmark pattern the
// Theme picker above already uses), and (b) the selection persists to
// AsyncStorage and survives a full app relaunch (same pattern as
// onboarding.test.js 15.2's AsyncStorage-persisted-flag check).
//
// The age-band picker (K-6/7-12/College) that used to also live on this
// screen was removed — see mobile/FEATURE_PLAN.md section 1.
describe('Settings Screen', () => {
  beforeEach(async () => {
    await device.launchApp({ delete: true, newInstance: true });
    await loginAsStudent();
    await element(by.id('tab-settings')).tap();
    await waitFor(element(by.id('settings-screen'))).toExist().withTimeout(10000);
  });

  it('9.1 — shows account email and the theme picker', async () => {
    await expect(element(by.text(STUDENT_EMAIL))).toExist();
    await expect(element(by.text('Field Guide'))).toExist();
    await expect(element(by.text('Terrain'))).toExist();
    await expect(element(by.text('Atmosphere'))).toExist();
  });

  it('9.2 — changing theme selection does not crash and re-renders the picker', async () => {
    // Detox has no built-in way to assert an exact background-color change
    // without snapshot testing, which this suite doesn't have set up yet.
    // This asserts the selection is interactive and the screen survives the
    // re-render (theme.bg/accent propagate through React context to every
    // tab) rather than asserting the specific resulting color.
    await element(by.text('Terrain')).tap();
    await expect(element(by.id('settings-screen'))).toExist();
    await element(by.text('Atmosphere')).tap();
    await expect(element(by.id('settings-screen'))).toExist();
  });

  it('9.3 — selecting a language chip updates the picker\'s selected state', async () => {
    // LanguagePicker.tsx: the locale rows (and their checkmarks) only exist
    // inside the modal sheet, opened via the collapsed "language-picker-
    // trigger" button — not an always-visible inline list. Open it first.
    await element(by.id('language-picker-trigger')).tap();

    // Default locale is DEFAULT_LOCALE ('en' — see src/i18n/locales.ts),
    // so on this freshly-launched-and-deleted device (beforeEach above)
    // the "English" row should already carry the checkmark before any
    // interaction.
    await expect(
      element(by.text('✓').withAncestor(by.label('English language')))
    ).toExist();

    await element(by.label('Español language')).tap();

    // Selecting a row calls handleSelect(), which closes the modal before
    // onSelect() -- reopen it to check the selection actually stuck, rather
    // than asserting against a sheet that's no longer rendered.
    //
    // toBeVisible()+whileElement(), not a bare tap — a real run found
    // language-picker-trigger only partially on-screen by the time this
    // second tap runs ("View is not hittable... clipped by one or more of
    // its superviews' bounds", visible height 23.67 of the view's full
    // 48.33), landing Detox's default center-point tap in the clipped
    // region. Re-selecting the locale re-renders VoicePicker/
    // OfflineTranscriptionSettings below the Language section for the new
    // language (see settings.tsx's own comments on both), which can change
    // the ScrollView's total content height enough to shift this row
    // slightly even though nothing above it in the tree changed height —
    // scrolling it back into view defensively, same fix class as 9.4's
    // Sign Out tap below, is more robust than assuming the scroll offset
    // held steady across that re-render.
    await waitFor(element(by.id('language-picker-trigger')))
      .toBeVisible()
      .whileElement(by.id('settings-scroll'))
      .scroll(100, 'down');
    await element(by.id('language-picker-trigger')).tap();

    // Selection moved: checkmark now renders under Español's row, not
    // English's. Scoped with withAncestor() (rather than a bare
    // by.text('✓'), which would also match the Theme picker's own
    // checkmark above and be ambiguous) so this only looks inside the
    // Español chip's own TouchableOpacity subtree.
    await expect(
      element(by.text('✓').withAncestor(by.label('Español language')))
    ).toExist();
    await expect(
      element(by.text('✓').withAncestor(by.label('English language')))
    ).not.toExist();

    // Screen survives the re-render — same "doesn't crash" bar as 9.2's
    // theme-switch assertion above.
    await element(by.id('language-picker-close')).tap();
    await expect(element(by.id('settings-screen'))).toExist();
  });

  it('9.3b — language selection persists across app relaunch', async () => {
    await element(by.id('language-picker-trigger')).tap();
    await element(by.label('Español language')).tap();

    // Relaunch without deleting state. AuthContext persists the session
    // token via AsyncStorage too (src/stores/AuthContext.tsx), so this
    // lands back on the tabs directly rather than the login screen —
    // unlike onboarding.test.js's 15.2 case, which never logs in.
    await device.launchApp({ newInstance: true, delete: false });
    await waitFor(element(by.id('discover-screen'))).toExist().withTimeout(15000);
    await element(by.id('tab-settings')).tap();
    await waitFor(element(by.id('settings-screen'))).toExist().withTimeout(10000);

    // '@ppw_language' survived the relaunch and settings.tsx's useEffect
    // read it back out of AsyncStorage on mount (see handleSelectLocale's
    // sibling effect in settings.tsx) — Español should still be checked
    // without the user reselecting it. Reopen the modal to see the row.
    //
    // Scroll-into-view first — see 9.3's matching comment above for why a
    // bare tap on this trigger isn't reliable.
    await waitFor(element(by.id('language-picker-trigger')))
      .toBeVisible()
      .whileElement(by.id('settings-scroll'))
      .scroll(100, 'down');
    await element(by.id('language-picker-trigger')).tap();
    await expect(
      element(by.text('✓').withAncestor(by.label('Español language')))
    ).toExist();
    // Close the picker before this test ends — left open, it covered the
    // Settings screen's own "Sign out" button for the next test (9.4),
    // which failed to tap it ("view.getGlobalVisibleRect() covers at least
    // 75 percent" — a real CI run showed capture of a stray "Sign out"
    // match at x=422,y=39, nowhere near its usual position, consistent
    // with the picker modal still covering the real button). Same cleanup
    // 9.3 already does for the same reason.
    await element(by.id('language-picker-close')).tap();
  });

  it('9.4 — Sign Out clears the session and returns to the login screen', async () => {
    // settings.tsx wraps everything in one ScrollView (see testID
    // settings-screen), and this session's new LANGUAGE section (9.3/9.3b
    // above) pushed Sign Out further down it — a real CI run found
    // by.text('Sign out').tap() hitting a degenerate off-viewport rect
    // (x=422, y=39 — nowhere near the actual button) instead of either
    // failing cleanly or finding the real one, on API 30/33/35 alike.
    // Scroll it into view first rather than assume the initial viewport
    // still reaches it. A single fixed swipe(0.9) wasn't far enough on a
    // real run (VoicePicker/OfflineTranscriptionSettings/AsrDiagnosticsPanel
    // between Language and Sign Out push it further than one swipe
    // travels) — "Sign out" came back with a degenerate zero-size visible
    // rect, i.e. still fully off-screen. whileElement+scroll repeats in
    // small increments until the button actually reports visible instead of
    // gambling on one swipe's distance being enough.
    await waitFor(element(by.text('Sign out')))
      .toBeVisible()
      .whileElement(by.id('settings-scroll'))
      .scroll(200, 'down');
    await element(by.text('Sign out')).tap();
    // Alert.alert('Sign out', 'Are you sure?', [Cancel, Sign out]) — a native
    // OS confirm dialog, not a custom in-app component. First use of a
    // native-Alert button interaction in this test suite; the `atIndex(1)`
    // assumes the destructive "Sign out" action is the 2nd Alert button in
    // render/tree order on both platforms. Flagging this for Paul to verify
    // on-device (Android AlertDialog vs iOS UIAlertController can differ).
    await waitFor(element(by.text('Sign out')).atIndex(1)).toExist().withTimeout(15000);
    await element(by.text('Sign out')).atIndex(1).tap();

    await waitFor(element(by.id('login-screen'))).toExist().withTimeout(10000);
  });

  it('9.5 — switching language actually re-renders the THEME labels (not frozen from first load)', async () => {
    // Regression test for the bug fixed in 6fa7fe9 ("feat: wire real i18n
    // into mobile (react-i18next), fix 2 reactivity bugs"): THEMES used to
    // be a module-level `const` built by calling t() once, at import time
    // — that froze the theme labels/descriptions at whichever language was
    // active the first time settings.tsx loaded, and they never updated on
    // a runtime language switch even though the language picker's own
    // checkmark (tested in 9.3 above) updated correctly. Fixed via a
    // useMemo keyed on i18n.language — see app/(tabs)/settings.tsx.
    //
    // CAVEAT (see the file-level comment above, and 9.3): every locale
    // JSON file currently ships byte-identical English-fallback copy, so
    // there is no translated *text* to diff between languages yet —
    // asserting on the visible "Field Guide" label's literal content would
    // pass whether or not THEMES actually recomputed. Instead this asserts
    // against `renderLang`, a marker built inside THEMES's own memoized
    // array (same recompute path as label/desc, see settings.tsx) and
    // surfaced via testID `theme-option-<name>-<lang>`. It changes iff
    // THEMES actually recomputes in response to i18n.language — exactly
    // what the bug broke — so it would still fail under the old
    // module-level-const version even though the label text looks
    // identical. Upgrade this to also assert opt.label's literal text
    // once real per-locale translations land.
    await expect(element(by.id('theme-option-fieldGuide-en'))).toExist();

    await element(by.id('language-picker-trigger')).tap();
    await element(by.label('Español language')).tap();

    // THEMES recomputed for the new language: same row (same key/name),
    // new renderLang suffix. Under the pre-fix bug this testID would still
    // read "-en" here, frozen from first load, and both assertions below
    // would fail.
    await expect(element(by.id('theme-option-fieldGuide-es'))).toExist();
    await expect(element(by.id('theme-option-fieldGuide-en'))).not.toExist();

    // Screen survives the re-render — same "doesn't crash" bar as 9.2/9.3.
    await expect(element(by.id('settings-screen'))).toExist();
  });
});
