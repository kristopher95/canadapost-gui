# Product architecture

The user-facing workflow remains **1. Import and identify late shipments; 2. Submit selected claims**. Internal modules retain historical step2/tracking and step3/submission names. Settings, History and Results are supporting tabs, not additional steps.

- `lib/account-profile.js`: explicit profile ownership in `app_metadata.business_profile_v1`; mismatches fail closed. `business-profile-path.js` selects separate storage before sessions or credentials load.
- `original-standards.js`, `normalized-shipment.js`, `policy-engine.js`: original evidence provenance, contradiction review and successful-delivery-date classification. Parser v5/model v3 invalidate old classification reuse.
- `tracking-workload.js`: retains outstanding candidates and unresolved records independently of rolling import dates. `terminal-tracking-cache.js` reuses validated, immutable successful-delivery evidence from completed promoted runs; ambiguous returns and archives are deliberately rechecked when still in the recent import.
- `tracking-checkpoint.js`: private atomic checkpoint tied to account, ordered dataset, settings, API environment, parser/model version. Recent completed requests may be resumed after Stop or interruption; errors are not cached. The checkpoint has no submission authority. Full traversal and existing promotion/snapshot safeguards remain mandatory.
- `claim-outcomes.js` and `financial-report.js`: retained internal compatibility and regression-test modules. Financial recovery has been retired from the product; no renderer or IPC access remains. Existing financial entries and outcomes remain intact and subject to backup/restore and privacy deletion.
- `main/schedules.js`, `renderer/schedules.js`: feature boundaries keep new behavior out of the large submission/setup modules. IPC allowlists and preload methods remain explicit.
- `local-scheduler.js`: disabled by default, bounded daily/weekly schedules, app lifetime only, serialized work and persisted outcomes. Authorized audits run EST import followed by tracking on verified completion. Existing schedules require renewed opt-in; interrupted checkpoints require manual resume. No automatic submission.
- `scheduled-backup.js`: session-unlocked encrypted backups, integrity verification before pruning this account’s managed files. External copies remain the operator’s responsibility.
- `release-signatures.js`: Ed25519 signature infrastructure layered on SHA-256. Trust enrollment is pending; see RELEASE_SIGNATURES.md.

## Schema 9

Additive migration from schema 8 adds `claim_outcomes` (account, shipment, attempt, confirmation, outcome, nullable integer amount, currency, payment reference, evidence/source/date, unique evidence hash and creation time) and `tracking_cache` (shipment/current classification/canonical staged evidence). Existing rows are not reclassified or assigned to an account during migration. `claim_outcomes_no_update` prohibits editing history; scoped privacy deletion remains explicit and auditable. Cache rows are replaceable and have no independent queue authority. Migration backups, structural reconciliation and integrity checks remain in place.

Profile binding is recorded only after the user verifies the legacy data, credentials and session. A restore must match the already verified customer and username. Unbound backups must be reviewed in a separate profile; they cannot overwrite a bound business silently.

The local scheduler uses private `schedules.json` and `backup-schedule.json`. Passwords are never written to those files. Checkpoints contain private shipment evidence in `data/tracking-checkpoint.json`; they expire for reuse after 24 hours and are removed on successful completion, deliberate discard, restore, or transactionally with privacy deletion. No mandatory cloud or email service was added.
