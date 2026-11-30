# Verified product baseline

Inspection date: 2026-11-30.

The original checkout was clean on `feature/comprehensive-product-improvements` at `b46bd93`. Its code includes the two-step workflow, current History and the History IPC/EST 401 fixes, with version 0.4.5 metadata. Its `.git` directory is read-only in the managed workspace. An independent checkout was created at `/tmp/cpcr-product-improvements`, branch `feature/product-improvements-v046`, from **6b33982fec0266a47ba6a0332d6d9a7f00dc36e5**. No original files or uncommitted work were discarded.

The source release branch is `feature/dev11-beta-release-hardening`. Remote main was independently observed at `8970a5bdbfc5bbfb418551d1de87266886b4ddfb`; it is not the release baseline. The source repository has no v0.4.6 release/tag. [Public v0.4.6](https://github.com/taadaa95/canadapost-claim-runner-releases/releases/tag/v0.4.6) belongs to the separate releases repository, published 2026-08-22. Its `main` target refers to that repository, not the application source.

[Source build run](https://github.com/taadaa95/canadapost-gui/actions/runs/32552585578) and run 32552579960 completed successfully at the source SHA above. Their artifacts are no longer available. Public release assets contain Linux and Windows packages and SHA256SUMS, but no independent provenance/signature asset.

The public Linux AppImage was downloaded, hashed, and extracted with 7-Zip and ASAR tools **without executing it**. SHA-256 matches published SHA256SUMS:

`64059569ba0f561626f2981bb87157d598cc619b1c0dde052a413a53f147c25f`

All **114 packaged tracked source files** match the source commit byte for byte. The sole differing tracked file is `package.json`, whose packaging transformation removes development/build fields; runtime product identity and dependencies match. This verifies the Linux release source. Windows was not separately extracted; its byte-level source provenance remains unverified. SHA-256 from the same host is integrity evidence, not independent publisher authentication.

Baseline functionality preserved: two user steps; immutable queue snapshots; complete-run promotion; duplicate tombstones; uncertain-submission holds; current-only History, status colors and retry routing; sequential API pacing and circuit breakers; confirmed on-time cache; active-undelivered carry-forward; encrypted manual backups, migration recovery and scoped privacy deletion; EN/FR-CA; SHA-256 updater checks; production signing configuration/manual release gates.

Initial non-visual regression run: 70 test files passed. Browser/Electron-dependent suites were excluded. No Electron or production authenticated service was launched.
