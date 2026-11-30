'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const db = require('../lib/claim-database');
const profile = require('../lib/account-profile');
const { parseTrackingJson } = require('../lib/tracking-json');
const {
  buildCanonicalShipment,
  buildClassificationInput,
} = require('../lib/normalized-shipment');
const { classifyEligibility } = require('../lib/policy-engine');
const { TrackingCheckpoint } = require('../lib/tracking-checkpoint');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cpcr-correctness-'));
try {
  const dbPath = path.join(root, 'app.sqlite');
  const config = {
    estCustomerNumber: '1234567',
    webUsername: 'synthetic-business',
  };
  db.upsertShipment(dbPath, { trackingNumber: 'SYN-OLD' });
  assert.throws(
    () => profile.assertIdentity(dbPath, config),
    /VERIFICATION_REQUIRED/,
  );
  assert.throws(
    () => profile.bindIdentity(dbPath, config, false),
    /VERIFICATION_REQUIRED/,
  );
  profile.bindIdentity(dbPath, config, true);
  assert.equal(
    profile.assertIdentity(dbPath, config).customerNumber,
    '0001234567',
  );
  assert.throws(
    () =>
      profile.assertIdentity(dbPath, {
        ...config,
        estCustomerNumber: '7654321',
      }),
    /MISMATCH/,
  );
  assert.throws(
    () =>
      profile.assertIdentity(dbPath, {
        ...config,
        webUsername: 'other-business',
      }),
    /MISMATCH/,
  );
  const otherPath = path.join(root, 'other.sqlite');
  profile.bindIdentity(
    otherPath,
    { ...config, estCustomerNumber: '7654321' },
    true,
  );
  assert.throws(
    () => profile.assertRestoreIdentity(dbPath, otherPath),
    /MISMATCH/,
  );
  const payload = {
    pin: 'SYN-DELIVERED',
    activeExists: true,
    archiveExists: false,
    signatureImageExists: false,
    suppressSignature: false,
    serviceName: 'Xpresspost',
    significantEvents: [
      {
        eventIdentifier: '1496',
        eventDescription: 'Delivered',
        eventDate: '2026-06-10',
        eventTime: '10:00:00',
        eventTimeZone: 'EDT',
      },
    ],
  };
  const canonical = (dates) =>
    buildCanonicalShipment({
      detail: parseTrackingJson({ ...payload, ...dates }, payload.pin),
      row: { 'Shipment Date': '2026-06-01' },
    });
  for (const dates of [{ changedExpectedDate: '2026-06-05' }, {}]) {
    const result = classifyEligibility(
      buildClassificationInput(canonical(dates)),
    );
    assert.equal(result.classification, 'REVIEW_REQUIRED');
    assert.equal(result.originalExpectedDeliveryDate, '');
  }
  const detail = parseTrackingJson(
    { ...payload, expectedDeliveryDate: '2026-06-07' },
    payload.pin,
  );
  const conflicting = buildCanonicalShipment({
    detail,
    row: { 'Original Delivery Standard Date': '2026-06-05' },
  });
  assert.equal(conflicting.originalExpectedDelivery, '2026-06-05');
  assert.equal(
    classifyEligibility(buildClassificationInput(conflicting)).classification,
    'REVIEW_REQUIRED',
  );
  const shipment = canonical({
    expectedDeliveryDate: '2026-06-05',
    changedExpectedDate: '2026-06-12',
  });
  const input = buildClassificationInput(shipment);
  const classification = classifyEligibility(input);
  assert.equal(classification.classification, 'LATE_CANDIDATE');
  const item = {
    pin: shipment.trackingNumber,
    canonicalShipment: shipment,
    classificationInput: input,
    classification,
    rawEvents: [],
  };
  const checkpointPath = path.join(root, 'checkpoint.json');
  const binding = {
    account: '0001234567',
    rows: ['SYN-DELIVERED'],
    settings: {},
  };
  new TrackingCheckpoint(checkpointPath, binding).save(item, { passed: true });
  assert.equal(
    new TrackingCheckpoint(checkpointPath, binding).get(item.pin).item
      .classification.classification,
    'LATE_CANDIDATE',
  );
  assert.equal(
    new TrackingCheckpoint(checkpointPath, {
      ...binding,
      account: 'other',
    }).get(item.pin),
    null,
  );
  assert.equal(
    new TrackingCheckpoint(checkpointPath, {
      ...binding,
      rows: ['different'],
    }).get(item.pin),
    null,
  );
  assert.equal(
    db.currentClassification(dbPath, item.pin),
    null,
    'checkpoint work never becomes authoritative on its own',
  );
  const corrupted = JSON.parse(fs.readFileSync(checkpointPath));
  corrupted.items[item.pin].item.pin = 'tampered';
  fs.writeFileSync(checkpointPath, JSON.stringify(corrupted));
  assert.throws(
    () => new TrackingCheckpoint(checkpointPath, binding),
    /integrity/,
  );
  const preserved = buildCanonicalShipment({
    detail: parseTrackingJson(
      { ...payload, changedExpectedDate: '2026-06-12' },
      payload.pin,
    ),
    row: {
      'Shipment Date': '2026-06-01',
      'Original Delivery Standard Date': '2026-06-05',
    },
  });
  const preservedInput = buildClassificationInput(preserved);
  const preservedRun = db.startRun(dbPath, 'tracking');
  db.promoteTrackingBatch(
    dbPath,
    [
      {
        pin: payload.pin,
        canonicalShipment: preserved,
        classificationInput: preservedInput,
        classification: classifyEligibility(preservedInput),
        rawEvents: [],
      },
    ],
    { runId: preservedRun },
  );
  db.finishRun(dbPath, preservedRun, 'complete', { total: 1 });
  const laterRow = {
    'Tracking PIN': payload.pin,
    'Shipment Date': '2026-06-01',
  };
  assert.equal(
    require('../lib/original-standards').preserveOriginalStandards(dbPath, [
      laterRow,
    ])[0]['Original Delivery Standard Date'],
    '2026-06-05',
    'a revised-only later response cannot erase an original verified by an earlier run',
  );
  const privacy = require('../lib/privacy-deletion');
  const checkpointExtra = path.join(root, 'tracking-checkpoint.json');
  fs.writeFileSync(checkpointExtra, 'private synthetic checkpoint');
  const removal = privacy.deleteData({
    dbPath,
    scope: { trackingNumbers: ['SYN-OLD'] },
    locale: 'en-CA',
    confirmed: true,
    typedPhrase: privacy.CONFIRMATION_PHRASES['en-CA'].selected,
    ownedRoots: [root],
    extraOwnedFiles: [checkpointExtra],
    transactionRoot: path.join(root, 'privacy-tmp'),
    receiptDirectory: path.join(root, 'receipts'),
    applicationVersion: '0.4.6',
  });
  assert(removal.ok);
  assert(
    !fs.existsSync(checkpointExtra),
    'privacy deletion stages and removes checkpoints transactionally',
  );
  console.log(
    'Product correctness: original evidence, profile isolation, restore isolation and interruption checkpoints passed.',
  );
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
