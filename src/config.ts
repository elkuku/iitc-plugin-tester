import * as fs from 'fs';
import * as path from 'path';
import { DEFAULT_CACHE_DIR } from './download';

export interface TesterConfig {
  /** Path to the plugin file under test (relative to CWD or absolute) */
  plugin: string;
  /** Paths to dependency plugin files to load before the plugin under test */
  dependencies?: string[];

  // ── IITC version selection ──────────────────────────────────────────────
  //
  // The three options below are mutually exclusive. Precedence (highest first):
  //   iitcVersions  → auto-download each listed version
  //   iitcDirs      → use pre-existing directories, one per version
  //   iitcDir       → single directory (backward-compatible default)
  //
  // If none are set the CLI falls back to ./iitc in the working directory.

  /** IITC version strings to auto-download and test against (e.g. ["0.42.2", "0.43.0"]) */
  iitcVersions?: string[];
  /** Paths to directories each containing total-conversion-build.js */
  iitcDirs?: string[];
  /** Path to a single directory containing total-conversion-build.js (default: ./iitc) */
  iitcDir?: string;

  /** Where to cache downloaded IITC scripts. Default: ~/.cache/iitc-kuku-plugin-tester */
  cacheDir?: string;

  /** Server port (default: 3000) */
  port?: number;
}

export function loadConfig(
  cwd: string,
  overrides: Partial<TesterConfig> = {}
): TesterConfig {
  let fileConfig: Partial<TesterConfig> = {};

  const configPath = path.join(cwd, 'iitc-tester.config.json');
  if (fs.existsSync(configPath)) {
    fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  }

  const merged: TesterConfig = {
    plugin: overrides.plugin || fileConfig.plugin || '',
    dependencies: overrides.dependencies || fileConfig.dependencies || [],
    iitcVersions: overrides.iitcVersions || fileConfig.iitcVersions,
    iitcDirs: overrides.iitcDirs || fileConfig.iitcDirs,
    iitcDir:
      overrides.iitcDir ||
      fileConfig.iitcDir ||
      process.env.IITC_DIR ||
      path.join(cwd, 'iitc'),
    cacheDir:
      overrides.cacheDir ||
      fileConfig.cacheDir ||
      process.env.IITC_CACHE_DIR ||
      DEFAULT_CACHE_DIR,
    port:
      overrides.port ||
      fileConfig.port ||
      parseInt(process.env.PORT || '3000', 10),
  };

  if (!merged.plugin) {
    throw new Error(
      'No plugin specified. Use --plugin <path> or set "plugin" in iitc-tester.config.json'
    );
  }

  // Resolve path fields to absolute
  merged.plugin = path.resolve(cwd, merged.plugin);
  merged.dependencies = (merged.dependencies ?? []).map((d) =>
    path.resolve(cwd, d)
  );
  if (merged.iitcDirs) {
    merged.iitcDirs = merged.iitcDirs.map((d) => path.resolve(cwd, d));
  }
  merged.iitcDir = path.resolve(cwd, merged.iitcDir!);
  merged.cacheDir = path.resolve(cwd, merged.cacheDir!);

  return merged;
}
