'use strict';
const crypto = require('crypto');
const { canonicalize } = require('./canonical-json');
const { compareVersions } = require('./update-security');
const trust = require('../config/release-trust.json');
function signatureRequired(version, keyring = trust) {
  if (!['legacy', 'required'].includes(keyring.mode))
    throw new Error('Release trust configuration is invalid.');
  return (
    keyring.mode === 'required' ||
    Boolean(
      keyring.requiredFromVersion &&
      compareVersions(version, keyring.requiredFromVersion) >= 0,
    )
  );
}
function signingBytes(manifest) {
  return Buffer.from(`CPCR-RELEASE-V1\n${canonicalize(manifest)}`, 'utf8');
}
function verifyReleaseSignature(
  envelope,
  expected,
  keyring = trust,
  now = new Date(),
) {
  if (!envelope) {
    if (signatureRequired(expected.version, keyring))
      throw new Error('Trusted release signature is required.');
    return { verified: false, reason: 'legacy_checksum_only' };
  }
  const manifest = envelope.manifest;
  if (
    !manifest ||
    manifest.format !== 'cpcr-release-v1' ||
    manifest.repository !== 'taadaa95/canadapost-claim-runner-releases' ||
    manifest.version !== expected.version ||
    !Array.isArray(manifest.artifacts)
  )
    throw new Error('Release signature identity mismatch.');
  const artifact = manifest.artifacts.find(
    (item) => item.file === expected.file,
  );
  if (
    !artifact ||
    artifact.bytes !== expected.bytes ||
    artifact.sha256 !== expected.sha256 ||
    artifact.platform !== expected.platform ||
    !(
      artifact.arch === expected.arch ||
      (expected.platform === 'darwin' &&
        artifact.arch === 'universal' &&
        ['x64', 'arm64'].includes(expected.arch))
    )
  )
    throw new Error('Signed artifact identity mismatch.');
  const issued = Date.parse(manifest.issuedAt),
    expires = Date.parse(manifest.expiresAt),
    at = Number(now);
  if (
    !Number.isFinite(issued) ||
    !Number.isFinite(expires) ||
    issued > at ||
    expires <= at ||
    expires <= issued
  )
    throw new Error('Release signature is expired or not yet valid.');
  for (const signature of envelope.signatures || []) {
    const key = (keyring.keys || []).find(
      (item) => item.id === signature.keyId && !item.revoked,
    );
    if (
      !key ||
      !(
        Date.parse(key.validFrom) <= issued &&
        Date.parse(key.validThrough) >= expires &&
        Date.parse(key.validThrough) > at
      )
    )
      continue;
    const publicKey = crypto.createPublicKey(key.publicKey);
    if (publicKey.asymmetricKeyType !== 'ed25519')
      throw new Error('Release signing key must use Ed25519.');
    if (
      typeof signature.signature !== 'string' ||
      !/^[A-Za-z0-9+/]{86}==$/.test(signature.signature)
    )
      continue;
    if (
      crypto.verify(
        null,
        signingBytes(manifest),
        publicKey,
        Buffer.from(signature.signature, 'base64'),
      )
    )
      return { verified: true, keyId: key.id };
  }
  throw new Error('Release signature is tampered, revoked or unauthorized.');
}
module.exports = { signatureRequired, signingBytes, verifyReleaseSignature };
