# Mobile app rules

- Offers only Forms and Beneficiary Records (Records only for projects with an active records set-up) — why: the owner's stated scope.
- Every write gets a phone-made id, is saved in the outbox (`lib/outbox`) before sending and is idempotent on the server; reads go through `useSaved` copies — why: no entry lost offline, no duplicates on retry.
- Screens read sign-in only via `lib/session.ts` — why: one place to swap the sign-in module.
- Form rules (`lib/forms/`) mirror the web `skipLogic`; keep both in step — why: a form must ask the same questions on both.
