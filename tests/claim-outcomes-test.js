'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const db = require('../lib/claim-database');
const profile = require('../lib/account-profile');
const { classifyEligibility } = require('../lib/policy-engine');
const outcomes = require('../lib/claim-outcomes');
const reports = require('../lib/financial-report');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cpcr-finance-'));
try {
  const file = path.join(root, 'app.sqlite');
  const config = { estCustomerNumber: '1234567', webUsername: 'synthetic' };
  profile.bindIdentity(file, config, true);
  const input = {
    trackingNumber: 'SYN-LATE',
    expectedDeliveryDate: '2026-06-01',
    originalExpectedDeliveryDate: '2026-06-01',
    actualDeliveryDate: '2026-06-02',
  };
  db.recordClassification(
    file,
    input.trackingNumber,
    classifyEligibility(input),
    input,
  );
  const attempt = db.beginClaimAttempt(file, {
    trackingNumber: input.trackingNumber,
  });
  db.completeClaimAttempt(file, attempt, {
    status: 'submitted',
    confirmationNumber: 'CONF-SYN',
  });
  assert.equal(outcomes.financialSummary(file, config).counts.pending, 1);
  assert.equal(outcomes.financialSummary(file, config).approvalRate, null);
  assert.deepEqual(outcomes.financialSummary(file, config).totals, []);
  const entry = {
    trackingNumber: input.trackingNumber,
    confirmationNumber: 'CONF-SYN',
    outcome: 'payment_issued',
    amount: '12.34',
    currency: 'CAD',
    paymentReference: 'PAY-SYN',
    effectiveAt: '2026-06-20',
    note: 'Synthetic payment evidence',
    verified: true,
  };
  assert.throws(
    () => outcomes.recordOutcome(file, config, { ...entry, verified: false }),
    /VERIFICATION/,
  );
  assert.throws(
    () =>
      outcomes.recordOutcome(file, config, {
        ...entry,
        confirmationNumber: 'unrelated',
      }),
    /MATCH/,
  );
  assert.throws(
    () =>
      outcomes.recordOutcome(
        file,
        { ...config, estCustomerNumber: '7654321' },
        entry,
      ),
    /MISMATCH/,
  );
  outcomes.recordOutcome(file, config, entry);
  assert.equal(outcomes.recordOutcome(file, config, entry).duplicate, true);
  assert.throws(
    () => outcomes.recordOutcome(file, config, { ...entry, amount: '99.99' }),
    /CONFLICT/,
  );
  outcomes.recordOutcome(file, config, {
    ...entry,
    outcome: 'payment_received',
    effectiveAt: '2026-07-01',
  });
  const report = outcomes.financialSummary(file, config);
  assert.equal(report.totals[0].issuedMinor, 1234);
  assert.equal(report.totals[0].receivedMinor, 1234);
  assert.equal(report.counts.payment_received, 1);
  assert.equal(report.approvalRate, 1);
  assert.equal(report.monthly.length, 2);
  assert.throws(() => outcomes.minorUnits('1e3'), /INVALID/);
  assert.throws(() => outcomes.minorUnits('1.001'), /INVALID/);
  assert.equal(outcomes.minorUnits(''), null);
  assert.match(reports.exportHtml(report), /<!doctype html>/);
  const hostile = {
    ...report,
    account: '=HYPERLINK("bad")',
    events: [
      { ...report.events[0], evidence_note: '<script>alert(1)</script>' },
    ],
  };
  assert.match(reports.exportCsv(hostile), /'=HYPERLINK/);
  assert(!reports.exportHtml(hostile).includes('<script>'));
  console.log(
    'Financial outcomes, missing amounts, account matching, deduplication, monthly reports and safe exports passed.',
  );
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
