'use strict';
const assert = require('assert');
const crypto = require('crypto');
const {
  verifyReleaseSignature,
  signingBytes,
} = require('../lib/release-signatures');
// Ephemeral test keys exist only in memory and are never production trust anchors.
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const expected = {
  version: '0.5.0',
  file: 'synthetic.AppImage',
  bytes: 123,
  sha256: 'a'.repeat(64),
  platform: 'linux',
  arch: 'x64',
};
const key = {
  id: 'synthetic',
  publicKey: publicKey.export({ type: 'spki', format: 'pem' }),
  validFrom: '2026-01-01',
  validThrough: '2027-01-01',
};
const ring = { mode: 'required', keys: [key] };
const manifest = {
  format: 'cpcr-release-v1',
  repository: 'taadaa95/canadapost-claim-runner-releases',
  version: expected.version,
  issuedAt: '2026-06-01',
  expiresAt: '2026-07-01',
  artifacts: [expected],
};
const envelope = {
  manifest,
  signatures: [
    {
      keyId: key.id,
      signature: crypto
        .sign(null, signingBytes(manifest), privateKey)
        .toString('base64'),
    },
  ],
};
const now = new Date('2026-06-10');
assert(verifyReleaseSignature(envelope, expected, ring, now).verified);
assert.throws(
  () => verifyReleaseSignature(null, expected, ring, now),
  /required/,
);
assert.throws(
  () =>
    verifyReleaseSignature(
      envelope,
      { ...expected, sha256: 'b'.repeat(64) },
      ring,
      now,
    ),
  /identity/,
);
assert.throws(
  () =>
    verifyReleaseSignature(
      envelope,
      expected,
      { ...ring, keys: [{ ...key, revoked: true }] },
      now,
    ),
  /unauthorized/,
);
assert.throws(
  () =>
    verifyReleaseSignature(envelope, expected, ring, new Date('2026-07-02')),
  /expired/,
);
assert.throws(
  () =>
    verifyReleaseSignature(
      { ...envelope, manifest: { ...manifest, expiresAt: '2026-12-01' } },
      expected,
      ring,
      now,
    ),
  /tampered/,
);
assert.throws(
  () =>
    verifyReleaseSignature(
      envelope,
      { ...expected, version: '0.6.0' },
      ring,
      now,
    ),
  /identity/,
);
assert(
  !verifyReleaseSignature(null, expected, { mode: 'legacy', keys: [] }, now)
    .verified,
);
assert.throws(
  () =>
    verifyReleaseSignature(
      null,
      expected,
      { mode: 'legacy', requiredFromVersion: '0.5.0', keys: [] },
      now,
    ),
  /required/,
);
console.log(
  'Independent release signatures: integrity, authorization, expiry, revocation, version binding and migration passed.',
);

const { signEnvelope } = require('../scripts/sign-release-manifest');
const secondKey = crypto.generateKeyPairSync('ed25519');
const rotatedKey = {
  ...key,
  id: 'next-synthetic',
  publicKey: secondKey.publicKey.export({ type: 'spki', format: 'pem' }),
};
const dual = signEnvelope(envelope, rotatedKey.id, secondKey.privateKey);
assert(
  verifyReleaseSignature(
    dual,
    expected,
    { mode: 'required', keys: [{ ...key, revoked: true }, rotatedKey] },
    now,
  ).verified,
);
assert(verifyReleaseSignature(dual, expected, ring, now).verified);
const universal = {
  ...manifest,
  artifacts: [{ ...expected, platform: 'darwin', arch: 'universal' }],
};
const universalSigned = signEnvelope(universal, key.id, privateKey);
for (const arch of ['arm64', 'x64'])
  assert(
    verifyReleaseSignature(
      universalSigned,
      { ...expected, platform: 'darwin', arch },
      ring,
      now,
    ).verified,
  );
assert.throws(
  () =>
    verifyReleaseSignature(
      universalSigned,
      { ...expected, platform: 'linux', arch: 'x64' },
      ring,
      now,
    ),
  /identity/,
);
