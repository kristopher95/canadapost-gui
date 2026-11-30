'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const context = window.RendererContext;
  const tr = (key) => window.tr(key);
  let isolated = context.state.isolatedTestMode === true;
  let available = false;
  let busy = false;
  let saved = null;
  let manualMode = '';
  function clearManualFields() {
    $('manualBackupPassword').value = '';
    $('manualBackupConfirm').value = '';
  }
  function closeManual() {
    manualMode = '';
    clearManualFields();
    $('manualBackupFields').hidden = true;
  }
  function showManual(mode) {
    if (busy || isolated || !available) return;
    closeManual();
    manualMode = mode;
    $('manualBackupStatus').textContent = '';
    $('manualBackupFields').hidden = false;
    renderManual();
    $('manualBackupPassword').focus?.();
  }
  function renderManual() {
    if (!manualMode) return;
    const creating = manualMode === 'create';
    $('manualBackupConfirmField').hidden = !creating;
    $('manualBackupConfirm').disabled = busy || !creating;
    $('manualBackupHelp').textContent = tr(creating ? 'backup.createMessage' : 'backup.unlockMessage');
    $('manualBackupSubmit').textContent = tr(creating ? 'backup.createNow' : 'backup.restoreNow');
  }
  $('manualBackupCreate').addEventListener('click', () => showManual('create'));
  $('manualBackupRestore').addEventListener('click', () => showManual('restore'));
  $('manualBackupCancel').addEventListener('click', closeManual);
  $('manualBackupSubmit').addEventListener('click', async () => {
    if (busy || isolated || !available || !manualMode) return;
    const creating = manualMode === 'create';
    const password = $('manualBackupPassword').value;
    const confirmation = $('manualBackupConfirm').value;
    clearManualFields();
    if (creating && password.length < 12) {
      $('manualBackupStatus').textContent = tr('backup.tooShort');
      return;
    }
    if (creating && password !== confirmation) {
      $('manualBackupStatus').textContent = tr('backup.mismatch');
      return;
    }
    closeManual();
    busy = true;
    updateControls();
    $('manualBackupStatus').textContent = tr('backup.working');
    try {
      const result = await (creating ? window.cpApp.createBackup({ password }) : window.cpApp.restoreBackup({ password }));
      if (result.ok) {
        $('manualBackupStatus').textContent = creating ? tr('backup.createdSimple') : tr('backup.restoredSimple');
        if (!creating) context.events.emit('backup:restored');
      } else {
        $('manualBackupStatus').textContent = result.canceled ? '' : result.passwordRequired ? tr('backup.unlockMessage') : result.error || tr(creating ? 'backup.createFailed' : 'backup.restoreFailed');
      }
    } catch (_) {
      $('manualBackupStatus').textContent = tr(creating ? 'backup.createFailed' : 'backup.restoreFailed');
    } finally {
      busy = false;
      updateControls();
    }
  });
  function updateControls() {
    const enabled = $('backupCadence').value !== 'off';
    $('backupScheduleOptions').hidden = !enabled;
    for (const name of ['audit', 'backup']) {
      $(`${name}Cadence`).disabled = busy || !available || isolated;
      $(`${name}ScheduleSave`).disabled = busy || !available || isolated;
      $(`${name}ScheduleStatus`).hidden = $(`${name}Cadence`).value === 'off';
    }
    for (const id of [
      'scheduledBackupPassword',
      'backupRetention',
      'backupChooseDestination',
    ])
      $(id).disabled = !enabled || busy || !available || isolated;
    if (!enabled) $('scheduledBackupPassword').value = '';
    for (const id of ['manualBackupCreate', 'manualBackupRestore', 'manualBackupSubmit', 'manualBackupCancel', 'manualBackupPassword']) $(id).disabled = busy || !available || isolated;
    if (isolated || !available) closeManual();
    renderManual();
    if (isolated)
      $('scheduleStatus').textContent = tr('product.SCHEDULE_ISOLATED');
  }
  function renderStatus() {
    if (!saved) return;
    const date = (value) =>
      value
        ? new Date(value).toLocaleString(
            document.documentElement.lang || 'en-CA',
          )
        : tr('common.unavailable');
    for (const name of ['audit', 'backup']) {
      const task = saved.state[name] || {};
      $(`${name}ScheduleStatus`).textContent = [
        `${tr('schedule.last')}: ${date(task.lastRun)}`,
        `${tr('schedule.next')}: ${date(task.nextRun)}`,
        name === 'audit' && task.cadence && task.cadence !== 'off' && task.fullAudit !== true ? tr('product.SCHEDULE_AUDIT_REAUTHORIZE') : '',
        task.error ? tr(`product.${task.error}`) : '',
      ]
        .filter(Boolean)
        .join(' · ');
    }
    $('backupDestination').textContent =
      saved.backupDestination || tr('schedule.destinationHelp');
    $('backupUnlockStatus').textContent = tr(
      saved.backupUnlocked ? 'schedule.unlocked' : 'schedule.locked',
    );
  }
  async function refresh() {
    busy = true;
    updateControls();
    try {
      const result = await window.cpApp.getSchedules();
      available = result.ok && result.canSchedule === true;
      if (!result.ok) {
        $('scheduleStatus').textContent = result.error;
        return;
      }
      saved = result;
      for (const name of ['audit', 'backup'])
        $(`${name}Cadence`).value = result.state[name]?.cadence || 'off';
      $('backupRetention').value = String(result.backupRetention);
      $('backupChooseDestination').checked = false;
      $('scheduleStatus').textContent = '';
      renderStatus();
    } catch (_) {
      available = false;
      $('scheduleStatus').textContent = tr('schedule.loadFailed');
    } finally {
      busy = false;
      updateControls();
    }
  }
  $('schedulePanel').addEventListener('toggle', () => {
    if ($('schedulePanel').open) refresh();
    else closeManual();
  });
  for (const name of ['audit', 'backup']) {
    $(`${name}Cadence`).addEventListener('change', updateControls);
    $(`${name}ScheduleSave`).addEventListener('click', async () => {
      if (busy || !available || isolated) return;
      const input = { name, cadence: $(`${name}Cadence`).value };
      if (name === 'backup' && input.cadence !== 'off')
        Object.assign(input, {
          retention: Number($('backupRetention').value),
          password: $('scheduledBackupPassword').value,
          chooseDestination: $('backupChooseDestination').checked,
        });
      // No browser storage: clear the field immediately, including canceled or failed saves.
      if (name === 'backup') $('scheduledBackupPassword').value = '';
      busy = true;
      updateControls();
      try {
        const result = await window.cpApp.saveSchedule(input);
        if (!result.ok)
          $('scheduleStatus').textContent = result.canceled ? '' : result.error;
        else {
          await refresh();
          $('scheduleStatus').textContent = tr('schedule.saved');
        }
      } catch (_) {
        $('scheduleStatus').textContent = tr('schedule.saveFailed');
      } finally {
        delete input.password;
        busy = false;
        updateControls();
      }
    });
  }
  context.events.on('config:loaded', (config) => {
    isolated = config.isolatedTestMode === true;
    updateControls();
  });
  context.events.on('locale:changed', () => {
    renderStatus();
    updateControls();
  });
  updateControls();
})();
