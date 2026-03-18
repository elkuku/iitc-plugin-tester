# IITC plugin tester

Plan a test environment for IITC plugins. Use a real browser for testing to take screenshots.
IITC needs authentication and map tiles. we need to provide mocks for this.

As a first step make sure that IITC loads and take a screenshot.

## Links

* IITC: https://github.com/IITC-CE/ingress-intel-total-conversion

---

## Implementation Plan

### How IITC loads (key facts)

- IITC is a userscript that injects into `intel.ingress.com`
- Entry point: `core/total-conversion-build.js` (a **built** file with all libs inlined)
- On load it checks `window.PLAYER.nickname` — if missing, it throws and halts
- `extractFromStock()` scans short-named `window` globals (1–2 chars) for:
  - A method whose `.toString()` matches `/"X-CSRFToken".*[a-z].v="([a-f0-9]{40})";`
  - An array starting with `8` that decreases → `ZOOM_TO_LEVEL`
  - An array ending with a value between 9000–64000 that increases → `TILES_PER_EDGE`
- After passing those checks, IITC wipes `document.head` and `document.body` and rebuilds the page
- Plugins use the `wrapper(plugin_info)` IIFE pattern, push a `setup()` onto `window.bootPlugins`
- Map tiles default to CartoDB (`https://{s}.basemaps.cartocdn.com/...`)
- Ingress API calls: `POST /r/getGameScore`, `/r/getEntities`, `/r/getPortalDetails`, etc.

### Tech Stack

- **Node.js** + **TypeScript**
- **Express** — local mock server
- **Playwright** (`@playwright/test`) — headless Chromium, screenshots, network interception

### Directory Structure

```
iitc-kuku-plugin-tester/
├── package.json
├── playwright.config.ts
├── server/
│   ├── index.ts                  # Express entry point
│   ├── routes/
│   │   ├── intel-page.ts         # Serves mock intel.ingress.com HTML
│   │   └── api.ts                # POST /r/* mock endpoints
│   └── fixtures/
│       ├── player.json           # Mock PLAYER object
│       ├── gameScore.json        # Mock getGameScore response
│       ├── entities.json         # Mock getEntities response (empty)
│       └── tile.png              # 1×1 transparent PNG for map tiles
├── iitc/
│   └── total-conversion-build.js # Downloaded from IITC releases
├── plugins/
│   └── test-plugin.js            # The plugin under test
├── screenshots/                  # Output screenshots
└── tests/
    ├── helpers/
    │   └── iitc-page.ts          # Playwright page object / route helpers
    └── iitc-loads.spec.ts        # Main test: does IITC boot?
```

---

## Step-by-Step Implementation

### Step 1 — Initialize the project

Create `package.json` with:
- `express` (runtime)
- `@playwright/test`, `typescript`, `ts-node` (dev)

```
npm install
npx playwright install chromium
```

### Step 2 — Acquire the IITC built script

Download the latest release from `https://github.com/IITC-CE/ingress-intel-total-conversion/releases`.
The release ZIP contains `total-conversion-build.js` with all libs (Leaflet, jQuery, etc.) inlined.
Place it at `iitc/total-conversion-build.js`.

> **Important:** The source file in the repo is a template. You need the **built** output.

### Step 3 — Build the mock HTML page (`server/routes/intel-page.ts`)

The page must satisfy IITC's boot-time checks:

1. `<html>` must **not** have `itemscope` attribute (IITC treats it as "site down")
2. Set cookie `csrftoken=mockedcsrftoken`
3. Inject synthetic "Niantic-like" globals to satisfy `extractFromStock()`:

```html
<script>
  // Satisfies extractFromStock() — fake minified global with csrftoken + version pattern
  var Xb = function() {};
  Xb.prototype.ab = function() {
    var a = {};
    a.v = "aabbccdd1122334455667788990011aabbccdd12"; // 40-char hex
    fetch('/r/x', { headers: { "X-CSRFToken": "mock" }, body: JSON.stringify({v: a.v}) });
  };
  window.Xb = Xb;

  // ZOOM_TO_LEVEL: decreasing array starting with 8
  window.Zt = [8, 8, 8, 8, 7, 7, 7, 6, 6, 5, 4, 4, 3, 2, 2, 1, 1];

  // TILES_PER_EDGE: increasing array ending >= 9000
  window.Yu = [1, 1, 1, 40, 40, 80, 80, 320, 1000, 2000, 2000, 4000, 8000, 16000, 16000, 32000];

  // PLAYER — required before IITC script runs
  window.PLAYER = {
    ap: "1000000", energy: 5000, available_invites: 0,
    nickname: "TestAgent", team: "RESISTANCE",
    verified_level: 8, min_ap_for_current_level: 600000,
    min_ap_for_next_level: 0, xm_capacity: 6000
  };
</script>
<script src="/iitc/total-conversion-build.js"></script>
<script src="/plugin/test-plugin.js"></script>
```

### Step 4 — Mock API server (`server/routes/api.ts`)

Handle `POST /r/:action`:

| Endpoint | Response |
|---|---|
| `getGameScore` | `{ "result": [1000000, 2000000] }` |
| `getEntities` | `{ "result": { "map": {} } }` |
| `getPortalDetails` | `{ "result": null }` |
| `getRegionScoreDetails` | `{ "result": { "scoreHistory": [], "topAgents": [] } }` |

### Step 5 — Intercept map tiles in Playwright

Use `page.route()` instead of a tile server:

```typescript
// Intercept CartoDB tiles → return 1×1 transparent PNG
await page.route(/basemaps\.cartocdn\.com/, route =>
  route.fulfill({ status: 200, contentType: 'image/png', body: TRANSPARENT_1x1_PNG })
);
// Abort Google Maps (GoogleMutant won't load, map falls back to CartoDB)
await page.route(/maps\.googleapis\.com|maps\.gstatic\.com/, route => route.abort());
// Suppress Google Fonts errors
await page.route(/fonts\.googleapis\.com/, route =>
  route.fulfill({ status: 200, contentType: 'text/css', body: '' })
);
```

### Step 6 — Test plugin (`plugins/test-plugin.js`)

Signals load completion via DOM attributes:

```javascript
function wrapper(plugin_info) {
  if (typeof window.plugin !== 'function') window.plugin = function() {};
  window.plugin.testPlugin = {};

  function setup() {
    document.body.setAttribute('data-test-plugin-loaded', 'true');
    window.addHook('iitcLoaded', function() {
      document.body.setAttribute('data-iitc-fully-loaded', 'true');
    });
  }

  setup.info = plugin_info;
  if (!window.bootPlugins) window.bootPlugins = [];
  window.bootPlugins.push(setup);
  if (window.iitcLoaded && typeof setup === 'function') setup();
}
// self-inject wrapper
var script = document.createElement('script');
var info = {};
script.appendChild(document.createTextNode('(' + wrapper + ')(' + JSON.stringify(info) + ');'));
(document.body || document.head || document.documentElement).appendChild(script);
```

### Step 7 — Write the test (`tests/iitc-loads.spec.ts`)

```typescript
test('IITC boots and renders the map', async ({ page }) => {
  // Pre-seed localStorage to suppress "not on intel.ingress.com" dialog
  await page.addInitScript(() => {
    localStorage.setItem('pass-checking-intel-url', 'true');
  });

  // Set up route interceptions (Step 5)
  // ...

  await page.goto('http://localhost:3000/');

  // Wait for full boot
  await page.waitForSelector('[data-iitc-fully-loaded="true"]', { timeout: 15000 });

  // Verify IITC DOM elements
  await expect(page.locator('#map')).toBeVisible();
  await expect(page.locator('#sidebar')).toBeVisible();
  await expect(page.locator('.leaflet-container')).toBeVisible();
  await expect(page.locator('#playerstat')).toContainText('TestAgent');
  await expect(page.locator('[data-test-plugin-loaded="true"]')).toHaveCount(1);

  // Screenshot
  await page.screenshot({ path: 'screenshots/iitc-loaded.png', fullPage: true });
});
```

### Step 8 — Playwright config (`playwright.config.ts`)

```typescript
export default defineConfig({
  testDir: './tests',
  use: { headless: true, viewport: { width: 1280, height: 900 } },
  webServer: {
    command: 'ts-node server/index.ts',
    port: 3000,
    reuseExistingServer: !process.env.CI,
  },
});
```

`webServer` auto-starts and stops the Express server for each test run.

---

## Known Gotchas

| Issue | Solution |
|---|---|
| `extractFromStock()` scans all 1–2 char window globals | Inject synthetic globals that match its 3 regexes |
| IITC wipes `document.head` and `document.body` on boot | Plugin must use the self-injection wrapper pattern |
| `checkingIntelURL()` shows a warning dialog | Pre-seed `localStorage['pass-checking-intel-url'] = 'true'` |
| GoogleMutant tries to load Google Maps API | Abort `maps.googleapis.com` requests in Playwright |
| `getGameScore` called 1ms after boot | Mock `/r/getGameScore` endpoint must respond (failure is non-fatal) |
