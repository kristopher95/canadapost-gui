'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '..');
const excluded = new Set([
  'electron-e2e-test.js',
  'step3-mock-visibility-e2e-test.js',
  'step1-kiss-layout-test.js',
  'mock-portal-test.js',
  'history-refinement-test.js',
  'accessibility-test.js',
  'live-log-layout-test.js',
  'step3-hardening-test.js',
  'step3-regression-test.js',
]);
const files = fs
  .readdirSync(path.join(root, 'tests'))
  .filter((file) => file.endsWith('-test.js') && !excluded.has(file))
  .sort();
const results = [];
for (const file of files) {
  const result = spawnSync(process.execPath, [path.join(root, 'tests', file)], {
    cwd: root,
    encoding: 'utf8',
    timeout: 180000,
    maxBuffer: 4 * 1024 * 1024,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --require=${path.join(root, 'tests', 'nonvisual-guard.js')}`,
    },
  });
  results.push({ file, ok: result.status === 0 });
  process.stdout.write(`${result.status === 0 ? 'PASS' : 'FAIL'} ${file}\n`);
  if (result.status !== 0)
    process.stdout.write(
      (result.stdout || '') +
        (result.stderr || '') +
        String(result.error || ''),
    );
}
const report = {
  passed: results.filter((item) => item.ok).length,
  failed: results.filter((item) => !item.ok),
  excluded: [...excluded],
  network: 'loopback only',
  electronLaunched: false,
};
process.stdout.write(JSON.stringify(report, null, 2) + '\n');
process.exitCode = report.failed.length ? 1 : 0;
