# Commercial readiness — draft, not launch approval

Research date: 2026-11-30. The product remains **Canada Post Claim Runner**, application ID `ca.claimrunner.canadapost`. Product identity metadata is centralized in `lib/product-metadata.js`; the installed name and ID remain unchanged. The interface discloses that this is independent software without Canada Post affiliation or endorsement.

## Naming shortlist for owner review

These are proposals, not trademark clearance. No name was adopted.

| Proposal | Obvious conflict screen | Recommendation |
| --- | --- | --- |
| WaybillGrove | Exact-name web search found no obvious result on the research date. | Proposed shortlist; descriptive shipping association, still requires qualified clearance. |
| RouteRemit | Exact-name web search found no obvious result on the research date. | Proposed shortlist; refund association, still requires qualified clearance. |
| PostTally | [An existing software product uses PostTally](https://www.naharah.com/). | Avoid. |
| ParcelLedger | [An existing small-business financial product uses Parcelledger](https://snippets.heymitul.com/landing-pages/landing-parcel-ledger.html). | Avoid. |
| ParcelReclaim | [An existing published parcel-refund concept uses the exact name](https://www.nanosecond.studio/drops). | Avoid. |
| TimberClaim | Exact-name search found references to timber claims, but no obvious shipping software result. | More distinctive in this category, but confusing resource-industry connotation; obtain trademark/domain checks before choosing. |

A qualified search should cover CIPO and relevant international trademark classes, app stores, company registries, domains and French-language use. No availability or legal clearance is asserted.

## Platform signing preparation

Existing Windows `electron-builder.release.yml` requires signing and a publisher name. Existing CI contains macOS credential detection and notarization gates. Do not remove them or represent unsigned local packages as signed.

Windows needs an organization-validated code-signing identity, supported hardware token/HSM signing access, configured certificate/private-key provider, timestamp service, and a publisher name matching the certificate. Existing `CSC_LINK`, `CSC_KEY_PASSWORD` and `WINDOWS_PUBLISHER_NAME` wiring must be adapted to the chosen provider if its keys are non-exportable. Never store a private key in source. The optional infrastructure does not impose a cloud service on the application.

macOS needs Apple Developer Program membership, Developer ID Application certificate and private key, hardened runtime, correct entitlements, signing identity, and notarization credentials (App Store Connect API credentials or an Apple ID/team/app-specific password through the existing build setup). Verify with `codesign --verify --deep --strict`, `spctl --assess`, and `xcrun stapler validate` on the actual signed/notarized artifact. No such verification was fabricated in this Linux environment.

[Apple enrollment](https://developer.apple.com/help/account/membership/program-enrollment/) lists USD 99 per year, with local pricing where available. [DigiCert’s current options document](https://www.digicert.com/content/dam/digicert/pdfs/digicert-code-signing-cert-options-comparison.pdf) lists Software Trust Manager Essentials from USD 83/month, a 12-month USD 1,000 subscription; token/HSM and other vendors vary. Its document also says KeyLocker is closed to new customers, so older KeyLocker instructions should not drive procurement. Obtain a current quote including token/HSM and tax costs. Neither enrollment nor purchasing occurred.

## Canada Post authorization

[Developer Program tour](https://www.canadapost-postescanada.ca/info/mc/business/productsservices/developers/tour/howitworks.jsf) describes enrollment, acceptance of terms, API credentials and integration/testing. That establishes the documented API integration route, **not** blanket authorization for every account, credential, resale model or portal automation. Current authenticated API subscription terms, rate entitlements and commercial-use permission must be provided/confirmed by the owner and Canada Post. Existing sequential pacing (3100 ms plus up to 100 ms positive jitter, concurrency 1) is preserved; no new quota was inferred from legacy APIs.

[Website terms](https://www.canadapost-postescanada.ca/cpc/en/support/kb/company-policies/terms-conditions/legal-terms-of-use-and-conditions.page) prohibit unauthorized scraping/processes and bypassing authentication or security controls. Whether the existing EST endpoints and browser claim submission are authorized for this commercial product remains unverified. No restriction, CAPTCHA, login control or rate limit was bypassed. Obtain written clarification before a commercial pilot. Scheduled audits only use the already configured Tracking API against imported shipments; no new unattended portal retrieval was added.

Intelligence 360 has no documented API; its integration investigation and sanitized-sample requirements are in [INTELLIGENCE_360.md](INTELLIGENCE_360.md).
