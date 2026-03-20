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

    // Zoom into the area containing all fake portals so they appear in the screenshot
    await page.evaluate(() => {
      const m = (window as any).map;
      m.setView([51.5068, -0.1278], 15);
      m.invalidateSize();
    });

    // Wait for entities to be rendered
    await page.waitForFunction(
      () => Object.keys((window as any).portals ?? {}).length >= 8,
      { timeout: 15000 }
    );

    // Wait for Leaflet to finish loading all in-viewport tiles.
    // Poll in a loop: each invalidateSize call may add new tiles that also need loading.
    await page.waitForFunction(() => {
      const m = (window as any).map;
      if (!m) return false;
      m.invalidateSize(false);
      const tiles = Array.from(document.querySelectorAll<HTMLImageElement>('img.leaflet-tile'));
      return tiles.length > 0 && tiles.every((t) => t.complete && t.naturalWidth > 0);
    }, { timeout: 15000 });

    // Compare the page against the stored baseline screenshot.
    // First run (or after --update-snapshots): creates tests/screenshots/iitc-loaded.png
    // Subsequent runs: fails if the page differs from the baseline.
    await expect(page).toHaveScreenshot('iitc-loaded.png', {
      mask: [page.locator('#chatinput time')],
      // OSM tiles are fetched live and may vary between runs
      maxDiffPixelRatio: 0.02,
    });

    await page.pause();
  });
});
