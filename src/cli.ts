import { spawnSync } from 'child_process';
import * as path from 'path';
import { loadConfig, TesterConfig } from './config';
import { resolveIitcVersion } from './download';
import { cleanupPlugins, setupPlugins } from './setup';

function parseArgs(argv: string[]): {
  overrides: Partial<TesterConfig>;
  playwrightArgs: string[];
} {
  const overrides: Partial<TesterConfig> = {};
  const playwrightArgs: string[] = [];

  let i = 0;
  while (i < argv.length) {
    const arg = argv[i];
    if (arg === '--plugin' && argv[i + 1]) {
      overrides.plugin = argv[++i];
    } else if (arg === '--dep' && argv[i + 1]) {
      overrides.dependencies = overrides.dependencies ?? [];
      overrides.dependencies.push(argv[++i]);
    } else if (arg === '--iitc-version' && argv[i + 1]) {
      overrides.iitcVersions = overrides.iitcVersions ?? [];
      overrides.iitcVersions.push(argv[++i]);
    } else if (arg === '--iitc-dir' && argv[i + 1]) {
      overrides.iitcDirs = overrides.iitcDirs ?? [];
      overrides.iitcDirs.push(argv[++i]);
    } else if (arg === '--cache-dir' && argv[i + 1]) {
      overrides.cacheDir = argv[++i];
    } else if (arg === '--port' && argv[i + 1]) {
      overrides.port = parseInt(argv[++i], 10);
    } else if (arg === '--') {
      playwrightArgs.push(...argv.slice(i + 1));
      break;
    } else {
      playwrightArgs.push(arg);
    }
    i++;
  }
  return { overrides, playwrightArgs };
}

function findPlaywright(cwd: string): string {
  const candidates = [
    path.join(cwd, 'node_modules', '.bin', 'playwright'),
    path.join(__dirname, '..', 'node_modules', '.bin', 'playwright'),
  ];
  for (const c of candidates) {
    try {
      return require.resolve(c);
    } catch {
      // try next
    }
  }
  return 'playwright'; // fall back to PATH
}

/** Resolve all IITC directories to test against, downloading versions as needed. */
async function resolveIitcDirs(config: TesterConfig): Promise<string[]> {
  // iitcVersions takes precedence
  if (config.iitcVersions && config.iitcVersions.length > 0) {
    return Promise.all(
      config.iitcVersions.map((v) => resolveIitcVersion(v, config.cacheDir))
    );
  }

  // iitcDirs next
  if (config.iitcDirs && config.iitcDirs.length > 0) {
    return config.iitcDirs;
  }

  // fallback: single iitcDir (backward-compatible)
  return [config.iitcDir!];
}

function runPlaywright(
  iitcDir: string,
  pluginsDir: string,
  port: number,
  packageConfigPath: string,
  playwright: string,
  playwrightArgs: string[]
): number {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    IITC_DIR: iitcDir,
    IITC_PLUGINS_DIR: pluginsDir,
    PORT: String(port),
  };

  const result = spawnSync(
    playwright,
    ['test', '--config', packageConfigPath, ...playwrightArgs],
    { stdio: 'inherit', env, cwd: process.cwd() }
  );

  return result.status ?? 1;
}

export async function run(): Promise<void> {
  const { overrides, playwrightArgs } = parseArgs(process.argv.slice(2));
  const config = loadConfig(process.cwd(), overrides);

  console.log(`[iitc-plugin-tester] plugin : ${config.plugin}`);
  if (config.dependencies && config.dependencies.length > 0) {
    console.log(
      `[iitc-plugin-tester] deps   : ${config.dependencies.join(', ')}`
    );
  }

  const iitcDirs = await resolveIitcDirs(config);
  console.log(
    `[iitc-plugin-tester] iitc   : ${iitcDirs.length === 1 ? iitcDirs[0] : `${iitcDirs.length} versions`}`
  );

  const packageConfigPath = path.join(__dirname, '../playwright.config.ts');
  const playwright = findPlaywright(process.cwd());
  const port = config.port ?? 3000;

  let tmpDir: string | undefined;
  let exitCode = 0;

  try {
    tmpDir = setupPlugins(config);
    console.log(`[iitc-plugin-tester] staging: ${tmpDir}`);

    for (const iitcDir of iitcDirs) {
      const label = iitcDirs.length > 1 ? ` (${path.basename(iitcDir)})` : '';
      console.log(`\n[iitc-plugin-tester] ── IITC${label}: ${iitcDir} ──`);

      const code = runPlaywright(
        iitcDir,
        tmpDir,
        port,
        packageConfigPath,
        playwright,
        playwrightArgs
      );

      if (code !== 0) exitCode = code;
    }
  } finally {
    if (tmpDir) cleanupPlugins(tmpDir);
  }

  if (iitcDirs.length > 1) {
    console.log(
      `\n[iitc-plugin-tester] ${exitCode === 0 ? 'all versions passed ✓' : 'one or more versions failed ✗'}`
    );
  }

  process.exit(exitCode);
}
