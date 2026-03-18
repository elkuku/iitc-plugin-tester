# IITC Plugin Tester

A test harness for [IITC (Ingress Intel Total Conversion)](https://github.com/IITC-CE/ingress-intel-total-conversion) plugins. It boots IITC in a real headless Chromium browser and lets you assert plugin behaviour and take screenshots — without needing a Niantic account or internet access.

![screenshot](screenshots/iitc-loaded.png)

## How it works

IITC normally runs as a userscript injected into `intel.ingress.com`. It requires:

- A logged-in Niantic session (`window.PLAYER`)
- Specific minified globals for tile parameters (`extractFromStock()`)
- Map tile images from CartoDB / Google Maps
- Ingress API endpoints (`POST /r/*`)

This project provides all of that as local mocks:

| Component | What it does |
|---|---|
| `server/index.ts` | Express server on `localhost:3000` |
| `server/routes/intel-page.ts` | Serves a fake `intel.ingress.com` HTML page with mock globals and inline plugin code |
| `server/routes/api.ts` | Handles `POST /r/*` Ingress API calls with fixture data |
| `server/fixtures/` | JSON responses for game score, entities, player data |
| `iitc/total-conversion-build.js` | The IITC built script (downloaded from the official release) |
| `plugins/` | Plugin files to test — auto-embedded into the page at boot |
| `tests/helpers/iitc-page.ts` | Playwright route interceptions for tiles and fonts |
| `tests/iitc-loads.spec.ts` | The test suite |

### Non-obvious detail: plugin injection

IITC replaces `document.body` during boot. Any `<script src>` tags placed after the IITC script in the HTML end up inserted into the now-detached old body node, which browsers refuse to execute. To work around this, the server reads every `.js` file from `plugins/` and embeds the code **inline** in a `<script>` block that runs *before* the IITC script. Each plugin pushes its `setup()` function onto `window.bootPlugins`, and IITC's `boot()` calls them once it is fully initialised.

## Setup

**Prerequisites:** Node.js 18+

```bash
npm install
npx playwright install chromium
```

The IITC built script is included at `iitc/total-conversion-build.js` (v0.42.2). To upgrade it, download a newer release ZIP from [IITC releases](https://github.com/IITC-CE/ingress-intel-total-conversion/releases) and replace the file:

```bash
unzip -p release-X.Y.Z.zip total-conversion-build.user.js > iitc/total-conversion-build.js
```

## Running the tests

```bash
npm test                # headless
npm run test:headed     # with a visible browser window
```

The Playwright `webServer` config automatically starts and stops the Express server for each test run.

Screenshots are saved to `screenshots/`.

## Testing your own plugin

### 1. Drop the plugin file into `plugins/`

```
plugins/
  my-plugin.js
```

Every `.js` file in that directory is automatically embedded into the page at boot. You can have multiple plugins loaded at once.

> The plugin file must follow the standard IITC plugin pattern: an IIFE that pushes a `setup` function onto `window.bootPlugins`. The self-injection wrapper (`document.createElement('script')`) used in userscript environments is **not needed** here — the file already runs in page context.

Minimal plugin skeleton:

```javascript
(function () {
  if (typeof window.plugin !== 'function') window.plugin = function () {};
  window.plugin.myPlugin = {};

  function setup() {
    // your plugin code here — all IITC globals are available
    // (window.map, window.addHook, window.dialog, etc.)
  }

  setup.info = { pluginId: 'my-plugin' };
  if (!window.bootPlugins) window.bootPlugins = [];
  window.bootPlugins.push(setup);
  if (window.iitcLoaded && typeof setup === 'function') setup();
})();
```

### 2. Write a test

Add a spec file under `tests/`:

```typescript
import { test, expect } from '@playwright/test';
import { setupIITCRoutes, suppressIITCDialogs } from './helpers/iitc-page';

test('my plugin does something', async ({ page }) => {
  await page.addInitScript(suppressIITCDialogs);
  await setupIITCRoutes(page);

  await page.goto('http://localhost:3000/');

  // Wait for IITC to fully boot
  await page.waitForSelector('[data-iitc-fully-loaded="true"]', { timeout: 20000 });

  // Assert something your plugin does
  await expect(page.locator('#my-plugin-button')).toBeVisible();

  // Take a screenshot
  await page.screenshot({ path: 'screenshots/my-plugin.png' });
});
```

The attribute `data-iitc-fully-loaded="true"` is set on `document.body` by `test-plugin.js` inside the `iitcLoaded` hook. It is the reliable signal that IITC and all plugins have finished booting.

### 3. Customise mock data

| File | What to change |
|---|---|
| `server/fixtures/player.json` | Player nickname, team (`RESISTANCE` / `ENLIGHTENED`), level, AP |
| `server/fixtures/entities.json` | Add portal/link/field data to populate the map |
| `server/fixtures/gameScore.json` | Enlightened / Resistance MindUnit scores |
| `server/routes/api.ts` | Add handlers for any other `POST /r/*` endpoints your plugin calls |

### 4. Mock additional network requests

`tests/helpers/iitc-page.ts` contains the Playwright route interceptions. Add more `page.route()` calls there if your plugin fetches external URLs:

```typescript
await page.route(/my-external-api\.com/, (route) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })
);
```

## Project structure

```
iitc-kuku-plugin-tester/
├── iitc/
│   └── total-conversion-build.js   # IITC built script (from official release)
├── plugins/
│   └── test-plugin.js              # Example: sets DOM attributes + opens a dialog
├── screenshots/                    # Output screenshots
├── server/
│   ├── index.ts                    # Express entry point (port 3000)
│   ├── fixtures/
│   │   ├── player.json
│   │   ├── gameScore.json
│   │   └── entities.json
│   └── routes/
│       ├── intel-page.ts           # Mock intel.ingress.com HTML
│       └── api.ts                  # Mock POST /r/* endpoints
├── tests/
│   ├── helpers/
│   │   └── iitc-page.ts            # Shared route interceptors
│   └── iitc-loads.spec.ts          # Main test
├── playwright.config.ts
└── tsconfig.json
```
