# Customer pilot preparation

Draft only. No customers enrolled and no real customer data used.

Before enrollment, resolve Canada Post commercial/API/portal authorization, qualified legal review, production key custody/signing, platform manual tests and report-schema validation. Name, pricing, legal entity and support commitments need owner approval.

## Onboarding checklist

- Record pilot owner, support contact, allowed scope, dates, retention and exit procedure.
- Create one local business profile per customer number and website identity; verify ownership before importing data. Never repurpose a historical profile.
- Explain the two steps: import/identify, then explicitly select/submit. A late candidate is not approved eligibility; successful submission is not payment.
- Verify credentials through the existing deliberate connection check. Explain manual CAPTCHA and uncertain-submission review.
- Compare a small authorized sample against original Delivery Standards and successful delivery dates. Record false positives, false negatives and review-required cases.
- Set an encrypted backup destination, verify a restore in an isolated environment, retain the password securely and explain session unlocking.
- Keep schedules off initially. If enabled, explain app-running-only behavior and imported-dataset scope.
- Verify a small number of financial entries against source documents; reconcile issued and received separately. Do not estimate unknown amounts.
- Confirm English and Canadian French text, accessibility, export handling and incident escalation.

## Metrics

| Area | Metric / denominator | Initial gate |
| --- | --- | --- |
| Accuracy | Correct late/on-time classifications divided by independently verified complete-evidence shipments; report review-required separately | Zero revised-only or contradictory-original auto-classifications |
| Submission safety | Duplicate submissions and uncertain attempts blindly retried | Zero |
| Reliability | Completed promoted audits / attempted audits; recoverable interrupted work / completed requests before interruption | Explain every incomplete run; no incomplete promotion |
| Recovery | Verified received minor units by currency/month; issued tracked separately | Every amount has a matching late ticket and payment reference |
| Matching | Unambiguous verified report matches / imported late-ticket rows (when adapter exists) | No cross-account or lost/damaged recoveries |
| Support | Incidents per 100 audits, response time, time to resolution, repeated causes | Targets agreed before enrollment; no invented SLA |

## Feedback template

Date; app/build version; OS; language; workflow step; expected behavior; observed behavior; reproducibility; anonymized evidence reference; business impact; suggested improvement. Exclude credentials, cookies, customer identifiers and recipient details.

## Incident template

Incident ID; detection time/timezone; reporter; affected version/profile alias; type (classification, duplicate, privacy, payment, outage); last completed operation; uncertain external side effects; immediate containment; preserved local evidence; actions taken with timestamps; outcome; root cause; corrective action; verification; communication owner. For possible uncertain submissions, stop retries and verify Canada Post’s record before resolving. Follow [INCIDENT_RESPONSE.md](INCIDENT_RESPONSE.md).
