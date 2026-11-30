'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { LocalScheduler, INTERVALS } = require('../lib/local-scheduler');
const { scheduledBackup } = require('../lib/scheduled-backup');
const backup = require('../lib/encrypted-backup');
const profile = require('../lib/account-profile');
const db = require('../lib/claim-database');
(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cpcr-schedules-'));
  try {
    let now = Date.parse('2026-06-01'),
      busy = false,
      calls = 0;
    const scheduler = new LocalScheduler({
      filePath: path.join(root, 'schedules.json'),
      tasks: {
        audit: async () => {
          calls++;
          await scheduler.tick();
        },
      },
      isBusy: () => busy,
      now: () => now,
    });
    await scheduler.tick();
    assert.equal(calls, 0, 'disabled by default');
    scheduler.configure('audit', 'daily');
    now += INTERVALS.daily;
    busy = true;
    await scheduler.tick();
    assert.equal(calls, 0);
    busy = false;
    await scheduler.tick();
    assert.equal(calls, 1, 'no overlap or recursive execution');
    await scheduler.tick();
    assert.equal(calls, 1);
    scheduler.tasks.audit = async () => {
      throw new Error('synthetic');
    };
    now += INTERVALS.daily;
    await scheduler.tick();
    assert.equal(scheduler.state.audit.error, 'synthetic');
    assert.throws(() => scheduler.configure('submission', 'daily'), /INVALID/);
    const config = { estCustomerNumber: '1234567', webUsername: 'synthetic' },
      file = path.join(root, 'app.sqlite');
    profile.bindIdentity(file, config, true);
    const destinationDirectory = path.join(root, 'backups');
    fs.mkdirSync(destinationDirectory);
    const tempDirectory = path.join(root, 'temp');
    const options = {
      dbPath: file,
      dataDir: root,
      config,
      account: '0001234567',
      destinationDirectory,
      retention: 1,
      password: 'synthetic-long-password',
      tempDirectory,
      appVersion: '0.4.6',
    };
    const first = await scheduledBackup(options);
    assert(backup.isEncryptedBackup(first));
    const saved = fs.readFileSync(first);
    assert.throws(
      () => backup.decodeEncryptedBuffer(saved, 'incorrect-password'),
      /authentication/,
    );
    const unrelated = path.join(destinationDirectory, 'keep-me.txt');
    fs.writeFileSync(unrelated, 'keep');
    const second = await scheduledBackup(options);
    assert(fs.existsSync(second));
    assert(fs.existsSync(unrelated));
    assert(!fs.existsSync(first));
    const restored = path.join(root, 'restored.sqlite');
    profile.bindIdentity(restored, config, true);
    const result = backup.restoreEncryptedBackup({
      source: second,
      dbPath: restored,
      dataDir: path.join(root, 'restored-data'),
      password: options.password,
      tempDirectory,
    });
    assert(result.ok);
    assert(db.integrityCheck(restored).ok);
    assert.equal(profile.readIdentity(restored).customerNumber, '0001234567');
    const wrongBusiness = path.join(root, 'wrong-business.sqlite');
    profile.bindIdentity(
      wrongBusiness,
      { estCustomerNumber: '7654321', webUsername: 'other-synthetic' },
      true,
    );
    assert.throws(
      () =>
        backup.restoreEncryptedBackup({
          source: second,
          dbPath: wrongBusiness,
          dataDir: path.join(root, 'other-data'),
          password: options.password,
          tempDirectory,
        }),
      /MISMATCH/,
    );
    assert.equal(
      profile.readIdentity(wrongBusiness).customerNumber,
      '0007654321',
      'rejected restore preserves target ownership',
    );
    await assert.rejects(
      scheduledBackup({ ...options, password: '' }),
      /UNLOCK/,
    );
    console.log(
      'Local schedules, overlap prevention, failure state, encrypted retention, integrity and restore tests passed.',
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
