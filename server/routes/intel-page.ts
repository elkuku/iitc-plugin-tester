import { Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';

const FIXTURES_DIR = path.join(__dirname, '../fixtures');
// IITC_PLUGINS_DIR is set by the CLI when staging plugins for a test run
// (the CLI already includes test-plugin.js in the staged directory).
// Without it we fall back to the local plugins/ directory (dev use).
const PLUGINS_DIR =
  process.env.IITC_PLUGINS_DIR ?? path.join(process.cwd(), 'plugins');

// When not running via the CLI the test-plugin must be appended here so the
// boot-signal attribute is always set regardless of what's in plugins/.
const BUILTIN_TEST_PLUGIN = process.env.IITC_PLUGINS_DIR
  ? null
  : path.join(__dirname, '../../tests/test-plugin.js');

const player = JSON.parse(
  fs.readFileSync(path.join(FIXTURES_DIR, 'player.json'), 'utf8')
);

/** Read all plugin files and return their contents as a single JS string. */
function loadPlugins(): string {
  const entries: Array<{ name: string; content: string }> = [];

  if (fs.existsSync(PLUGINS_DIR)) {
    fs.readdirSync(PLUGINS_DIR)
      .filter((f) => f.endsWith('.js'))
      .forEach((f) => {
        entries.push({
          name: f,
          content: fs.readFileSync(path.join(PLUGINS_DIR, f), 'utf8'),
        });
      });
  }

  if (BUILTIN_TEST_PLUGIN && fs.existsSync(BUILTIN_TEST_PLUGIN)) {
    entries.push({
      name: path.basename(BUILTIN_TEST_PLUGIN),
      content: fs.readFileSync(BUILTIN_TEST_PLUGIN, 'utf8'),
    });
  }

  return entries
    .map(({ name, content }) => `// === plugin: ${name} ===\n${content}`)
    .join('\n\n');
}

export function serveIntelPage(_req: Request, res: Response): void {
  res.cookie('csrftoken', 'mockedcsrftoken', { path: '/' });
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(buildPage());
}

function buildPage(): string {
  const pluginCode = loadPlugins();

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Ingress Intel Map</title>
  <style>
    html, body { height: 100%; margin: 0; padding: 0; overflow: hidden; }
  </style>
</head>
<body>
<script>
  // Satisfy extractFromStock() regex: /"X-CSRFToken".*[a-z].v="([a-f0-9]{40})";/
  // Everything must be on a SINGLE LINE so the regex (no s-flag) can match across it.
  var Xb = function() {};
  // prettier-ignore
  Xb.prototype.ab = function() { var r={headers:{"X-CSRFToken":"mock"}}; var a={}; a.v="aabbccdd1122334455667788990011aabbccdd12"; return a; };
  window.Xb = Xb;

  // ZOOM_TO_LEVEL: integer array, length 12-18, starts with 8, non-increasing
  window.Zt = [8, 8, 8, 8, 7, 7, 7, 6, 6, 5, 4, 4, 3, 2, 2, 1, 1];

  // TILES_PER_EDGE: integer array, length 12-18, non-decreasing, last value >= 9000 and <= 64000
  window.Yu = [1, 1, 1, 40, 40, 80, 80, 320, 1000, 2000, 2000, 4000, 8000, 16000, 16000, 32000];

  // PLAYER object — required before IITC script runs
  window.PLAYER = ${JSON.stringify(player)};

  // Pre-populate bootPlugins so IITC's boot() will call setup() for each plugin.
  // Plugins are embedded inline here so they run BEFORE IITC replaces document.body,
  // avoiding the detached-node issue with <script src> tags placed after total-conversion-build.js.
  window.bootPlugins = window.bootPlugins || [];
</script>
<script>
${pluginCode}
</script>
<script src="/iitc/total-conversion-build.js"></script>
</body>
</html>`;
}
