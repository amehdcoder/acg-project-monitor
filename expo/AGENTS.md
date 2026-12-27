# Mobile app rules

- Offers only Forms and Beneficiary Records (Records only for projects with an active records set-up) — why: the owner's stated scope.
- Forms home works like KoboCollect: Start new form, Drafts, Ready to send, Sent, Download form, Delete form — why: the owner asked for that exact flow.
- Forms are filled from the copy downloaded to the phone (`lib/blank-forms`), never from the network; downloads and updates happen only when the person picks them — why: the app must open and collect with no signal.
- Every write gets a phone-made id, is kept as an entry (`lib/entries`) before sending and is idempotent on the server; nothing is sent by itself, only when the person sends it (records entries get one attempt when saved) — why: no entry lost offline, no duplicates, no surprise sends.
- Stored data is kept per account (`lib/storage`); signing out never deletes it, and a remembered account opens offline even when its sign-in has lapsed — why: unsent work survives sign-out and shared phones stay separate.
- Screens read sign-in only via `lib/session.ts` — why: one place to swap the sign-in module.
- Form rules (`lib/forms/`) mirror the web `skipLogic`; keep both in step — why: a form must ask the same questions on both.
