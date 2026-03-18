import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { TesterConfig } from './config';

const BUILTIN_PLUGINS_DIR = path.join(__dirname, '../plugins');

/**
 * Stages all plugins into a temp directory in load order:
 *   00_dep_<name>.js, 01_dep_<name>.js, …  (declared dependencies)
 *   <N>_plugin_<name>.js                    (plugin under test)
 *   zz_test-plugin.js                       (built-in boot-signal plugin, always last)
 *
 * Returns the path to the temp directory.
 * Call cleanupPlugins() with that path when done.
 */
export function setupPlugins(config: TesterConfig): string {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'iitc-tester-'));

  const copies: Array<{ src: string; dest: string }> = [];

  const deps = config.dependencies ?? [];
  deps.forEach((dep, i) => {
    const prefix = String(i).padStart(2, '0');
    copies.push({
      src: dep,
      dest: path.join(tmpDir, `${prefix}_dep_${path.basename(dep)}`),
    });
  });

  const pluginPrefix = String(deps.length).padStart(2, '0');
  copies.push({
    src: config.plugin,
    dest: path.join(
      tmpDir,
      `${pluginPrefix}_plugin_${path.basename(config.plugin)}`
    ),
  });

  copies.push({
    src: path.join(BUILTIN_PLUGINS_DIR, 'test-plugin.js'),
    dest: path.join(tmpDir, 'zz_test-plugin.js'),
  });

  for (const { src, dest } of copies) {
    if (!fs.existsSync(src)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      throw new Error(`Plugin file not found: ${src}`);
    }
    fs.copyFileSync(src, dest);
  }

  return tmpDir;
}

export function cleanupPlugins(dir: string): void {
  fs.rmSync(dir, { recursive: true, force: true });
}
