import { Router, Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';

const router = Router();

const TILES_DIR = path.join(__dirname, '../fixtures/tiles');

// 1×1 transparent PNG — served for any tile not in the local fixture set
const BLANK_TILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

/**
 * Serves pre-fetched OSM tiles from server/fixtures/tiles/{z}/{x}/{y}.png.
 * Returns a blank 1×1 transparent PNG for any tile outside the cached set
 * so tests never make real network requests.
 *
 * Run `node scripts/fetch-tiles.js` to populate the fixture directory.
 */
router.get('/:z/:x/:y.png', (req: Request, res: Response) => {
  const { z, x, y } = req.params;
  const tilePath = path.join(TILES_DIR, z, x, `${y}.png`);

  res.setHeader('Content-Type', 'image/png');

  if (fs.existsSync(tilePath)) {
    res.sendFile(tilePath);
  } else {
    res.send(BLANK_TILE);
  }
});

export default router;
