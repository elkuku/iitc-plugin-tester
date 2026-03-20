import { Page } from '@playwright/test';
import http from 'http';

// 1×1 transparent PNG (68 bytes) — used for portal images only
const TRANSPARENT_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

const port = process.env['PORT'] ?? '3000';

/** Fetch a tile from the local OSM proxy and return the raw PNG buffer. */
function fetchLocalTile(z: string, x: string, y: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    http
      .get(`http://localhost:${port}/tiles/${z}/${x}/${y}.png`, (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', reject);
      })
      .on('error', reject);
  });
}

/**
 * Returns z/x/y extracted from a tile CDN path, or null if the path doesn't
 * match.  Handles the optional @2x retina suffix.
 */
function parseTileCoords(pathname: string): [string, string, string] | null {
  const m = pathname.match(/\/(\d+)\/(\d+)\/(\d+)(?:@\d+x)?\.png/);
  return m ? [m[1], m[2], m[3]] : null;
}

/**
 * Sets up Playwright network route interceptions for IITC:
 * - Proxy CartoDB / OSM tile requests through the local OSM tile server
 * - Abort Google Maps API requests (prevents GoogleMutant errors)
 * - Stub Google Fonts (prevents network errors)
 * - Stub portal images with a transparent PNG
 */
export async function setupIITCRoutes(page: Page): Promise<void> {
  // CartoDB tiles (default IITC basemap) → local OSM tile proxy
  await page.route(/basemaps\.cartocdn\.com/, async (route) => {
    const coords = parseTileCoords(new URL(route.request().url()).pathname);
    if (!coords) return route.abort();
    try {
      const body = await fetchLocalTile(...coords);
      return route.fulfill({ status: 200, contentType: 'image/png', body });
    } catch {
      return route.abort();
    }
  });

  // OpenStreetMap tiles → local OSM tile proxy
  await page.route(/tile\.openstreetmap\.org/, async (route) => {
    const coords = parseTileCoords(new URL(route.request().url()).pathname);
    if (!coords) return route.abort();
    try {
      const body = await fetchLocalTile(...coords);
      return route.fulfill({ status: 200, contentType: 'image/png', body });
    } catch {
      return route.abort();
    }
  });

  // Google Maps API — abort to prevent GoogleMutant initialization errors
  await page.route(/maps\.googleapis\.com|maps\.gstatic\.com/, (route) =>
    route.abort()
  );

  // Google Fonts — return empty CSS to suppress network errors
  await page.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/, (route) =>
    route.fulfill({ status: 200, contentType: 'text/css', body: '' })
  );

  // Default portal image
  await page.route(/commondatastorage\.googleapis\.com/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'image/png',
      body: TRANSPARENT_PNG,
    })
  );
}

/**
 * Pre-seeds localStorage entries to suppress IITC dialogs during testing.
 * Pass this function to page.addInitScript() — it runs in the browser context.
 */
export function suppressIITCDialogs(): void {
  // Suppress "not on intel.ingress.com" warning dialog
  // eslint-disable-next-line no-undef
  window.localStorage.setItem('pass-checking-intel-url', 'true');
}
