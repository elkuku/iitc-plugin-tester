#!/usr/bin/env node
'use strict';

const path = require('path');

// Bootstrap ts-node so we can require TypeScript source files directly.
// resolve() searches from __dirname so it finds the copy inside this package's
// own node_modules even if the consumer's project doesn't have ts-node.
const tsNodeRegister = require.resolve('ts-node/register', {
  paths: [__dirname, path.join(__dirname, '..'), path.join(__dirname, '../node_modules')],
});
require(tsNodeRegister);

// Now TypeScript files can be required normally.
require('../src/cli.ts').run().catch((err) => {
  console.error('[iitc-plugin-tester]', err.message);
  process.exit(1);
});
