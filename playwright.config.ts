import { defineConfig, devices } from '@playwright/test';
import * as path from 'path';

// __dirname is always this file's directory, whether run locally or from node_modules.
const packageDir = __dirname;
const port = parseInt(process.env.PORT || '3000', 10);

export default defineConfig({
  testDir: path.join(packageDir, 'tests'),
  snapshotDir: path.join(packageDir, 'tests/screenshots'),
  snapshotPathTemplate: '{snapshotDir}/{arg}{ext}',
  fullyParallel: false,
  reporter: [['html', { outputFolder: 'playwright-report', open: 'never' }], ['list']],
  use: {
    headless: true,
    viewport: { width: 1280, height: 900 },
    baseURL: `http://localhost:${port}`,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    // server/start.js is a plain-JS shim that registers ts-node then requires index.ts.
    // Using an absolute path so this config works from any working directory.
    command: `node "${path.join(packageDir, 'server/start.js')}"`,
    port,
    reuseExistingServer: !process.env.CI,
    timeout: 15000,
  },
});
