#!/usr/bin/env node
'use strict';
// Offline helper only. Publishing and key creation are deliberately separate owner actions.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  signingBytes,
  verifyReleaseSignature,
} = require('../lib/release-signatures');
function signEnvelope(input, keyId, privateKey) {
  const manifest = input.manifest || input;
  if (!keyId || privateKey.asymmetricKeyType !== 'ed25519')
    throw new Error('An identified Ed25519 signing key is required.');
  return {
    manifest,
    signatures: [
      ...(input.signatures || []).filter((entry) => entry.keyId !== keyId),
      {
        keyId,
        signature: crypto
          .sign(null, signingBytes(manifest), privateKey)
          .toString('base64'),
      },
    ],
  };
}
function main(args = process.argv.slice(2)) {
  const [inputPath, keyId, keyPath, outputPath] = args;
  if (args.length !== 4)
    throw new Error(
      'Usage: node scripts/sign-release-manifest.js manifest-or-envelope.json key-id /external/private-key.pem /external/release-signatures.json',
    );
  const repository = path.resolve(__dirname, '..');
  const absoluteKey = fs.realpathSync(keyPath);
  if (!path.relative(repository, absoluteKey).startsWith(`..${path.sep}`))
    throw new Error(
      'Private signing keys must be stored outside this repository.',
    );
  if (process.platform !== 'win32' && fs.statSync(absoluteKey).mode & 0o077)
    throw new Error('Private signing key permissions must be owner-only.');
  const keyBytes = fs.readFileSync(absoluteKey);
  let privateKey;
  try {
    privateKey = crypto.createPrivateKey({
      key: keyBytes,
      passphrase: process.env.CPCR_SIGNING_PASSPHRASE || undefined,
    });
  } finally {
    keyBytes.fill(0);
  }
  const envelope = signEnvelope(
    JSON.parse(fs.readFileSync(inputPath, 'utf8')),
    keyId,
    privateKey,
  );
  const trust = require('../config/release-trust.json');
  if (!envelope.manifest.artifacts?.length)
    throw new Error('Manifest artifacts are required.');
  for (const artifact of envelope.manifest.artifacts) {
    if (
      !/^[a-f0-9]{64}$/.test(artifact.sha256) ||
      !Number.isSafeInteger(artifact.bytes) ||
      artifact.bytes <= 0 ||
      path.basename(artifact.file) !== artifact.file
    )
      throw new Error('Invalid artifact metadata.');
    verifyReleaseSignature(
      envelope,
      { ...artifact, version: envelope.manifest.version },
      { ...trust, mode: 'required' },
    );
  }
  fs.writeFileSync(outputPath, `${JSON.stringify(envelope, null, 2)}\n`, {
    flag: 'wx',
    mode: 0o600,
  });
}
if (require.main === module) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
module.exports = { signEnvelope };
