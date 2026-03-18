# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm test                          # run all tests (headless)
npm run test:headed               # run with visible browser
npx playwright test tests/foo.spec.ts   # run a single test file
npm run server                    # start the mock server standalone (port 3000)
npx tsc --noEmit                  # type-check without building
```

The `webServer` in `playwright.config.ts` starts the Express server automatically before tests and stops it after, so no manual server start is needed for `npm test`.

## Architecture

### The plugin injection problem

IITC's boot sequence replaces `document.body` entirely (`document.body = document.createElement('body')`). Any `<script src>` tag placed after the IITC script in the HTML gets inserted into the now-detached old body node, which browsers silently refuse to execute. **Plugins must therefore be embedded inline before the IITC script**, not served as separate `<script src>` tags after it.

`server/routes/intel-page.ts` handles this: it reads every `.js` file from `plugins/` at request time and injects them as a single inline `<script>` block before `<script src="/iitc/total-conversion-build.js">`. Plugins push their `setup()` function onto `window.bootPlugins`; IITC's `boot()` calls each one after full initialisation.

### Boot sequence

1. Inline `<script>` in the HTML sets up mock globals required by IITC:
   - `window.PLAYER` (from `server/fixtures/player.json`)
   - `window.Xb` with a prototype method satisfying `extractFromStock()`'s regex: `/"X-CSRFToken".*[a-z].v="([a-f0-9]{40})";` — must be **on a single line**
   - `window.Zt` (ZOOM_TO_LEVEL) and `window.Yu` (TILES_PER_EDGE) arrays
2. Inline plugin code runs, populating `window.bootPlugins`
3. `total-conversion-build.js` outer code injects `(wrapper)(info)` as a new inline script; this wipes and rebuilds `document.head`/`document.body`, then registers a `load` event listener
4. On `load`, `setTimeout(boot)` fires; `boot()` calls all `bootPlugins[].setup()`, then sets `window.iitcLoaded = true` and fires the `iitcLoaded` hook

### Waiting for boot in tests

Tests wait on `[data-iitc-fully-loaded="true"]`, a DOM attribute set by `plugins/test-plugin.js` inside its `iitcLoaded` hook. This is the reliable signal that IITC and all plugins are ready.

### Mock server

- `GET /` — the fake intel page (see above)
- `GET /iitc/*` — static serve of `iitc/total-conversion-build.js`
- `POST /r/:action` — Ingress API mock; returns fixture JSON for known actions, `{"result":null}` for everything else
- External map tiles (CartoDB, OSM) and Google APIs are intercepted by Playwright in `tests/helpers/iitc-page.ts` and fulfilled with a 1×1 transparent PNG or empty CSS — no tile server needed

### Adding a new IITC release

```bash
unzip -p release-X.Y.Z.zip total-conversion-build.user.js > iitc/total-conversion-build.js
```

`iitc/` is gitignored; the script is a downloaded artifact.
