'use strict';

const claimDb = require('./claim-database');
const { validateCustomerNumber } = require('./input-validation');
const KEY = 'business_profile_v1';
function accountNumber(value) {
  const result = validateCustomerNumber(value);
  if (!result.valid || !result.normalized)
    throw new Error('PROFILE_ACCOUNT_REQUIRED');
  return result.normalized.padStart(10, '0');
}
function readIdentity(dbPath) {
  return claimDb.withDatabase(dbPath, (db) => {
    const row = db
      .prepare('SELECT value FROM app_metadata WHERE key = ?')
      .get(KEY);
    return row ? JSON.parse(row.value) : null;
  });
}
function assertIdentity(dbPath, config = {}) {
  const identity = readIdentity(dbPath);
  if (!identity) throw new Error('PROFILE_VERIFICATION_REQUIRED');
  if (
    identity.customerNumber !== accountNumber(config.estCustomerNumber) ||
    (config.historyCustomerNumber &&
      identity.customerNumber !==
        accountNumber(config.historyCustomerNumber)) ||
    identity.username !== String(config.webUsername || '').trim()
  )
    throw new Error('PROFILE_ACCOUNT_MISMATCH');
  return identity;
}
function bindIdentity(dbPath, config, confirmed) {
  const existing = readIdentity(dbPath);
  if (existing) return assertIdentity(dbPath, config);
  if (confirmed !== true) throw new Error('PROFILE_VERIFICATION_REQUIRED');
  const identity = {
    version: 1,
    customerNumber: accountNumber(config.estCustomerNumber),
    username: String(config.webUsername || '').trim(),
    verifiedAt: new Date().toISOString(),
  };
  if (!identity.username) throw new Error('PROFILE_ACCOUNT_REQUIRED');
  if (
    config.historyCustomerNumber &&
    accountNumber(config.historyCustomerNumber) !== identity.customerNumber
  )
    throw new Error('PROFILE_ACCOUNT_MISMATCH');
  claimDb.withDatabase(dbPath, (db) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        'INSERT INTO app_metadata (key, value, updated_at) VALUES (?, ?, ?)',
      ).run(KEY, JSON.stringify(identity), identity.verifiedAt);
      db.prepare(
        "INSERT INTO audit_events (event_type, entity_type, detail_json, created_at) VALUES ('profile_verified', 'profile', ?, ?)",
      ).run(
        JSON.stringify({ legacyRecordsExplicitlyVerified: true }),
        identity.verifiedAt,
      );
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  });
  return identity;
}
function assertRestoreIdentity(currentPath, restoredPath) {
  const current = readIdentity(currentPath);
  const restored = readIdentity(restoredPath);
  // Unbound historical backups require a separate profile and deliberate verification.
  if (
    current &&
    (!restored ||
      current.customerNumber !== restored.customerNumber ||
      current.username !== restored.username)
  ) {
    throw new Error('PROFILE_RESTORE_MISMATCH');
  }
  if (!current && restored)
    throw new Error('PROFILE_RESTORE_VERIFICATION_REQUIRED');
}
module.exports = {
  accountNumber,
  readIdentity,
  assertIdentity,
  bindIdentity,
  assertRestoreIdentity,
};
