'use strict';
// Launcher script for the mock IITC server.
// Plain JS so it can be called with `node server/start.js` without a prior
// TypeScript compilation step.  ts-node is resolved from this package's own
// node_modules so it works whether or not the consumer has ts-node installed.
const path = require('path');

const tsNodeRegister = require.resolve('ts-node/register', {
  paths: [__dirname, path.join(__dirname, '..'), path.join(__dirname, '../node_modules')],
});
require(tsNodeRegister);

require('./index.ts');
