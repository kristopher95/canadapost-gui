'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const context = window.RendererContext;
  const tr = (key) => window.tr(key);
  let isolated = context.state.isolatedTestMode === true;
  let available = false;
  let busy = false;
  let saved = null;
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
