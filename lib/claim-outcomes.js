'use strict';

const claimDb = require('./claim-database');
const profile = require('./account-profile');
const { sha256Canonical } = require('./canonical-json');
const { normalizeDate } = require('./business-calendar');
const OUTCOMES = Object.freeze([
  'pending',
  'approved',
  'rejected',
  'closed',
  'payment_issued',
  'payment_received',
  'unknown',
]);
function minorUnits(value) {
  if (value === '' || value === null || value === undefined) return null;
  if (
    typeof value !== 'string' ||
    !/^\d{1,12}(?:\.\d{1,2})?$/.test(value.trim())
  )
    throw new Error('FINANCE_AMOUNT_INVALID');
  const [whole, fraction = ''] = value.trim().split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(amount)) throw new Error('FINANCE_AMOUNT_INVALID');
  return amount;
}
function recordOutcome(dbPath, config, input) {
  const identity = profile.assertIdentity(dbPath, config);
  if (input.verified !== true || String(input.note || '').trim().length < 10)
    throw new Error('FINANCE_VERIFICATION_REQUIRED');
  if (!OUTCOMES.includes(input.outcome))
    throw new Error('FINANCE_OUTCOME_INVALID');
  const effectiveAt = normalizeDate(input.effectiveAt);
  if (
    !effectiveAt ||
    effectiveAt !== input.effectiveAt ||
    effectiveAt > new Date().toISOString().slice(0, 10)
  )
    throw new Error('FINANCE_DATE_INVALID');
  const amount = minorUnits(input.amount);
  const currency = String(input.currency || '')
    .trim()
    .toUpperCase();
  const payment = input.outcome.startsWith('payment_');
  const reference = String(input.paymentReference || '').trim();
  if (payment && !reference)
    throw new Error('FINANCE_PAYMENT_REFERENCE_REQUIRED');
  if (amount !== null && (!payment || !['CAD', 'USD'].includes(currency)))
    throw new Error('FINANCE_CURRENCY_REQUIRED');
  return claimDb.withDatabase(dbPath, (db) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const tracking = String(input.trackingNumber || '')
        .trim()
        .toUpperCase();
      const confirmation = String(input.confirmationNumber || '').trim();
      const rows = db
        .prepare(
          `SELECT s.id, ca.id AS attempt_id FROM shipments s JOIN claim_attempts ca ON ca.shipment_id = s.id
        WHERE s.tracking_number = ? AND ca.dry_run = 0 AND ca.status IN ('submitted','submitted_manual','already_submitted')
        AND ca.confirmation_number = ?
        AND EXISTS (SELECT 1 FROM classification_records cr WHERE cr.shipment_id = s.id AND cr.classification = 'LATE_CANDIDATE')`,
        )
        .all(tracking, confirmation);
      if (!tracking || !confirmation || rows.length !== 1)
        throw new Error('FINANCE_MATCH_REVIEW_REQUIRED');
      const shipmentId = rows[0].id;
      const body = {
        shipmentId,
        attemptId: rows[0].attempt_id,
        confirmation,
        account: identity.customerNumber,
        outcome: input.outcome,
        amount,
        currency: amount === null ? '' : currency,
        reference,
        effectiveAt,
        note: String(input.note).trim().slice(0, 4096),
        source: 'manual',
      };
      const key = sha256Canonical(body);
      const duplicate = db
        .prepare('SELECT id FROM claim_outcomes WHERE evidence_key = ?')
        .get(key);
      if (duplicate) {
        db.exec('COMMIT');
        return { id: duplicate.id, duplicate: true };
      }
      if (payment) {
        const existing = db
          .prepare(
            "SELECT * FROM claim_outcomes WHERE account_number = ? AND payment_reference = ? AND outcome LIKE 'payment_%'",
          )
          .all(identity.customerNumber, reference);
        for (const row of existing) {
          if (
            row.shipment_id !== shipmentId ||
            (row.amount_minor !== null &&
              amount !== null &&
              (row.amount_minor !== amount || row.currency !== currency))
          )
            throw new Error('FINANCE_PAYMENT_CONFLICT');
          if (row.outcome === input.outcome)
            throw new Error('FINANCE_PAYMENT_ALREADY_RECORDED');
        }
      }
      const result = db
        .prepare(
          `INSERT INTO claim_outcomes (shipment_id, attempt_id, confirmation_number, account_number, outcome, amount_minor, currency,
        payment_reference, evidence_note, source, effective_at, evidence_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          shipmentId,
          body.attemptId,
          confirmation,
          identity.customerNumber,
          input.outcome,
          amount,
          body.currency,
          reference,
          body.note,
          'manual',
          effectiveAt,
          key,
          new Date().toISOString(),
        );
      db.exec('COMMIT');
      return { id: Number(result.lastInsertRowid), duplicate: false };
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  });
}
function financialSummary(dbPath, config, range = {}) {
  const identity = profile.assertIdentity(dbPath, config);
  const from = range.from || '0001-01-01';
  const through = range.through || new Date().toISOString().slice(0, 10);
  if (!normalizeDate(from) || !normalizeDate(through) || from > through)
    throw new Error('FINANCE_DATE_INVALID');
  return claimDb.withDatabase(dbPath, (db) => {
    const claims = db
      .prepare(
        `SELECT s.id, s.tracking_number, MIN(substr(ca.started_at,1,10)) AS submitted_at
      FROM shipments s JOIN claim_attempts ca ON ca.shipment_id = s.id
      WHERE ca.dry_run = 0 AND (ca.status IN ('submitted','submitted_manual') OR
        (ca.status = 'already_submitted' AND EXISTS (SELECT 1 FROM claim_outcomes co WHERE co.attempt_id=ca.id)))
      AND EXISTS (SELECT 1 FROM classification_records cr WHERE cr.shipment_id = s.id AND cr.classification = 'LATE_CANDIDATE')
      GROUP BY s.id`,
      )
      .all();
    const events = db
      .prepare(
        'SELECT * FROM claim_outcomes WHERE account_number = ? AND effective_at <= ? ORDER BY effective_at, id',
      )
      .all(identity.customerNumber, through);
    const latest = new Map(events.map((event) => [event.shipment_id, event]));
    const counts = Object.fromEntries(OUTCOMES.map((status) => [status, 0]));
    for (const claim of claims.filter(
      (row) => row.submitted_at >= from && row.submitted_at <= through,
    ))
      counts[latest.get(claim.id)?.outcome || 'pending'] += 1;
    const approved =
      counts.approved + counts.payment_issued + counts.payment_received;
    const monthly = new Map();
    const totals = new Map();
    for (const event of events.filter(
      (row) => row.effective_at >= from && row.outcome.startsWith('payment_'),
    )) {
      const currency = event.currency || 'unknown';
      const month = event.effective_at.slice(0, 7);
      for (const [map, key] of [
        [totals, currency],
        [monthly, `${month}|${currency}`],
      ]) {
        const entry = map.get(key) || {
          month,
          currency,
          issuedMinor: null,
          receivedMinor: null,
          unknownAmounts: 0,
        };
        const field =
          event.outcome === 'payment_issued' ? 'issuedMinor' : 'receivedMinor';
        if (event.amount_minor === null) entry.unknownAmounts += 1;
        else {
          const sum = (entry[field] ?? 0) + event.amount_minor;
          if (!Number.isSafeInteger(sum))
            throw new Error('FINANCE_AMOUNT_INVALID');
          entry[field] = sum;
        }
        map.set(key, entry);
      }
    }
    const audits = db
      .prepare(
        "SELECT COUNT(*) AS runs, COALESCE(SUM(total_items),0) AS checked FROM runs WHERE run_type IN ('tracking','full') AND status = 'complete' AND promoted_at IS NOT NULL AND substr(completed_at,1,10) BETWEEN ? AND ?",
      )
      .get(from, through);
    return {
      account: identity.customerNumber,
      from,
      through,
      counts,
      approvalRate:
        approved + counts.rejected
          ? approved / (approved + counts.rejected)
          : null,
      totals: [...totals.values()].map(({ month: _month, ...row }) => row),
      monthly: [...monthly.values()].sort((a, b) =>
        a.month.localeCompare(b.month),
      ),
      submitted: claims.filter(
        (row) => row.submitted_at >= from && row.submitted_at <= through,
      ).length,
      resolved: new Set(
        events
          .filter(
            (row) =>
              row.effective_at >= from &&
              [
                'approved',
                'rejected',
                'closed',
                'payment_issued',
                'payment_received',
              ].includes(row.outcome),
          )
          .map((row) => row.shipment_id),
      ).size,
      audits: { runs: Number(audits.runs), checked: Number(audits.checked) },
      events: events
        .filter((row) => row.effective_at >= from)
        .map((row) => ({
          ...row,
          trackingNumber:
            claims.find((claim) => claim.id === row.shipment_id)
              ?.tracking_number || '',
        })),
    };
  });
}
module.exports = { OUTCOMES, minorUnits, recordOutcome, financialSummary };
