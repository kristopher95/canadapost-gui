# Intelligence 360 integration investigation

Verified against official public documentation on **2026-11-30**. No authenticated portal was accessed.

[Service ticket report](https://www.canadapost-postescanada.ca/cpc/en/support/kb/business/intelligence-360/create-a-service-ticket-report.page): reports include late, lost and damaged tickets. A report can select customer numbers, dates and status. Open means investigation; Closed means closed without an issued payment; Paid means payment issued, with an amount shown. Paid does **not** prove receipt. Closed does not establish rejection of a late-delivery guarantee.

[Reporting FAQ](https://www.canadapost-postescanada.ca/cpc/en/support/kb/business/intelligence-360/intelligence-360-reporting-faq.page): downloads support Excel, CSV and PDF. Generated reports remain available for 30 days; up to 50 reports are retained. These storage limits differ from the underlying data lookback.

[General FAQ](https://www.canadapost-postescanada.ca/cpc/en/support/kb/business/intelligence-360/intelligence-360-general-faq.page): access is administered by the business, with roles and customer-number restrictions; the sales representative handles setup changes. History reaches back two years, starting no earlier than initial setup. The FAQ explicitly says no API is available. Portal automation authorization has not been established. No email integration, scraping or automatic retrieval was added.

The public pages do not specify exact CSV headers, encoding, separators, ticket-type values, currency representation, payment identifiers or whether a ticket number equals the app’s confirmation number. Matching on tracking number alone would be unsafe. Therefore **Intelligence 360 import is not implemented**. An invented schema would give a false impression of verified support. The independent manual ledger and reports are implemented.

## Sample required to finish import

Provide sanitized CSV text or a sanitized file exported from Service ticket report, ideally in each supported export language:

- Exact header, preamble/footer, delimiters, quoting, encoding and decimal/date conventions.
- Open, Closed and Paid rows, including blank/zero amounts and currency fields.
- Late, lost and damaged ticket types; consistent fictitious customer, tracking, ticket and confirmation values.
- One known app-submitted late ticket with its corresponding report row and confirmation identifier mapping explained.
- Repeated exports showing the same ticket and payment; multiple or adjusted payments if supported.
- A second customer number to test account rejection; no names, addresses, emails, credentials or genuine customer identifiers.

The adapter must preview matches, bind customer identity, require a proven late-ticket type, reject ambiguous identifiers, distinguish issued from received, and reject changed duplicate payments for review. A schema version must be verified before any write. This is the remaining implementation gate, not a request for production portal access.
