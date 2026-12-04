# Quiz certificates

## Implemented
- An administrator opens **Certificates** from each quiz's Grading & Results controls.
- Upload an existing, single-page PDF/PNG/JPEG certificate (up to 10 MB), name it and save it into a private reusable library.
- Choose a saved template on any other quiz. Each quiz stores its own name position, width, size, typeface and ink settings, plus pre/post-test selection. Click the artwork, use sliders or enter precise position values.
- A live preview uses the selected participant name. Bundled licensed Noto fonts preserve accented names and shrink long names to fit. Uploaded PDF artwork remains vector-based in the output.
- The participant list automatically selects eligible recipients and disables below-threshold results. Generation creates a multi-page PDF, one certificate per recipient; more than 20 recipients produce a ZIP of bounded PDF batches.
- The administrator explicitly generates/downloads the certificates. No email sending, background certification, participant self-service or automatic name-area recognition is introduced.

## Eligibility and access
- Native attempts must be completed and have a positive maximum score; Kobo results must have a positive maximum score; external results must have valid saved scores and submission dates.
- Use the latest completed result for the selected pre/post type per source/person. Do not merge different sources solely because names look similar.
- Compare the exact saved percentage, without rounding, to the quiz's current administrator-set pass mark. Equality qualifies; a lower score does not. Missing/unknown names cannot produce certificates.
- The generation service verifies the signed-in administrator, reloads settings and eligible results, and accepts result IDs only—not caller-supplied names/scores. Template management/storage are administrator-only and private.
- Existing submissions, historical scores, result release, question authoring and pass-mark settings are unchanged. Existing downloadable certificates are not retroactively modified when settings change.

## Related paths checked
- QuizBuilder and QuizTaker: existing pass marks and completed-at records are used without changing the assessment flow.
- Kobo scoring/configuration and external-quiz-sync: certificate reads consume their saved scores; no new rescoring or invented keys.
- Release-quiz-results: email remains a separate action; certificates are not silently emailed.
- Template upload/reuse, per-quiz settings, candidate RPC, private storage and PDF generation: all new access paths enforce the same quiz-administrator gate.

## Verification
- Four focused rule tests: exact threshold/equality, unfinished/invalid scores, placement bounds and long-name fitting; existing import/knowledge/answer-detection/save regressions also pass (35 tests total).
- Signed-in real UI upload of a temporary PDF template, private save/reopen, native and imported qualifying names, successful two-page certificate download, and disabled below-threshold participant.
- Generated PDF rendered to an image and inspected; extracted text confirms accented name preservation and exclusion of the failing participant.
- Direct generation of a below-threshold participant rejected; raising the test quiz pass mark also rejects previously eligible selections.
- Kobo passing result generated; a participant with an old passing result and a newer failed result remains ineligible.
- Template reused through another quiz's UI, placement adjusted and saved; original quiz placement stays unchanged.
- Ordinary test user denied recipient reads, generation, template writes and private artwork upload.
- Desktop/390px phone template editor inspected. Temporary test quizzes, results, templates and artwork removed.
- Browser verification used an isolated current-Cloud connection override; generated application connection files/settings were untouched. Published-site behavior and physical-device download/share are not verified.