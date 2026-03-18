import * as fs from 'fs';
import * as https from 'https';
import * as os from 'os';
import * as path from 'path';
import * as zlib from 'zlib';

const RELEASES_BASE =
  'https://github.com/IITC-CE/ingress-intel-total-conversion/releases/download';

export const DEFAULT_CACHE_DIR = path.join(
  os.homedir(),
  '.cache',
  'iitc-kuku-plugin-tester'
);

/**
 * Returns the iitc directory for the given version, downloading and caching
 * the release ZIP if it hasn't been fetched before.
 */
export async function resolveIitcVersion(
  version: string,
  cacheDir: string = DEFAULT_CACHE_DIR
): Promise<string> {
  const versionDir = path.join(cacheDir, version);
  const scriptPath = path.join(versionDir, 'total-conversion-build.js');

  if (fs.existsSync(scriptPath)) {
    return versionDir;
  }

  console.log(`[iitc-plugin-tester] downloading IITC ${version} …`);

  const zipUrl = `${RELEASES_BASE}/${version}/release-${version}.zip`;
  const zipBuffer = await httpGet(zipUrl);
  const script = extractFromZip(zipBuffer, 'total-conversion-build.user.js');

  fs.mkdirSync(versionDir, { recursive: true });
  fs.writeFileSync(scriptPath, script);

  console.log(`[iitc-plugin-tester] cached  IITC ${version} → ${versionDir}`);
  return versionDir;
}

// ---------------------------------------------------------------------------
// Minimal ZIP extractor — no external dependencies
// Supports STORED (0) and DEFLATED (8) entries.
// ---------------------------------------------------------------------------

function extractFromZip(buf: Buffer, filename: string): Buffer {
  let offset = 0;
  while (offset <= buf.length - 30) {
    if (buf.readUInt32LE(offset) !== 0x04034b50) break; // local file header sig

    const compression = buf.readUInt16LE(offset + 8);
    const compressedSize = buf.readUInt32LE(offset + 18);
    const fnameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const fname = buf.slice(offset + 30, offset + 30 + fnameLen).toString('utf8');
    const dataStart = offset + 30 + fnameLen + extraLen;
    const data = buf.slice(dataStart, dataStart + compressedSize);

    if (fname === filename) {
      if (compression === 0) return data; // stored
      if (compression === 8) return zlib.inflateRawSync(data); // deflated
      throw new Error(`Unsupported ZIP compression method ${compression} for "${filename}"`);
    }

    offset = dataStart + compressedSize;
  }
  throw new Error(`"${filename}" not found in ZIP`);
}

// ---------------------------------------------------------------------------
// HTTP GET with redirect following
// ---------------------------------------------------------------------------

function httpGet(url: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const get = (u: string): void => {
      https
        .get(u, (res) => {
          if (res.statusCode === 301 || res.statusCode === 302) {
            return get(res.headers.location!);
          }
          if (res.statusCode !== 200) {
            return reject(
              new Error(`HTTP ${res.statusCode} while fetching ${u}`)
            );
          }
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => resolve(Buffer.concat(chunks)));
          res.on('error', reject);
        })
        .on('error', reject);
    };
    get(url);
  });
}
