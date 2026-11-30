'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { unzipSync } = require('fflate');
const backup = require('./encrypted-backup');
const claimDb = require('./claim-database');
async function scheduledBackup(options) {
  const { destinationDirectory, retention, password, account } = options;
  if (typeof password !== 'string' || password.length < 12)
    throw new Error('BACKUP_UNLOCK_REQUIRED');
  if (!Number.isInteger(retention) || retention < 1 || retention > 365)
    throw new Error('BACKUP_RETENTION_INVALID');
  if (
    !path.isAbsolute(destinationDirectory) ||
    destinationDirectory.startsWith('\\\\') ||
    !fs.statSync(destinationDirectory).isDirectory() ||
    fs.lstatSync(destinationDirectory).isSymbolicLink()
  )
    throw new Error('BACKUP_DESTINATION_INVALID');
  const prefix = `cpcr-${crypto.createHash('sha256').update(account).digest('hex').slice(0, 16)}-`;
  const destination = path.join(
    destinationDirectory,
    `${prefix}${new Date().toISOString().replace(/[:.]/g, '-')}.cpcrbackup`,
  );
  await backup.createEncryptedBackup({ ...options, destination });
  const decoded = backup.decodeEncryptedBuffer(
    fs.readFileSync(destination),
    password,
  );
  const verifyPath = path.join(
    options.tempDirectory,
    `verify-${crypto.randomUUID()}.sqlite`,
  );
  try {
    const entries = unzipSync(decoded.plaintext);
    if (!entries['database/app.sqlite'])
      throw new Error('BACKUP_INTEGRITY_FAILED');
    fs.writeFileSync(verifyPath, entries['database/app.sqlite'], {
      mode: 0o600,
    });
    if (!claimDb.integrityCheck(verifyPath).ok)
      throw new Error('BACKUP_INTEGRITY_FAILED');
  } finally {
    decoded.plaintext.fill(0);
    for (const suffix of ['', '-wal', '-shm'])
      fs.rmSync(`${verifyPath}${suffix}`, { force: true });
  }
  // Delete only this profile's managed files, after successful integrity verification.
  const files = fs
    .readdirSync(destinationDirectory)
    .filter(
      (name) =>
        name.startsWith(prefix) &&
        /^cpcr-[a-f0-9]{16}-[0-9TZ.-]+\.cpcrbackup$/.test(name),
    )
    .filter((name) =>
      fs.lstatSync(path.join(destinationDirectory, name)).isFile(),
    )
    .sort()
    .reverse();
  for (const name of files.slice(retention))
    fs.unlinkSync(path.join(destinationDirectory, name));
  return destination;
}
module.exports = { scheduledBackup };
