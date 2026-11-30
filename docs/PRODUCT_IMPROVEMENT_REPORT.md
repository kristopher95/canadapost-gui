# Product improvement pass — review handoff

> Historical report: the financial interface and synchronization plans described below were subsequently retired. No financial data samples are requested. See the current operating guide.

Date: 2026-11-30. **Implemented local changes with the limitations below; not a production release or commercial launch approval.** No Electron/browser launch, manual visual test, authenticated production Canada Post call, customer enrollment, release publication, public asset change, push or merge was performed. No demo mode was added.

## 1. Baseline and implementation status

The original checkout remains intact. Its managed `.git` directory is read-only, so work is in `/tmp/cpcr-product-improvements` on `feature/product-improvements-v046`. The baseline is `6b33982fec0266a47ba6a0332d6d9a7f00dc36e5`, verified against public v0.4.6 Linux source: 114 packaged tracked files matched byte for byte, with only the expected build transformation of package.json. GitHub main was older v0.4.2. Windows provenance was not independently extracted. See [PRODUCT_BASELINE.md](PRODUCT_BASELINE.md).

| Requirement | Result | Evidence or remaining boundary |
| --- | --- | --- |
| 1. Original Delivery Standard | Implemented | Revised-only/missing/conflicting dates require review; prior verified originals and contradictions persist. Successful-delivery-date rule preserved. Parser v5/model v3 invalidate old cache authority. |
| 2. Outstanding claims | Implemented conservatively | Completed-run outstanding late/review records survive rolling imports and incomplete pointers. Submitted/terminal attempt protection remains. No unverified automatic expiry or deletion. |
| 3. Business isolation | Implemented | Explicit customer/username binding, separate named local profiles, credentials/session paths, restore/account-change rejection. Historical ownership requires operator verification; portal login identity is not independently proven by the app. |
| 4. Interrupted tracking | Implemented | Account/dataset/settings/environment/parser/model checkpoint binding, 24-hour reuse, Stop/resume/crash recovery, whole-run promotion. Uncertain submissions are never automatically retried. |
| 5. Policy data | Research completed; guidance advisory | Official dated source ledger; no invented future calendar/peak coverage or core rule change. |
| 6. Intelligence 360 | Investigation completed | Official status/retention/access findings documented. Exact CSV schema/identifier/payment semantics still require a sanitized sample. |
| 7. Claim outcomes | Implemented for verified manual evidence | Append-only outcome history separate from submission; matching attempt/confirmation/account; approval is never inferred from submission. Report-backed entry remains blocked. |
| 8. Refund synchronization | Partially implemented | Manual payment-reference deduplication and account matching work. Intelligence 360 import and automatic retrieval are not implemented; no official API is documented. |
| 9. Financial summary | Implemented within evidence limits | Collapsed History summary, known issued/received values and monthly history, pending/approved/rejected/closed/unknown counts, measurable approval rate. CAD/USD manual entry; unknown amounts unavailable. Legacy estimates are excluded. |
| 10. Monthly reports | Implemented | Date/account/submission/resolution/payment/audit statistics, safe CSV and printable HTML, explicit limitations and separate issued/received columns. |
| 11. History | Existing improvements preserved and extended | Search/filter/status colors/retry baseline retained; backend tracking/reference/confirmation search, sorting, 100-row incremental loading and matching count snapshot. |
| 12. Unresolved claims | Implemented | Contextual evidence dialog, verification note, confirmation for submitted resolution, explicit no-submission evidence for retry; backend validation and audit trail. |
| 13. Deadlines | Partial/advisory | Existing unverified presentation preserved; verified urgency ordering supported. No definitive deadline or automatic expiry is claimed without adequate policy/shipment evidence. |
| 14. Scheduled audits | Implemented with scope limit | Optional daily/weekly, app-only, no overlap, previous manual API verification, status/error display. Rechecks imported/outstanding shipments; does not retrieve new portal exports or submit claims. |
| 15. Automatic backups | Implemented | Optional session-unlocked encrypted local backups, destination/retention, authentication/SQLite verification before pruning, cross-account restore checks. No OS background service or persisted password. |
| 16. Code organization | Incremental improvement | New account, tracking recovery/cache, finance, scheduling, signature and contextual History modules; no broad rewrite of submission/setup. Large legacy functions remain. |
| 17. Update security | Infrastructure implemented; activation blocked | Ed25519 verifier, external-key signer, rotation/revocation tests and staged trust migration; SHA-256 retained. Empty production trust ring intentionally stays legacy-compatible. |
| 18. API optimization | Implemented conservatively | Existing on-time cache plus verified delivered-terminal evidence reuse. Ambiguous returns/archives keep checks where evidence remains unresolved. No pacing/concurrency increase. |
| 19. Documentation | Updated | README, operating guide, architecture, migration/backup/privacy/release procedures; old development reports moved to archive with link stubs. |
| 20. Branding | Proposals and metadata implemented | Independent disclosure and centralized metadata. WaybillGrove/RouteRemit proposed; obvious conflicts documented. No name, app ID or installation identity changed. |
| 21. Platform signing | Prepared/documented; not exercised | Existing forced Windows signing and macOS credential/notarization gates retained. Certificates/provider configuration and native verification remain required. |
| 22. Legal/privacy | Drafts updated | Account binding, checkpoint retention, financial evidence, schedules, backups and exports covered. Qualified review required; no compliance claim. |
| 23. Canada Post authorization | Public investigation completed | Documented API integration route distinguished from unverified commercial/portal automation rights. Written clarification/current account terms needed. No restrictions bypassed. |
| 24. Customer pilot | Prepared | Onboarding, metrics, feedback and incident templates; no customers or real customer data used. |

## 2. Already present in the baseline

Two user-facing steps, current-only History, search/filter/status colors and retry routing, immutable queue snapshots, completed-run promotion, worker revalidation, duplicate tombstones, uncertain-submission holds, successful-delivery classification, active-undelivered carry-forward, confirmed on-time caching, sequential API pacing/circuit breakers, encrypted manual backups, transactional database migration/recovery, scoped privacy deletion, English/Canadian French, SHA-256 updates, signing configuration and manual release gates were present. They were retained rather than replaced. New tests revealed obsolete fixtures that treated a general expected date as an original standard; those fixtures now supply explicit original evidence.

## 3. Files and storage changes

See [the full changed-file inventory](PRODUCT_CHANGED_FILES.md).

- Core changes: `normalized-shipment`, `policy-engine`, `tracking-workload`, `on-time-cache`, `claim-database`, `database-migrations`, `archive-tools`, `privacy-deletion`, `operation-coordinator`, updater and IPC contracts.
- New boundaries: `account-profile`, `business-profile-path`, `original-standards`, `tracking-checkpoint`, `terminal-tracking-cache`, `claim-outcomes`, `financial-report`, `local-scheduler`, `scheduled-backup`, `release-signatures`, main finance/schedule services and renderer finance/schedule/resolution modules.
- UI wiring/localization: bootstrap/main/preload/renderer, existing index layout plus collapsed controls, a small contextual-dialog style, EN/FR-CA catalogues.
- Configuration/tooling: policy research and release trust files; package inclusion; production XML/ZIP updates; Electron 43.8.13 and compatible tooling patches; broader lint scope; guarded non-visual runner and offline signature helper.

**Schema 8 → 9** is additive: `claim_outcomes` stores account, shipment, attempt, confirmation, outcome, nullable nonnegative integer amount, currency, payment reference, evidence/source/effective date, unique evidence hash and creation time. `claim_outcomes_no_update` protects ordinary history updates. `tracking_cache` binds reusable canonical evidence to shipment/current classification. Explicit privacy deletion removes both and transactionally stages checkpoint removal. An older binary cannot safely open schema 9; retain the pre-migration backup.

`app_metadata.business_profile_v1` is created only after explicit ownership verification. Private `schedules.json`, `backup-schedule.json`, and `data/tracking-checkpoint.json` are new local files. No password is persisted in scheduling files. Backups exclude credentials/browser sessions; incomplete tracking checkpoints are not part of exported backups. Restore clears any pre-existing tracking checkpoint.

## 4. Automated validation

All results below use synthetic data. No Electron/browser was launched; external network was blocked inside the non-visual regression runner.

| Check | Result |
| --- | --- |
| Complete non-visual regression runner | **77 suites passed, 0 failed**; 9 browser/Electron suites deliberately excluded. |
| Focused product phases | Passed original evidence, account/restore isolation, checkpoint corruption/binding, interrupted promotion, payment deduplication, monthly reports, formula/HTML escaping, schedules, encrypted restore/retention, signatures and rotation. |
| Loopback integration | Passed Stop/resume without repeated completed requests, no incomplete queue promotion, zero redundant delivered-terminal requests, retained originals across failed pointers, schema-8 migration, pagination/search and verified reconciliation. |
| Contextual History UI logic | Passed verification, cancel and focus restoration in a DOM test double; no visual rendering claimed. |
| Lint | 0 errors, 6 warnings in existing large/unused legacy code. Newly included main/renderer modules are checked. |
| Formatting | Passed configured Prettier checks; new feature modules also formatted. |
| Type checks | Passed existing four-module checked-JavaScript scope; not whole-program type proof. |
| Localization | **1,224 matching keys**, 252 localized DOM attributes; passed EN/FR-CA completeness and static feature-key checks. |
| Coverage | Existing seven-module coverage suite passed: 95.21% lines/statements, 74.25% branches, 93.02% functions. This is not whole-app coverage. |
| Syntax | Application/build modules checked without execution. |
| Secret/source audits | Passed secret scan and release source allowlist audit. |
| Production dependency audit | **0 findings** after XML/ZIP fixes. Electron, although listed as a development dependency, was separately patched to 43.8.13 for packaging. |
| Full dependency audit | **26 moderate, 0 high/critical** remain in development tooling rooted in minimatch; proposed fixes involve breaking changes. Not declared clean. |
| Linux local build | Built successfully with Electron 43.8.13 and `--publish never`; not launched or signed. |
| Package audit | 412 ASAR entries and all 5 external workers passed; 131 packaged application source files match the reviewed tree byte for byte, excluding package.json's expected build transformation. |

No full Electron, browser, accessibility rendering, native Windows/macOS, production API or live-submission validation was run. These omissions are intentional and remain manual/native gates. Lint warnings and development-tool audit findings are recorded, not hidden or waived by changing thresholds.

## 5. Blockers and sample/information requests

1. **Intelligence 360:** exact sanitized exported CSV headers/preamble/format, Open/Closed/Paid examples, late/lost/damaged types, amount/currency conventions, stable fake customer/tracking/ticket/payment identifiers, one app confirmation-to-report mapping, duplicate exports and multi-payment/adjustment cases. Ideally supply both export languages. See [precise sample requirements](INTELLIGENCE_360.md). Do not send credentials or real recipient/customer information.
2. **Policy:** official current 2026 peak notice and clarification of 2027 observed holidays; applicable contract/route/service evidence where authoritative deadline verification is desired. Current advisory labels remain.
3. **Signing:** owner-selected production key custody/public trust keys, Windows signing provider/certificate/publisher identity, Apple Developer ID/notarization credentials, and native platform verification. No production private key was generated.
4. **Authorization and legal:** current subscribed API terms/rate entitlement and written Canada Post clarification for commercial use, EST access and portal automation; qualified review of legal/privacy drafts. Public documentation cannot establish these permissions.
5. **Feature limits:** manual ledger only; CAD/USD amounts; payment corrections/reversals and split/batch payments need a reviewed design/sample. Schedules require the open application and operate on imported data. Username changes require a reviewed profile migration. Expiry/guarantee eligibility is unverified. Publisher signatures are not active while the production trust ring is empty.
6. **Remaining validation:** your manual visual/workflow checks, native Windows/macOS builds/signing and the 26 moderate development-tool findings. The Linux package is a local test artifact, not release-ready assurance.

## 6. Concise manual testing checklist

Use a protected copy/appropriate separate profile first. Do not point an older application at the migrated schema-9 database.

- Confirm the two-step navigation, minimalist layout, History status colors, collapsed finance/schedule panels and both languages at your normal window sizes.
- Verify profile ownership, blocked account/username changes, separate business sessions, and matching/mismatched backup restores.
- Run Step 1, Stop during tracking, restart/resume, and verify completed work/candidates persist. Test missing, revised-only and contradictory standards using authorized controlled inputs.
- Confirm incomplete tracking cannot supply submission, duplicate/uncertain attempts remain blocked, and contextual resolution requires meaningful evidence and confirmation/no-submission verification. Do not perform a real submission merely to test UI.
- Check History search, filters, sorting and Load more; inspect manual financial evidence, repeated entries, unknown amounts and separate issued/received totals.
- Export CSV and printable HTML; inspect period/account/limitations and print layout. Verify formula-like text is inert.
- Leave schedules off unless deliberately testing. Then check app-only timing, no overlap, no submission, last/next/error display, backup session unlocking, encrypted retention and recovery.
- Complete existing platform/signing/update/manual release gates separately before any publication. No gate was approved by this pass.

## 7. Local build and durable delivery

Build: `dist/packages/Canada.Post.Claim.Runner-0.4.6-product-pass-local-test.AppImage` in the isolated checkout. It is **unsigned, unlaunched, local-test-only**, with unchanged app ID and package version 0.4.6.

- Bytes: `132930936`
- SHA-256: `f7944453b126748a182fdb42c99413ea379ba09d356f06806825ee6678aec82f`

A durable copy, source archive, incremental Git bundle, validation logs and this report are delivered under `/home/kris/Documents/canadapost-gui/product-improvement-delivery-2026-11-30/`. The incremental bundle requires the verified baseline commit already present in the original repository; the source archive is standalone source. The working checkout remains in `/tmp/cpcr-product-improvements`; preserve or recreate it from the delivery artifacts before clearing `/tmp`.
