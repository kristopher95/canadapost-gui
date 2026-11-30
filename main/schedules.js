'use strict';
const path = require('path');
const fs = require('fs');
const { LocalScheduler } = require('../lib/local-scheduler');
const { scheduledBackup } = require('../lib/scheduled-backup');
const profile = require('../lib/account-profile');
function registerSchedules(context) {
  const {
    register,
    root,
    dbPath,
    dataDir,
    readConfig,
    coordinator,
    dialog,
    windowProvider,
    runAudit,
    ready,
    isolated,
    tr,
  } = context;
  let password = '';
  let scheduler;
  const settingsPath = path.join(root, 'backup-schedule.json');
  let settings = {};
  let loadError = '';
  try {
    settings = fs.existsSync(settingsPath)
      ? JSON.parse(fs.readFileSync(settingsPath, 'utf8'))
      : {};
  } catch (_) {
    loadError = 'SCHEDULE_INVALID';
  }
  const getScheduler = () => {
    if (loadError) throw new Error(loadError);
    if (!ready()) throw new Error('SCHEDULE_NOT_READY');
    if (!scheduler)
      scheduler = new LocalScheduler({
        filePath: path.join(root, 'schedules.json'),
        isBusy: () => coordinator.isActive(),
        tasks: {
          audit: async () => {
            if (getScheduler().state.audit?.fullAudit !== true)
              throw new Error('SCHEDULE_AUDIT_REAUTHORIZE');
            profile.assertIdentity(dbPath, readConfig());
            const result = await coordinator.run('scheduled_audit', runAudit);
            if (!result.ok)
              throw new Error(result.error || 'SCHEDULE_AUDIT_FAILED');
          },
          backup: async () => {
            const identity = profile.assertIdentity(dbPath, readConfig());
            await coordinator.run('backup_creation', () =>
              scheduledBackup({
                dbPath,
                dataDir,
                config: readConfig(),
                destinationDirectory: settings.directory,
                retention: settings.retention,
                password,
                account: identity.customerNumber,
                appVersion: require('../package.json').version,
                tempDirectory: path.join(root, 'tmp', 'scheduled-backup'),
              }),
            );
          },
        },
      });
    return scheduler;
  };
  const safe =
    (fn) =>
    async (_event, payload = {}) => {
      try {
        return await fn(payload);
      } catch (error) {
        return {
          ok: false,
          error: tr(`product.${error.message}`, {}, error.message),
        };
      }
    };
  register(
    'schedules:get',
    safe(() => ({
      ok: true,
      state: getScheduler().state,
      backupDestination: settings.directory || '',
      backupUnlocked: Boolean(password),
      backupRetention: settings.retention || 7,
      canSchedule: !isolated,
    })),
  );
  register(
    'schedules:save',
    safe((input) =>
      coordinator.run('authoritative_data_mutation', async () => {
        if (
          !['audit', 'backup'].includes(input.name) ||
          !['off', 'daily', 'weekly'].includes(input.cadence)
        )
          throw new Error('SCHEDULE_INVALID');
        if (isolated) throw new Error('SCHEDULE_ISOLATED');
        profile.assertIdentity(dbPath, readConfig());
        if (input.name === 'backup' && input.cadence !== 'off') {
          const retention = Number(input.retention);
          if (!Number.isInteger(retention) || retention < 1 || retention > 365)
            throw new Error('BACKUP_RETENTION_INVALID');
          if (
            typeof input.password !== 'string' ||
            input.password.length < 12 ||
            input.password.length > 1024
          )
            throw new Error('BACKUP_UNLOCK_REQUIRED');
          if (!settings.directory || input.chooseDestination === true) {
            const choice = await dialog.showOpenDialog(windowProvider(), {
              properties: ['openDirectory', 'createDirectory'],
            });
            if (choice.canceled || !choice.filePaths[0])
              return { ok: false, canceled: true };
            settings.directory = fs.realpathSync(choice.filePaths[0]);
          }
          settings.retention = retention;
          password = input.password;
          fs.writeFileSync(settingsPath, JSON.stringify(settings), {
            mode: 0o600,
          });
        }
        if (input.name === 'backup' && input.cadence === 'off') password = '';
        getScheduler().configure(input.name, input.cadence, {
          fullAudit: input.name === 'audit' && input.cadence !== 'off',
        });
        return { ok: true };
      }),
    ),
  );
  const timer = setInterval(() => {
    if (isolated || !ready() || loadError) return;
    try {
      getScheduler()
        .tick()
        .catch(() => {
          loadError = 'SCHEDULE_INVALID';
        });
    } catch (_) {
      loadError = 'SCHEDULE_INVALID';
    }
  }, 30000);
  timer.unref();
  return {
    stop: () => {
      clearInterval(timer);
      password = '';
    },
  };
}
module.exports = { registerSchedules };
