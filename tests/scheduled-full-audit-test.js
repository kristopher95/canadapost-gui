'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { LocalScheduler, runFullAudit } = require('../lib/local-scheduler');
const { OperationCoordinator } = require('../lib/operation-coordinator');
const { createSharedContext } = require('../renderer/shared-context');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

async function main() {
  const calls = [];
  let ready = { ok: true };
  let imported = { ok: true };
  let checkpoint = false;
  let stopped = false;
  const hooks = {
    checkReady: () => { calls.push('ready'); return ready; },
    hasCheckpoint: () => checkpoint,
    stopRequested: () => stopped,
    importShipments: async () => { calls.push('import'); return imported; },
    trackShipments: async () => { calls.push('track'); return { ok: true }; },
  };
  assert.deepEqual(await runFullAudit(hooks), { ok: true });
  assert.deepEqual(calls.splice(0), ['ready', 'import', 'ready', 'track']);
  checkpoint = true;
  assert.equal((await runFullAudit(hooks)).error, 'SCHEDULE_RESUME_REQUIRED');
  assert.deepEqual(calls.splice(0), ['ready']);
  checkpoint = false;
  ready = { ok: false, error: 'SCHEDULE_DIAGNOSTIC_REQUIRED' };
  assert.deepEqual(await runFullAudit(hooks), ready);
  assert.deepEqual(calls.splice(0), ['ready']);
  ready = { ok: true };
  imported = { ok: false, error: 'SCHEDULE_IMPORT_FAILED' };
  assert.deepEqual(await runFullAudit(hooks), imported);
  assert.deepEqual(calls.splice(0), ['ready', 'import']);
  imported = { ok: true, empty: true };
  assert.deepEqual(await runFullAudit(hooks), imported);
  assert.deepEqual(calls.splice(0), ['ready', 'import']);
  imported = { ok: true };
  stopped = true;
  assert.equal((await runFullAudit(hooks)).error, 'SCHEDULE_AUDIT_STOPPED');
  assert.deepEqual(calls.splice(0), ['ready', 'import']);
  stopped = false;
  const identityFailure = { ok: false, error: 'PROFILE_ACCOUNT_MISMATCH' };
  assert.deepEqual(await runFullAudit({ ...hooks, importShipments: async () => { ready = identityFailure; return imported; } }), identityFailure);
  assert.deepEqual(calls.splice(0), ['ready', 'ready']);

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cpcr-full-audit-'));
  try {
    const filePath = path.join(root, 'schedules.json');
    fs.writeFileSync(filePath, JSON.stringify({ audit: { cadence: 'daily', nextRun: new Date().toISOString() } }));
    const scheduler = new LocalScheduler({ filePath, isBusy: () => false, tasks: { audit: async () => {} } });
    assert.notEqual(scheduler.state.audit.fullAudit, true, 'existing schedules have not opted in to EST access');
    scheduler.configure('audit', 'daily', { fullAudit: true });
    assert.equal(JSON.parse(fs.readFileSync(filePath, 'utf8')).audit.fullAudit, true);
    scheduler.configure('audit', 'off', { fullAudit: true });
    assert.equal(scheduler.state.audit.fullAudit, false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }

  const coordinator = new OperationCoordinator();
  await coordinator.run('scheduled_audit', async () => {
    await coordinator.run('step1_import', async () => {});
    assert.throws(() => coordinator.begin('backup_restore'), /Protected operation/);
    assert.throws(() => coordinator.lockForUpdate(), /Protected operation/);
    await coordinator.run('step2_bulk_run', async () => {});
  });
  assert.equal(coordinator.isActive(), false);

  // Actual renderer module, with synthetic controls and IPC; no Electron/browser.
  const elements = new Map();
  const element = (id) => {
    if (!elements.has(id)) elements.set(id, { value: '', hidden: true, disabled: false, textContent: '', listeners: {}, addEventListener(name, fn) { this.listeners[name] = fn; } });
    return elements.get(id);
  };
  const fire = async (id, event) => { await element(id).listeners[event]?.(); for (let i = 0; i < 5; i++) await Promise.resolve(); };
  const context = createSharedContext();
  const backupCalls = [];
  let restored = 0;
  context.events.on('backup:restored', () => { restored++; });
  const api = {
    getSchedules: async () => ({ ok: true, canSchedule: true, state: { audit: { cadence: 'off' }, backup: { cadence: 'off' } }, backupRetention: 7 }),
    createBackup: async ({ password }) => { backupCalls.push(['create', password]); return { ok: true }; },
    restoreBackup: async ({ password }) => { backupCalls.push(['restore', password]); return { ok: true }; },
  };
  vm.runInNewContext(read('renderer/schedules.js'), {
    document: { getElementById: element, documentElement: { lang: 'en-CA' } },
    window: { RendererContext: context, tr: (key) => key, cpApp: api },
  });
  element('schedulePanel').open = true;
  await fire('schedulePanel', 'toggle');
  assert.equal(element('backupCadence').value, 'off');
  assert.equal(element('manualBackupCreate').disabled, false);
  assert.equal(element('manualBackupRestore').disabled, false);
  await fire('manualBackupCreate', 'click');
  element('manualBackupPassword').value = 'synthetic-secret';
  element('manualBackupConfirm').value = 'different-secret';
  await fire('manualBackupSubmit', 'click');
  assert.equal(backupCalls.length, 0);
  assert.equal(element('manualBackupPassword').value, '');
  assert.equal(element('manualBackupConfirm').value, '');
  element('manualBackupPassword').value = 'synthetic-secret';
  element('manualBackupConfirm').value = 'synthetic-secret';
  await fire('manualBackupSubmit', 'click');
  assert.deepEqual(backupCalls, [['create', 'synthetic-secret']]);
  assert.equal(element('manualBackupFields').hidden, true);
  await fire('manualBackupRestore', 'click');
  assert.equal(element('manualBackupConfirmField').hidden, true);
  element('manualBackupPassword').value = 'restore-secret';
  await fire('manualBackupSubmit', 'click');
  assert.deepEqual(backupCalls[1], ['restore', 'restore-secret']);
  assert.equal(restored, 1);
  context.events.emit('config:loaded', { isolatedTestMode: true });
  assert.equal(element('manualBackupCreate').disabled, true);
  assert.equal(element('manualBackupRestore').disabled, true);
  await fire('manualBackupCreate', 'click');
  assert.equal(element('manualBackupFields').hidden, true);
  // Guard integration boundaries in main and renderer.
  const mainSource = read('main.js');
  assert.match(mainSource, /importShipments: \(\) => runEstHistory\(null, [^\n]+, true\)/);
  assert.match(mainSource, /trackShipments: \(\) => runTracking\(null, [^\n]+, true\)/);
  assert.match(read('main/schedules.js'), /fullAudit !== true/);
  assert.match(read('renderer.js'), /if \(!payload\.scheduledAudit\) window\.setTimeout\(\(\) => startTrackingOnly\(\), 0\)/);
  assert.match(mainSource, /operationToken = operationCoordinator\.begin\('backup_restore'\);\s*const result = await dialog\.showOpenDialog/);
  assert.match(mainSource, /if \(confirmation\.response !== 1\) return \{ ok: false, canceled: true \}/);
  console.log('Full audit ordering, failure/stop/checkpoint guards, schedule opt-in, operation locks and manual backup UI tests passed.');
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
