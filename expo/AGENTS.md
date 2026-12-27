# Mobile app rules

- Offers only Forms and Beneficiary Records (Records only for projects with an active records set-up) — why: the owner's stated scope.
- Forms home works like KoboCollect: Start new form, Drafts, Ready to send, Sent, Download form, Delete form — why: the owner asked for that exact flow.
- Forms are filled from the copy downloaded to the phone (`lib/blank-forms`), never from the network; downloads and updates happen only when the person picks them — why: the app must open and collect with no signal.
- Every write gets a phone-made id, is kept as an entry (`lib/entries`) before sending and is idempotent on the server; nothing is sent by itself, only when the person sends it (records entries get one attempt when saved) — why: no entry lost offline, no duplicates, no surprise sends.
- Stored data is kept per account (`lib/storage`); signing out never deletes it, and a remembered account opens offline even when its sign-in has lapsed — why: unsent work survives sign-out and shared phones stay separate.
- Screens read sign-in only via `lib/session.ts`; sign-in happens once (Google or email), and only the person's own Sign out forgets the account: a sign-in the server ends keeps the account open and sends the person to `/reconnect` before sending or downloading — why: the owner wants no second sign-in short of removing the app, and saved work must never be locked away.
- The Geo Microplanning entry form is a built-in form kept per project as `microplan-<projectId>` (`lib/microplan-core.ts`), filled through the same Forms flow and sent as a microplan entry; its questions and rules live in `src/lib/api-schemas/mobile-microplan.ts` and mirror the web `MicroplanEntryForm` — why: one Forms home, same data as the web form.
- Form rules (`lib/forms/`) mirror the web `skipLogic`; keep both in step — why: a form must ask the same questions on both.
