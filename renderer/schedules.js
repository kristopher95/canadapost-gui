'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  async function refresh() {
    const result = await window.cpApp.getSchedules();
    const root = $('scheduleStatus');
    root.replaceChildren();
    if (!result.ok) {
      root.textContent = result.error;
      return;
    }
    for (const name of ['audit', 'backup']) {
      const task = result.state[name] || { cadence: 'off' };
      $(`${name}Cadence`).value = task.cadence;
      const p = document.createElement('p');
      p.textContent = [
        window.tr(`schedule.${name}`),
        `${window.tr('schedule.last')}: ${task.lastRun || window.tr('common.unavailable')}`,
        `${window.tr('schedule.next')}: ${task.nextRun || window.tr('common.unavailable')}`,
        task.error ? window.tr(`product.${task.error}`) : '',
      ]
        .filter(Boolean)
        .join(' · ');
      root.appendChild(p);
    }
    if (result.backupDestination) {
      const p = document.createElement('p');
      p.textContent = result.backupDestination;
      root.appendChild(p);
    }
  }
  $('schedulePanel')?.addEventListener('toggle', () => {
    if ($('schedulePanel').open) refresh();
  });
  for (const name of ['audit', 'backup'])
    $(`${name}ScheduleSave`)?.addEventListener('click', async () => {
      const input = { name, cadence: $(`${name}Cadence`).value };
      if (name === 'backup')
        Object.assign(input, {
          retention: Number($('backupRetention').value),
          password: $('scheduledBackupPassword').value,
          chooseDestination: $('backupChooseDestination').checked,
        });
      const result = await window.cpApp.saveSchedule(input);
      $('scheduledBackupPassword').value = '';
      if (!result.ok && !result.canceled)
        $('scheduleStatus').textContent = result.error;
      else await refresh();
    });
})();
