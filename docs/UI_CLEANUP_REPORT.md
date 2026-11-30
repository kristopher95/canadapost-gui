# Focused UI cleanup — 2026-11-30

> Historical report: the financial interface and synchronization plans described below were subsequently retired. No financial data samples are requested. See the current operating guide.

This follow-up implements both manual UI reviews on top of product-pass commit `9692767`. Work remains on `feature/product-improvements-v046` in `/tmp/cpcr-product-improvements`; the original checkout and earlier delivery are preserved. The application was not launched. Visual correctness still requires the owner's manual validation.

## Changes

- Settings now scrolls as a single flex column. Local schedules is a full-width row in the Settings grid immediately after Claim Contact Info and before Save Settings. Its native expandable panels have automatic height and remain in document flow. Shipment audit and Encrypted backups use separate existing-style panels. Off hides configuration/status details; save remains available to apply Off. Isolated mode disables scheduling.
- Backup fields are enabled only for an enabled schedule. Passwords are cleared immediately on a save attempt and when selecting Off. The existing backend keeps an unlocked password only for the app session. Retention is loaded from the saved configuration; destination and unlock status appear with the enabled backup fields. Audits explicitly recheck existing shipments and require Step 1 for new imports.
- Ownership confirmation uses the same 16-pixel native checkbox as Remember me, beside the short confirmation label. Generic input and field-width rules exclude checkboxes. The control appears only when the backend reports an unbound profile. The explanatory note retains the existing-records, credentials, sessions and one-business attestation. Account binding and account-change rejection are unchanged.
- The independent-software disclosure sits in the Settings footer. History search, sorting and status filters have labels above aligned controls, with a wider search field.
- Financial recovery uses themed expandable panels, secondary actions, a two-column date range defaulting to the current calendar month, and four summary cards: verified received, verified issued, pending claims and measurable approval rate. Currency subtotals remain separate. Unknown amounts/rates show Unavailable; verified zero values remain zero. Issued and received are never summed. Monthly recovery and partial-amount limitations remain available. Outcome recording uses a styled, labeled form with the original evidence acknowledgement and backend validation.
- Financial ownership failures now explain financial access and Settings verification. Exports are disabled in isolated testing mode. Read-only summaries and verified entries into the isolated synthetic ledger remain available when the existing account and claim requirements are met; disabled controls do not replace backend enforcement.
- Results' badge now stays fully hidden at zero despite the old `display: inline-flex !important` rule. Opening Results already cleared unread state; that behavior is retained and regression-tested.
- Step 1 displays Setup required with an Open Settings action before starting either an import or checkpoint resume when setup is incomplete. It does not start a timer, log an operational failure or discard existing results for this condition.
- Step 2's Stop After Current Item and Force Stop start disabled, follow actual submission-worker state, and disable again on completion/failure/stop. Browser preparation alone does not enable them.
- English and Canadian French were updated. New styles use existing theme variables and square corners. Two workflow steps, queue/duplicate safeguards, classification rules and financial evidence calculations are unchanged.

## Files and data

Changed application files: `index.html`, `renderer/base.css`, `renderer/components.css`, `renderer.js`, `renderer/finances.js`, `renderer/schedules.js`, `main.js`, `main/product-services.js`, `main/schedules.js`, and both locale catalogs. Main-process additions expose read-only UI availability/ownership/worker flags and a financial-specific error message. No database schema, migration, stored outcome calculation, account identity, credential format or submission mechanism changed in this cleanup.

Tests: added `tests/ui-expanded-panels-test.js`; updated three existing UI contract/fixture tests for the intended classes, checkbox exclusions and ownership helper. Existing result-notification tests already cover clearing unread state on opening Results. Operating instructions were updated in `OPERATING_GUIDE.md`.

## Validation

- **78/78 non-visual suites passed** with the guard blocking external network and Electron/browser launches. This includes migrations, account isolation, refund deduplication, encrypted backup/recovery, interrupted tracking, immutable queues, localization and the new renderer tests.
- **Lint:** zero errors; six pre-existing warnings. **Formatting, typecheck, syntax checks and source secret scan:** passed.
- **Localization:** 1,247 matching English/French keys and 260 localized DOM attributes.
- **Production dependency audit:** zero vulnerabilities. No dependency versions changed.
- **Build:** Linux x64 AppImage completed with Electron 43.8.13, `--publish never` and the local Electron distribution. No package signing or release publication was attempted.
- **Package checks:** 412 ASAR entries, all five external workers, no prohibited/customer/secret content. All 131 packaged application source files match the working source byte for byte; the builder-transformed package manifest retains version 0.4.6.
- One existing guided-setup timing assertion failed during the parallel build. It passed independently and the subsequent full suite passed with no build running. No setup-assistant code or timing expectations were changed to conceal the failure.

Nine browser/Electron suites were excluded as requested. DOM structure, CSS contracts and renderer behavior were tested without a rendering engine; these checks cannot establish visual geometry.

## Manual validation checklist

1. In both themes and languages, expand Local schedules at normal and narrow window sizes. Confirm Claim Contact Info, both schedule panels, Save Settings and the footer remain in order without overlap; scrolling reaches all content.
2. Switch each schedule between Off/daily/weekly. Confirm backup password/destination/retention appear only when enabled; Off remains saveable. Cancel a destination selection and check that the password field clears. Restart and confirm backups require session unlocking again. Use an appropriate disposable profile and local test destination.
3. Check an unbound profile's ownership checkbox beside its label, matching Remember me. After a valid save it disappears. A bound profile still rejects another account; do not attest to ownership of uncertain historical data.
4. In History, check aligned filters, wide search and compact expandable finance/outcome panels. Confirm current-month dates, separate currencies and issued/received values, Unavailable values, and readable monthly entries. In isolated mode confirm report exports and schedule actions are disabled.
5. Open Results with zero and nonzero unread counts. Confirm no empty orange badge and that opening Results clears unread state while retaining recorded results.
6. Start Step 1 with required settings missing. Confirm Setup required and working navigation to Settings. On Step 2, verify both Stop controls are disabled while idle; validate active/finished behavior only in an authorized test workflow.

## Local build and handoff

`dist/packages/Canada.Post.Claim.Runner-0.4.6-ui-cleanup-local-test.AppImage` is an unsigned, unlaunched local test artifact. Application ID and version remain unchanged. A durable copy, standalone source archive, incremental Git bundle and validation logs are provided under `/home/kris/Documents/canadapost-gui/ui-cleanup-delivery-2026-11-30/`.

No additional sanitized sample is required for this UI pass. Earlier product-pass gates, including verified Intelligence 360 report samples and production signing/authorization, remain unchanged and are documented in the original product report. Nothing was pushed, merged, published or installed.
