# Kobo quiz saving and answer review

## Rule
Administrators can save imported Kobo questions and reviewed answers without exposing credentials. Source answer keys are detected when available; the chosen answer stays editable and is never replaced by a background refresh or guessed from an unavailable key.

## Related paths checked
- **Kobo Sync connection/question setup:** protected save RPC; explicit fields, marked choices and simple positive/zero equality scoring expressions supply detected answers. Dropdowns/checkboxes change the key; “Use detected answer” restores the source key. Reimport retains valid overrides, grouped by question set. Polling no longer resets open edits.
- **Quiz question cards and analytics:** read the selected configuration. No independent detection or credential-bearing writes.
- **Live configuration loading, polling and realtime (`useQuizKobo`):** existing safe-column reads and authorized analytics fallback remain unchanged; the editor ignores replacement snapshots while open.
- **Identity repair:** uses the shared parser but does not introduce new detected answer keys into background rescoring of historical records; prior chosen keys are retained.
- **Full sync and manual backfill:** update only non-secret fields, check persistence errors; existing selected keys drive scoring. No historical submissions were modified for this task.
- **Kobo form-manager credential resolution and webhook scoring:** server-only credential reads remain unchanged. Scoring uses the chosen key, not detection metadata.
- **External assessment file imports:** already detect supplied workbook/Google grading keys and allow selection from options; missing keys require review. Existing import tests pass.
- **Automatic Google form connections:** provider parser requires an explicit valid graded option; no inferred private answers. Existing behavior unchanged.
- **Database save operation:** existing administrator/owner authorization, parent locking, token preservation and no credential return remain in place; signed-out calls are not executable.

## Verification
- All 31 focused parsing, override, scoring and save tests passed.
- Read-only live Kobo schema fetch using the existing server-held credentials detected valid source keys for all 70 questions across seven question sets; no saved quiz configuration or response was changed.
- Signed-in temporary-quiz UI check with a representative two-set Kobo schema: source keys automatically selected, override survived a 21-second poll and reimport, source restore worked, both answers persisted through real Cloud saves and dialog reopening.
- Safe readback confirmed token/secret availability flags; direct credential reads remained denied. Changed-server saves without a new token and malformed question payloads were rejected. Temporary quiz and configuration removed.
- The UI test used an isolated browser connection override because the generated client points to a different backend; application connection files/settings were not changed. Schema delivery was stubbed for the representative UI test; a separate live read-only Kobo fetch confirmed real source-key detection, but the published site's active connection remains unverified.
- Desktop and phone review screens inspected. Publishing the updated screen is still required for the live site.