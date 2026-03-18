import { Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';

const FIXTURES_DIR = path.join(__dirname, '../fixtures');
// IITC_PLUGINS_DIR is set by the CLI when staging plugins for a test run.
// Falls back to the local plugins/ directory for standalone development use.
const PLUGINS_DIR =
  process.env.IITC_PLUGINS_DIR ?? path.join(__dirname, '../../plugins');

const player = JSON.parse(
  fs.readFileSync(path.join(FIXTURES_DIR, 'player.json'), 'utf8')
);

/** Read all plugin files from the plugins directory and return their contents. */
function loadPlugins(): string {
  if (!fs.existsSync(PLUGINS_DIR)) return '';
  const files = fs.readdirSync(PLUGINS_DIR).filter((f) => f.endsWith('.js'));
  return files
    .map((f) => {
      const content = fs.readFileSync(path.join(PLUGINS_DIR, f), 'utf8');
      return `// === plugin: ${f} ===\n${content}`;
    })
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
