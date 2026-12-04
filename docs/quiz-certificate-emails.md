# Quiz certificate email configuration

The Certificates dialog now includes **Email recipients**, with passed/address-available/missing-email totals, participant search, eligibility filters and a paged contact list.

- Account-backed results suggest the participant's account email without changing it.
- Administrators can enter a certificate-only email for non-members or override the suggestion, explicitly confirming the recipient.
- Contacts belong to a quiz and stable participant identity (`native`, `kobo` or `external`), not names or transient result IDs. Reimports and later attempts retain the address; different source identities are not merged.
- A protected save operation checks administrator access, validates the email and binds the result to its real quiz and source. Clearing removes only the certificate override.
- Contacts do not create accounts, enroll mailing lists or change profile email addresses.
- Current pass eligibility still comes from the existing server-authorized latest-result candidate function. Email addresses never confer eligibility.

## Delivery prerequisite and remaining work

The project has no configured sender domain. Email sending, automatic pass-event triggers, delivery tracking and private certificate download links are **not active or implemented yet**. The interface explicitly says delivery awaits sender setup and includes no send button or falsely queued statuses.

After sender-domain setup, continue with Lovable's app email infrastructure and registered certificate email template, individual event-keyed sends, suppression checks, a branded unsubscribe page and private certificate download links. Attachments are unsupported. Native completion, Kobo sync and external-result import need event-driven delivery; server generation must recheck the current pass mark and latest result before minting each recipient's certificate. Do not mark a queued email as delivered without evidence.

## Verification

Nine focused unit tests passed. A signed-in administrator used the actual quiz screen with an isolated quiz to save, reopen and remove a non-member address; account suggestions, 80% equality eligibility versus 79.99% failure, contact persistence after replacement import, and invalid/unconfirmed/foreign-result refusals were checked against Cloud. Desktop and phone screenshots were inspected. The test quiz, results and contacts were removed. No email was sent; delivery remains unverified until domain setup.