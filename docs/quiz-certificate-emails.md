# Quiz certificate emails

## Recipient privacy and eligibility

Existing administrator-only contacts and stable quiz/source identities remain unchanged. Contacts are used only for certificates, never account creation or marketing. Native account email is the fallback; confirmed overrides take precedence. Latest completed valid results must meet the current quiz threshold and selected pre/post test. Older results, blank names, absent addresses and wrong assessment types are skipped.

## Automatic triggers

- `quiz-submit` delegates native scoring and all permission rules to `submit_quiz_attempt`, then checks the saved result for delivery. Email failure never invalidates a recorded result.
- The verified Kobo webhook sends after an upsert; replay follows the same path.
- External provider receive/sync sends after authorized storage. Spreadsheet results request the same protected per-feature endpoint after saving.
- Saving a confirmed address for an eligible participant attempts delivery. The Email recipients panel's **Send eligible certificates** handles existing results and manual retries after sender verification.

`quiz-certificate-email` accepts only quiz/result UUIDs. Administrators retain existing quiz access; members can request only their own native records. The server resolves the saved email, name, score, identity and template itself. No arbitrary email or template can be supplied.

## Managed delivery

The fixed Amehnities email template contains a private PDF download link, not an attachment. Generated PDFs use the existing private certificate bucket; signed links expire after seven days. No public storage grants were added. The managed service owns retry, suppression, unsubscribe and idempotency. Keys include quiz, result and completion event. Recipient suppression is respected; blocked or limited senders stop further batches. No email queue, tables, migrations or dispatcher were added.

Sending outcomes are accepted-for-sending, blocked, waiting DNS, rate-limited, template-needed or failed, never claimed as delivered. More → Emails shows managed sending events. The panel's per-result status is session-local; reopen and check delivery history in More → Emails. Expired links require secure manual sharing of a newly downloaded certificate; the same event key does not renew an already-sent email.

## Current external blocker

As checked on 2026-12-08, `notify.amehnities.org` is **Verifying DNS**, not Active. Neither real certificate delivery nor the requested branded account test to `amehjoey1@gmail.com` is confirmed. Once Active, send the account test in More → Emails → Auth emails → Send test and use Send eligible certificates for results saved while DNS was pending. Existing pending results are not stored in a queue or automatically replayed solely because DNS changes.

## Verification this turn

47 certificate/assessment/Kobo-save tests pass. All six affected functions deployed successfully. Unsigned callers receive 401; a signed-in administrator request containing an arbitrary recipient is rejected, and a real quiz without a template returns template-needed. Actual Email recipients displayed 58 eligible participants with no addresses, and the controls rendered at desktop and 390px phone width. The sandbox check forwarded only its network requests to current Cloud because the generated preview client points elsewhere; generated files were not edited. Build OK. Live aggregate queries confirm zero saved templates, quiz certificate settings or certificate-only contacts. The account test was not sent: sender verification is pending and no supported agent test-send action is offered. More → Emails → Auth emails → Send test is the supported UI path. No delivered/opened outcome is claimed.
