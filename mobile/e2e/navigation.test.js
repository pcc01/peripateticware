const { loginAsStudent } = require('./helpers');

// Covers MANUAL_TESTING_GUIDE.md section 2 "Navigation (Bottom Tab Bar)".
describe('Navigation (Bottom Tab Bar)', () => {
  beforeAll(async () => {
    await device.launchApp({ delete: true, newInstance: true });
    await loginAsStudent();
  });

  it('2.1-2.4 — taps each of the 5 tabs and shows the matching screen', async () => {
    await element(by.id('tab-discover')).tap();
    await expect(element(by.id('discover-screen'))).toExist();

    await element(by.id('tab-journal')).tap();
    await expect(element(by.id('journal-screen'))).toExist();

    await element(by.id('tab-propose')).tap();
    await expect(element(by.id('propose-screen'))).toExist();

    await element(by.id('tab-progress')).tap();
    await expect(element(by.id('progress-screen'))).toExist();

    await element(by.id('tab-settings')).tap();
    await expect(element(by.id('settings-screen'))).toExist();
  });

  it('2.5 — only the 5 registered tabs are visible, no extra "Explore" tab', async () => {
    await expect(element(by.id('tab-discover'))).toExist();
    await expect(element(by.id('tab-journal'))).toExist();
    await expect(element(by.id('tab-propose'))).toExist();
    await expect(element(by.id('tab-progress'))).toExist();
    await expect(element(by.id('tab-settings'))).toExist();

    // app/(tabs)/explore.tsx exists as a file in the (tabs) route group, but
    // (tabs)/_layout.tsx hides it via href: null, so no 6th "Explore" tab
    // should ever render.
    await expect(element(by.id('tab-explore'))).not.toExist();
    await expect(element(by.text('Explore'))).not.toExist();
  });
});
