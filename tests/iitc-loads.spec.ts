import { test, expect } from '@playwright/test';
import { setupIITCRoutes, suppressIITCDialogs } from './helpers/iitc-page';

test.describe('IITC boot', () => {
  test('IITC loads and renders the map', async ({ page }) => {
    // Suppress "not on intel.ingress.com" dialog before any navigation
    await page.addInitScript(suppressIITCDialogs);

    // Intercept external tile/API requests
    await setupIITCRoutes(page);

    // Log browser console messages to help debug failures
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        console.log(`[BROWSER ERROR] ${msg.text()}`);
      }
    });

    page.on('pageerror', (err) => {
      console.log(`[PAGE ERROR] ${err.message}`);
    });

    // Navigate to the mock intel page
    await page.goto('/');

    // Wait for IITC to fully boot — the test plugin sets this attribute
    // in the iitcLoaded hook
    await page.waitForSelector('[data-iitc-fully-loaded="true"]', {
      timeout: 20000,
    });

    // Verify core IITC DOM structure
    await expect(page.locator('#map')).toBeVisible();
    await expect(page.locator('#sidebar')).toBeVisible();
    await expect(page.locator('.leaflet-container')).toBeVisible();

    // Verify player name appears in the UI
    await expect(page.locator('#playerstat')).toContainText('TestAgent');

    // Verify the test plugin loaded
    await expect(
      page.locator('[data-test-plugin-loaded="true"]')
    ).toHaveCount(1);

    // Wait for the "hello world" dialog opened by the test plugin
    const dialog = page.locator('#dialog-test-plugin-hello');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('p')).toHaveText('hello world');

    // Compare the page against the stored baseline screenshot.
    // First run (or after --update-snapshots): creates tests/screenshots/iitc-loaded.png
    // Subsequent runs: fails if the page differs from the baseline.
    await expect(page).toHaveScreenshot('iitc-loaded.png', {
      fullPage: true,
      mask: [page.locator('#chatinput')],
    });

    await page.pause();
  });
});
