# Independent release signatures: migration gate

SHA-256 size/hash checks, update rollback, download confinement and manual publishing gates remain unchanged. The new verifier uses Node’s [Ed25519 signing/verification API](https://nodejs.org/api/crypto.html#cryptoverifyalgorithm-data-key-signature-callback), checked 2026-11-30. No production private key was generated or committed.

`config/release-trust.json` deliberately starts in `legacy` mode with no keys. **Independent publisher authentication is not active yet.** Existing v0.4.6 assets remain compatible. The owner must enroll public keys before switching to `required`, or set `requiredFromVersion` in a transition build. Once required, missing, unknown, revoked, expired, tampered or wrong-artifact signatures block installation. Verification runs during update resolution and again before installation; SHA-256 still runs independently.

Publisher-supplied `release-signatures.json` contains a `manifest` and `signatures`. The manifest has `format: cpcr-release-v1`, `repository: taadaa95/canadapost-claim-runner-releases`, semantic `version`, ISO `issuedAt`/`expiresAt` and `artifacts` with exact `file`, `bytes`, `sha256`, Node `platform` (`linux`, `win32`, `darwin`) and `arch` (`x64`, `arm64`). A macOS universal artifact uses `arch: universal`, accepted only for darwin/x64 and darwin/arm64.

Each signature is `{ keyId, signature }`, base64 Ed25519 over UTF-8 `CPCR-RELEASE-V1\n` followed by the repository's canonical JSON serialization of the manifest. Public keys have `id`, SPKI PEM `publicKey`, `validFrom`, `validThrough`, and optional `revoked`. The verifier does not trust keys supplied by the release server.

Migration procedure:

1. Owner selects offline/hardware key custody and recovery custodians; distribute the public-key fingerprint through an independently authenticated channel.
2. Add the public key and bounded validity to the application trust file. Test a signed staging envelope and negative cases. No production release is published by this change.
3. Deliver an owner-approved transition version through the existing guarded release workflow. Set a future required version explicitly; do not claim old clients verify signatures.
4. Sign artifacts only after packaging and final SHA-256 calculation, then produce the envelope. Keep unsigned test builds labeled as such.
5. For rotation, distribute the next public key in a release signed by an already trusted key. Overlap validity, dual-sign during transition, then revoke the old key in a subsequent trusted application. An unknown network-delivered key never creates trust.
6. Key compromise requires an out-of-band recovery distribution to clients lacking a valid recovery key. Do not silently fall back to checksum-only mode.

The empty production keyring, ownership approval and platform signing credentials remain release blockers. This verifier is tested infrastructure, not a claim that current public releases are independently signed.


An offline helper is available after public trust-key enrollment:

```bash
node scripts/sign-release-manifest.js manifest.json enrolled-key-id /protected/external-key.pem /protected/release-signatures.json
```

It accepts a manifest or existing envelope (for dual signing), requires an external owner-only Ed25519 private-key file, verifies the resulting signatures against the pinned trust file, and creates a new output without overwriting an existing asset. An encrypted PEM can use `CPCR_SIGNING_PASSPHRASE` supplied securely for that process. It does not create keys, derive artifact hashes or publish anything. Review artifact byte counts/SHA-256 and validity dates independently before signing. HSM providers need an equivalent signer over `signingBytes`; no unsupported hardware-provider integration is implied. Tests generate only ephemeral synthetic keys in memory, including dual-key rotation and universal macOS identity checks.
