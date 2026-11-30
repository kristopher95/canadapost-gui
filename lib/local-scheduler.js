'use strict';
const fs = require('fs');
const INTERVALS = Object.freeze({ daily: 86400000, weekly: 604800000 });
class LocalScheduler {
  constructor({ filePath, tasks, isBusy, now = () => Date.now() }) {
    this.filePath = filePath;
    this.tasks = tasks;
    this.isBusy = isBusy;
    this.now = now;
    this.running = false;
    this.state = fs.existsSync(filePath)
      ? JSON.parse(fs.readFileSync(filePath, 'utf8'))
      : {};
    for (const [name, task] of Object.entries(this.state)) {
      if (
        !this.tasks[name] ||
        !task ||
        !['off', ...Object.keys(INTERVALS)].includes(task.cadence) ||
        (task.cadence !== 'off' && !Number.isFinite(Date.parse(task.nextRun)))
      )
        throw new Error('SCHEDULE_INVALID');
      if (task.running) {
        task.running = false;
        task.error = 'SCHEDULE_INTERRUPTED';
      }
    }
  }
  persist() {
    fs.writeFileSync(`${this.filePath}.tmp`, JSON.stringify(this.state), {
      mode: 0o600,
    });
    fs.renameSync(`${this.filePath}.tmp`, this.filePath);
  }
  configure(name, cadence, options = {}) {
    if (
      !this.tasks[name] ||
      !['off', ...Object.keys(INTERVALS)].includes(cadence)
    )
      throw new Error('SCHEDULE_INVALID');
    if (this.running) throw new Error('SCHEDULE_BUSY');
    this.state[name] = {
      ...this.state[name],
      cadence,
      ...(name === 'audit'
        ? { fullAudit: cadence !== 'off' && options.fullAudit === true }
        : {}),
      nextRun:
        cadence === 'off'
          ? null
          : new Date(this.now() + INTERVALS[cadence]).toISOString(),
      error: '',
      running: false,
    };
    this.persist();
  }
  async tick() {
    if (this.running || this.isBusy()) return;
    for (const [name, entry] of Object.entries(this.state)) {
      if (
        !INTERVALS[entry.cadence] ||
        !entry.nextRun ||
        Date.parse(entry.nextRun) > this.now()
      )
        continue;
      if (this.isBusy()) return;
      this.running = true;
      entry.running = true;
      entry.lastRun = new Date(this.now()).toISOString();
      entry.error = '';
      try {
        this.persist();
        await this.tasks[name]();
        entry.lastSuccess = new Date(this.now()).toISOString();
      } catch (error) {
        entry.error = String(
          error.code || error.message || 'SCHEDULE_FAILED',
        ).slice(0, 1000);
      } finally {
        entry.running = false;
        this.running = false;
        entry.nextRun = new Date(
          this.now() + INTERVALS[entry.cadence],
        ).toISOString();
        this.persist();
      }
    }
  }
}
async function runFullAudit({
  checkReady,
  hasCheckpoint,
  importShipments,
  trackShipments,
  stopRequested = () => false,
}) {
  const ready = await checkReady();
  if (!ready.ok) return ready;
  if (hasCheckpoint()) return { ok: false, error: 'SCHEDULE_RESUME_REQUIRED' };
  const imported = await importShipments();
  if (!imported.ok) return imported;
  if (stopRequested()) return { ok: false, error: 'SCHEDULE_AUDIT_STOPPED' };
  if (imported.empty) return { ok: true, empty: true };
  const afterImport = await checkReady();
  if (!afterImport.ok) return afterImport;
  if (stopRequested()) return { ok: false, error: 'SCHEDULE_AUDIT_STOPPED' };
  return trackShipments();
}
module.exports = { LocalScheduler, INTERVALS, runFullAudit };
