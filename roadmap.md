# Roadmap

## Move the app to the new Supabase database (user's decision, 2026-12-27)
- [x] Rebuild every table, rule and helper in the new project: applied 2026-12-27 with `scripts/db-rehearsal/apply.py` (534 steps); live project has 284 tables, 1,021 rules, 59 storage rules; types regenerated, build OK.
- [x] Storage buckets (15, 8 added privately on 2026-12-27) and all 87 server functions deployed to the new project; fallback URL repointed.
- [ ] Still missing in the new project: scheduled jobs created outside the history (brain-train, WhatsApp/SMS reminders and others), secrets DSS_AI_GATEWAY_KEY, PAYSTACK_SECRET_KEY, GOOGLE_SHEETS_API_KEY, GOOGLE_SHEETS_ALLOWED_IDS, GOOGLE_MAIL_API_KEY, sign-in provider settings (Google, email hook), profile/role for the one existing account.
- [ ] Copy accounts and records from the original database — waits on the user's export file (More → Database → Manage → Settings → Export data, a `.backup` archive that keeps password hashes; storage files are downloaded separately from More → Storage). Rehearse the restore on the throwaway Postgres first, then load data only (structure is already built). Not confirmed that the export screen still shows now that an external Supabase is connected.
  - 2026-12-30: the owner says the export is too large to attach in chat. Checked the connected database: the missing records are not in it (2 beneficiaries, no audit trail to rebuild from, 6 stored files) and the original backend does not answer. Private bucket `restore-import` (no policies, service key only) created so the owner can upload the `.backup` and the storage folders from the Supabase dashboard; load from there once present.
- [ ] Data completeness check 2026-12-30: the user loaded their export themselves and most records are in (accounts 782, microplan 33,772, form submissions 2,109, eye reports 216, IRF 715, Bloomberg 2,083). Not in: the beneficiary register (8 on 21 Nov, now only 2 made after the move; 6 livelihood assessments, 1 verification and 1 MDA treatment point at missing people), and 128 tables are empty with no way to tell from here which held rows. Waits on the user's `.backup` export file to compare and load what is missing.
- [ ] Stored files: 11,925 in the original, 6 in the new storage. Put back 2026-12-30 from the user's attachments and checked byte for byte: chat voice note, facility logo, UPRP training photo (its link repointed to the new storage). Records still point at about 7,191 Bloomberg pictures and 1,558 IRF pictures and consent forms that are absent; owner avatar and HANDS Staff group icon still point at the old storage. Five attached files (one PDF twice, two PNGs, one JPG) have no record naming them and are held, not uploaded, until the export shows where they belong. Waits on the user's downloaded storage folders (too large for chat: upload into the Supabase Storage screen keeping folder names) — then verify against the records.
- [ ] Scheduled runs for `send-whatsapp-reminders` (07:00 UTC), `send-sms-reminders` (07:05 UTC) and `brain-train` (every 30 min, 48/day): all three answer 200 on the new project with the `x-worker-secret` header and 401 without it (checked 2026-12-27). Database-held HTTP schedules are not used on this backend; waits on the user's choice of an outside scheduler, then a new `CRON_SECRET` the user can copy into it.
- [ ] Confirm the type errors are gone, the preview signs in and loads records, then publish. Do not publish before this.
- [x] Published 2026-12-30 at the user's request: www.amehnities.org and handscollect.lovable.app now serve the current version on the new database, and both answer the phone's `/api/public/mobile/*` addresses (version 200, places 200, home 401 without sign-in). A real submission from an installed phone to the live site is still to be seen.
- [x] Profiles restored 2026-12-30 (`scripts/db-rehearsal/restore-profiles.sql`): 774 rebuilt from sign-up details, project assignments and the audit trail; 779 of 781 accounts now have one (the other 2 are on the deleted-accounts list). 716 approved and on, 58 kept switched off as last recorded, 5 pending. Dry run as a restored field worker under the live rules: form submission saved and picture stored, then undone. Not recoverable from the new database: quiz-access and co-owner flags (all off). Only 2 sign-in identities exist; a real restored person's sign-in was not exercised.

## Web and phone working as one (health check 2026-12-30)
- [x] Returning devices opened the web app looking signed in with nothing behind it: a sign-in saved for the earlier database was taken for the current one, and Sign out could not clear it. Now only the current database's saved sign-in counts and older ones are removed at start-up (`src/lib/auth/storedSession.ts`, tested; reproduced on the live site, fixed in the preview).
- [x] The web app's start-up steps had not run since the TanStack upgrade (`src/client.tsx` is never used by the framework): queued offline forms and pictures did not resume at start-up or reconnect, the evening submission lock, error capture and stale-file recovery were off. Now loaded from `src/router.tsx` and kept in the published build by `package.json` `sideEffects` (which had also dropped them); published and confirmed on both live addresses.
- [x] Activity tracking no longer sends requests as a signed-out visitor. Failed sign-ins and ordinary members' activity were never recorded by the surveillance log's rules (administrators only) — owner's decision whether to record them.
- [x] Live site as a test phone (two QA device entries re-joined, read only): join, project, forms, special forms, Kobo list, quizzes, records, follow-up lists, ward places all answered. No test entry was sent.
- [ ] Still open: installed phones need an app version built after the database move; web offline opening (no offline worker since the upgrade) waits on the owner's decision above; reminders have no WhatsApp/SMS credentials in the new database and the record-quality training last saved on 27 Dec, so the outside schedule is not confirmed running; signed-in web pages were not walked through (no account available to the check).

## Native mobile app (Forms + Longitudinal Beneficiary Records)
- [x] Special-form review correction: Bloomberg Register Available starts on, matching the web default and saved value; explicit off/on selections checked in isolated Quick view and covered by a regression. No live records changed.
- [x] Upgrade the project to TanStack Start (done; publish after review).
- [x] Add the native app limited to Forms and Longitudinal Beneficiary Records for projects with records set up.
- [x] Records tab: Livelihood pathway, vulnerability assessment, home verification, stages and follow-up lists; GAD-7 / PHQ-9 open as their own form. Livelihood saves not yet exercised with a livelihood-permitted account on live data.
- [x] Special forms on the phone: Bloomberg, BMZ checklist, Eye Health daily report, See Clear checklist, SARMAAN checklist and the four SAIRF forms download, fill offline and send (rules tested; not yet sent from a signed-in account, which this backend does not allow from the sandbox).
- [x] Added ACSM Indicator Reporting, SBC Indicator Reporting, WG-SS patient screening, Eye Health daily outreach figures and correction of an existing day; rules tested. Corrections are entered afresh, without loading earlier figures. Signed-in sending and physical-phone checks remain unverified.
- [x] Review fix: registration keeps question pictures when the patient photograph upload is interrupted; a regression exercises the real send queue, retries the same registration ID and completes picture attachment. All 113 mobile tests pass; mobile typechecks/lint and app check are clean.
- [x] Phone storage reliability: entries kept one per item, failed reads never taken for empty, unsaved entries reported, Android storage limit raised (needs a new app build); tested with a failing and a full store, and in Quick view. Not exercised on a physical phone.
- [x] WG-SS patient screening inside the Eye Health daily report (up to 10 patients per report); rules tested, form tried in Quick view; sending from a signed-in account not exercised.
- [x] Review fix: Eye Health corrections recount earlier WG-SS screenings even without new patients; reports without screenings retain manual disability totals. Handler regressions cover recount and read/save failures.
- [x] Special forms drawn as their web versions on the phone (2026-12-30): header band with logos and pictures, the web's steps, section headings and icons, coloured choice buttons and chips, tables with totals, live scores (BMZ compliance, See Clear section scores, SARMAAN deployment and awareness rates, Bloomberg and Eye totals). Scores tested against the web's own functions; every form looked at in Quick view, phone set to light and dark, with sample copies. Not rebuilt from the web: Bloomberg's selected-school details card, the Eye report's facility/outreach switch (outreach figures follow the facility ones instead), the web's "submitted" screens, and the Kobo sync buttons. Needs a new app version on installed phones; not checked on a physical phone.
- [x] Geospatial Microplanning form on the phone drawn and behaving as the web form (2026-12-30): renamed, illustrated numbered sections and step track, year/campaign defaults, place change empties what depended on it, facility/settlement/bank "search or add" with GRID3 positions, automatic totals and distances, trachoma switch, any number of CDDs, web's saved words. Walked through in Quick view light and dark with a sample copy; entries reach the dashboard through the table the dashboard already listens to. Not carried over: typing latitude/longitude by hand and the CES Locator autofill panel. Needs publishing and a new app version; ward lists on the live site and a real entry appearing on the dashboard are unverified.
- [ ] Rebuild offline use for the web app, the Android collector build and self-hosting, which expected the old static build — waits on the user's decision.
- [ ] Web offline opening is switched off for publishing (2026-12-30): `offlineAppPlugin()` is defined in `vite.config.ts` but not in the plugins list, and `public/sw.js` is again the worker that retires saved copies. To finish: add `src/lib/appWorker.ts` (register on the published site only), wire the Update button, fix the four picture-queue gaps (account tag, backoff, lost acknowledgement, two tabs), test offline, then put the plugin back and delete `public/sw.js`.

## Precise Out-of-State GPS audit judgements
- [ ] Separate individual location judgements from team repetition; distinguish coordinate-order review, unresolved GPS destinations, missing accuracy and clear polygon mismatches with specific evidence and next actions.
- [ ] Reflect the refined judgements consistently in the audit register, map evidence and complete CSV without changing source records, permissions or deferred loading.
- [ ] Add focused rule/export/presentation regressions and verify the actual served audit on desktop and phone.

## Checklist whole-word headers and centred pie labels
- [x] Wrap every Checklist table heading by complete words, including sortable and multi-line headings, with professional alignment and no clipping.
- [x] Centre percentages inside sufficiently large pie segments using radial/arc clearance; retain small-segment values in the legend and a concise total in the donut centre.
- [x] Verify 199 Checklist regressions and actual served real-component desktop/390px phone layouts: both pie distributions show centred labels with clear centre totals; all nine Household Coverage headings pass whole-word, wrapping, overflow and full-text checks, including sort controls. No page overflow or runtime errors. Temporary verification route removed. Full signed-in live-data dashboard and physical devices not rechecked.

## Checklist exhibit labels, tables and bars
- [x] Keep every donut percentage and centre caption clear of ring edges at narrow and wide card sizes; individual percentages remain in a container-aware wrapping legend.
- [x] Apply the supplied navy/teal exhibit treatment to all Checklist dashboard tables and bar charts without changing values, sorting, drill-downs, access or progressive loading.
- [x] Verify 197 Checklist regressions and actual served real-component desktop/390px phone layouts: complete long labels, protected donut centres/legend percentages, clean bars, styled tables, working drill-down, internal table scrolling, no page overflow or runtime errors. Temporary verification route removed. Full signed-in live-data dashboard and physical devices not rechecked.

## Checklist dashboard 3D charts
- [x] Apply lightweight, non-animated SVG 3D styling to every Checklist dashboard bar, donut, geographic and trend chart without changing data, filters, drill-downs or deferred loading; no WebGL or animation workload added.
- [x] Replace truncated chart category and legend text with fully wrapping labels; narrow vertical charts become horizontal 3D rankings to prevent collisions. Actual served chart desktop/390px phone checks passed with long labels, no ellipses/clipping/overflow/page errors and working drill-downs; 191 Checklist tests passed. Temporary verification route removed. Full signed-in live-data dashboard and physical devices not rechecked.

## Owner and Co-owner exclusive pages
- [x] Apply mandatory visibility and direct-entry restrictions to the twenty requested pages, overriding administrator and page grants; remove them from grant pickers and mobile Dashboard navigation without changing unrelated pages or saved grants.
- [x] Verify 68 passing tests and clean app check; actual served Sidebar shows all twenty only for Owner/Co-owner scenarios and hides them for administrator/user scenarios. Real app direct URL checks for Dashboard, Geocoding, LQAS, Sign Language, Security Audit and Coverage 3D deny an isolated non-owner administrator even with explicit grants. Browser fixtures did not change real accounts, permissions or records; live multi-account sessions and physical mobile devices not checked.

## ProMIS integration
- [x] Polish readiness, preparation guide and secure authorization explanation; neutral programme icon used pending official ProMIS artwork. Actual served module desktop/390px browser guide expansion/navigation and blocked connection/sync controls passed; 39 focused tests passed and app check clean. Full authenticated Integrations navigation not exercised. Actual CBM-approved guide, configured consent flow and official logo remain unavailable.
- [x] Add isolated ProMIS connection card and empty workspace with schema and sync views. Served module desktop/390px browser controls and prerequisite gates passed; focused regression tests passed and app check clean. Full authenticated Integrations navigation not exercised; no external calls, records, credentials or access changes.
- [ ] Connect approved CBM authentication, discover real schemas, mirror private data/documents and enable supported sync — awaiting CBM integration documentation and authorized connection. Do not invent endpoints, source layouts or live results.
- [x] Public documentation search (2026-12-15): ProMIS public page reaches Microsoft organizational sign-in; NGO Online's CBM case study confirms its implementation, and vendor technology pages describe Azure/SharePoint and integrations. No approved CBM API contract or sync specification found in searched sources; no ProMIS connection available in the workspace. Connection and sync implementation/testing remain blocked on CBM-approved interface documentation and authorization, not inferred Microsoft scopes or another PROMIS product's API.

## Project assignment and MDA Lens enforcement
- [x] Complete assignment loading and verified single/bulk project saving; failed assignment reads show a retry warning.
- [x] Enforce project/geography/campaign evidence across primary and secondary Microplanning tables and Checklist feed/media; gate nested exports in both workspaces and preserve ordinary/admin exemptions. Both affected server functions deployed.
- [x] Verify 473 passing regression tests (three optional pyxform tests skipped), live restrictive policies, rejected unsigned/invalid server requests, actual single/bulk User Management with isolated network fixtures, and real Lens navigation/filter/read-only/export controls in the development harness; build OK. No live accounts or settled records changed. The requester's authenticated account cannot open live User Management, so real administrator assignment saves and real scoped feed delivery remain unverified. Shared feed rows without project evidence are deliberately excluded from a project-restricted Lens.

## Restore previous Pegman viewer
- [x] Restore the pre-quality-upgrade viewer, wider official/contributed coverage search, original controls/layout and loading behavior; remove HD/detail changes while retaining authorized Google loading and Checklist satellite actions.
- [x] 185 related tests passed; build OK. Ordinary/priority/overview captured-point satellite, zoom/return, Pegman entry controls, close/reset and phone checks passed. Live Google Street View is not testable from localhost; the user must confirm restored panorama coverage in preview.

## Shared Street View quality
- Superseded by the owner's request to restore the earlier Pegman viewer; do not reintroduce the rejected 50m outdoor-only search or HD controls.
- [x] Apply supported 50m outdoor nearest lookup, full-width native rendering, zoom 1, disabled address/road labels/motion tracking and HD/detail zoom 4→1 without changing map markers. Google controls native tiles, renderer, supported zoom and date selection; no forced WebGL, resampling or false newest/max-resolution promise.
- [x] Add cancellable, bounded lookup/status readiness with two renderer frames and native-DPI/size resize notifications. 189 related tests passed; build OK. Desktop DPR2/390px phone viewer shell, fullscreen/close/reopen/Escape and ordinary/priority/overview satellite map interactions passed. No documented panorama tile-completion event exists; progressive refinement remains Google-controlled. Live Google panorama quality, HD rendering and physical devices remain unverified in the sandbox.

## Checklist map satellite and Pegman
- [x] Add polished on-demand imagery actions to shared map popups, retaining original GPS selection for overview clusters, including the Intelligence map.
- [x] 183 Checklist tests passed. Shared served maps verified with ordinary/priority/25-capture overview points: exact GPS, bounded selector, lazy satellite requests, live Esri imagery, zoom/return, Pegman controls, close/reset and 390px phone layout. Google Street View rendering is not testable from localhost; full live-project performance and physical devices remain unverified.

## Authorized street imagery
- [x] Replace legacy Google key loading with the managed Google Maps connection and bounded authorized loading.
- [x] Tear down rejected/unavailable street panoramas and explain alternate imagery; preserve satellite view. 179 tests passed; build OK. Real Esri satellite/metadata, zoom, refresh, CSV, paging and desktop/phone checks passed. Google Maps rendering and authorization cannot be verified from localhost in the sandbox; user preview verification remains required.

## Checklist community corroboration and imagery
- [x] Add explicit, bounded OpenStreetMap community checks with evidence links, ambiguity and source timestamps; include checked evidence in complete CSV.
- [x] Add lazy satellite/pegman inspection, current imagery metadata and refresh without dashboard-loading requests.
- [x] Verify rules, failure handling, downloads and desktop/phone presentation; preserve existing Checklist maps. 177 Checklist tests passed, with the latest evidence changes rechecked in 12 focused tests. Representative 13-finding paging, CSV, OSM containment/failure, live satellite metadata/tiles, zoom 18–23, refresh, desktop/390px phone and existing map/ward-worker checks passed. No automatic community/imagery requests on opening the audit. Live OSM was rejected from the sandbox; controlled responses verified behavior, not live community coverage. Google Street View was not exercised in the sandbox, and full live-record/physical-device performance remains unverified.

## Verified Checklist ward investigation
- [x] Add bounded online GRID3 polygon-containment evidence with source IDs, uncertainty and offline fallback; distinguish community proximity from confirmed ward location.
- [x] Clean empty staff fields, add actionable evidence-based investigation recommendations, and verify rules, downloads and desktop/phone presentation. Live GRID3 resolved representative GPS to Taura ward (feature 4270, source date 2026-10-16) with an explicit near-edge qualification. Desktop/390px phone, all-evidence CSV and controlled polygon containment checks passed; full live Checklist records and physical devices were not rechecked.

## Checklist map field details and priority visibility
- [ ] Add click popups with Independent Monitor/Supervisor names and relevant field details on every Checklist dashboard map.
- [ ] Keep Not Started, Halted and explicit Not offered points visible above ordinary clusters at every zoom without unbounded DOM markers; verify desktop/phone interactions and regressions.

## Remaining Checklist loading recovery
- [x] Bound silent-worker preparation, terminate failed/stale workers, fall back to yielding batches and expose dashboard/raw retry actions; prepare community CSV only on explicit download.
- [x] 137 tests passed and build OK. Full saved live-feed replay (11,220 submissions / 83,782 interviews) rendered every deferred section and page tab; raw tab 0.36 s, first snapshot 20.6 s, 15,887 DOM elements. Phone sorting/width checks completed. Actual dashboard interrupted-preparation → Retry → restored snapshot verified on desktop/phone without page errors. Final saved-cache reopening was not certified: the walkthrough remained on Forms after navigation, so it does not establish a cache failure. Direct live connectivity and physical devices remain unverified.
- [x] Keep the previous dataset visible during refresh while correctly marking it as preparing; reject malformed worker datasets before they reach rendering.

## Daily LGA medicine-gap charts
- [x] Replace the primary community table with separate colourful daily LGA trend panels; remove monthly selection and retain downloadable reports/questionnaire access.
- [x] 130 Checklist tests passed; actual served charts verified on desktop/390px phone with representative records: daily counts, separate LGA panels, shared axes, missing-evidence breaks, six-panel paging, search, all-page/filtered CSV downloads, questionnaire review and no overflow/page errors. Build OK. Full signed-in live dataset and physical devices not rechecked.

## Checklist full-page rendering review
- [x] Exercise signed-in page using an authorized live-feed replay: all 11,220 submissions/83,782 interviews, every deferred panel, GPS/maps, raw-data/Studio/Medicine Accountability tabs, phone sorting and widths; no page errors. Latest full-data run: first KPI 14.53 s, raw tab 0.38 s, saved-cache reload with unavailable fresh feed 11.14 s; 15,760 DOM elements after all panels. No page errors or phone overflow. Unmodified live browser connectivity is not certified; physical devices and mobile cold reopening remain unverified.
- [x] Remove unnecessary raw-data normalization/export preparation, isolate sort updates, page photo thumbnails, bound cache mirrors and prepare full-feed/saved-cache records in workers with yielding fallbacks.
- [x] 128 Checklist tests passed and latest build OK.

## Checklist table sorting
- [x] Default community medicine gaps to largest not-offered count first.
- [x] Add consistent full-selection sorting to dashboard tables and detail views, retaining bounded paging.
- [x] 118 Checklist tests pass; actual served dashboard checked on desktop/390px phone with representative records: ranking, full-selection sort, paging, reset/reload, independent tables, questionnaire review, filtered CSV, safety/performance/register/GPS/duplicate/pair and analytical sorting; no page errors or phone overflow. Build OK. Full signed-in live dataset and physical devices not rechecked.

## Medicine-offer gaps over time
- [x] Add daily/monthly LGA/Ward/FLHF reports, explicit dated evidence and calendar-period comparisons with downloadable CSV.
- [x] 112 Checklist tests passed, including five new trend/date/export rules; actual desktop/390px phone downloads parsed and verified monthly/daily changes, administrative grouping, search scope, undated/unknown evidence and empty-download guards. No page errors/phone overflow; build OK. Full live-project dataset and physical devices not rechecked.

## Downloadable community medicine-gap report
- [x] Add Excel-compatible CSV of all matching community counts grouped by LGA/Ward/FLHF, excluding household identities.
- [x] Seven counting/report tests passed; actual Chromium desktop and 390px phone CSV downloads parsed with matching geography, exact counts/denominator/unknowns and no household identities. Search-empty download disabled; questionnaire interactions retained. Build OK. Full signed-in live dataset and physical Safari/iOS not rechecked.

## Campaign chapter colour coding
- [x] Coordinate chapter links and headings with distinct semantic light/dark palettes and selected-link styling.
- [x] Chromium desktop/390px phone checks passed: eight distinct colours, matching section headings, selected-link state, chapter jumps and chart expansion; adapted dark palette verified, no overflow/page errors. Selected-state text contrast ≥4.8:1 light and ≥6.2:1 dark; build OK. Representative data only, full signed-in live dataset not rechecked.

## Household medicine-offer gap review
- [x] Add scoped colour-coded community counts and full household questionnaire drill-down with bounded tables.
- [x] 105 Checklist tests passed, including five new counting/band tests; Chromium desktop/390px phone checks verified explicit no-offer counts, denominator/unknowns, geography search, full questionnaire paging/open/close and dashboard placement. Build OK; full signed-in live dataset and physical devices not rechecked.

## Treatment results reading order
- [x] Reorder existing panels: treatment status, household uptake, geographic gaps, reasons, detailed registers; retain individually deferred loading and calculations.
- [x] Verified exact panel order at 1280px desktop and 390px phone, treatment chart expand/close, chapter navigation and no phone overflow/page errors with 240 representative submissions; build OK. Full signed-in live dataset not rechecked.

## Checklist campaign-story arrangement
- [x] Group all existing dashboard panels into logical campaign chapters with clear questions and direct navigation, preserving calculations and progressive loading.
- [x] Verify all seven chapter jumps, snapshot navigation, chart expand/close and 390px phone width in Chromium with 240 representative parent submissions; all existing panel titles retained exactly once, 100 Checklist tests passed and build OK. Full signed-in live-project dataset and physical devices were not rechecked for this presentation-only change.

## Checklist duplicate-community review
- [x] Add scoped fuzzy community/FLHF matching, monitor comparison and Haversine distances without changing source records or initial dashboard loading.
- [x] Restrict results to repeated parent checklist submissions by Independent Monitors, exclude household interviews and other designations, and show monitor names clearly.
- [x] Verify matching rules, multiple-visit distances, cancellation, desktop/phone rendering and latest build checks: 100 Checklist tests passed; actual-worker Chromium checks covered strict exclusions, monitor filters/search, Haversine distances, internal phone table scrolling, 62.9 million paged pairs and clean teardown without page errors.

## Checklist loading regression review
- [x] Move newly added GPS boundary checks and shared-community grouping off the rendering thread; cancel stale work and isolate retryable failures.
- [x] Verify GPS lifecycle and existing Checklist regressions: 81 tests passed.
- [x] Full-size signed-in page walkthrough completed during the current review: all 11,220 live submissions/83,782 interviews, every deferred section, GPS/maps, page tabs and phone rendering; no page errors. Authorized live feed was replayed through the browser network for isolation; direct generated-client connectivity is not certified.

## Checklist map boundaries
- [x] Add shared real State/LGA/Ward outlines and zoom-dependent labels to both coverage maps and the household treatment map.
- [x] Verify sourced ward loading, State→LGA→Ward zoom transitions, buttons/wheel/reset, desktop/390px phone and teardown in Chromium using the actual served map components with representative local records and live GRID3 Dala polygons. All 79 Checklist tests passed. Full live-project dataset and installed-device behavior were not rechecked; ward loading requires connectivity and shows sourced availability, never invented boundaries.

## Checklist dashboard performance
- [x] Normalize the full live payload off the interaction thread and keep below-fold charts/tables from mounting prematurely.
- [x] Page large checklist tables, reuse fuzzy name indexes, and fix chart animation/label rendering.
- [x] Refine every Checklist dashboard chart and polish visual consistency, readability and responsive presentation.
- [x] Verify all 11,220 live submissions and 83,782 respondent interviews across every dashboard section, date filtering, 69 focused tests and build. Full-scroll DOM fell from 304,447 to 13,234 nodes; cumulative measured long tasks from ~86 s to 5.65 s, with no page errors. A separate optional interaction-harness retry timed out during test-cache setup, not in an app control; chart drill-down and phone-specific assertions were not completed by that retry.

## Certificate email delivery
- [x] Connect event-driven certificate emails to authorized participant addresses: native scoring wrapper, verified Kobo events/replay, external sync/import and address-save trigger; shared PDF renderer, private seven-day links, current threshold/latest-result checks and managed event-key deduplication. All six affected functions deployed.
- [ ] Send the branded account test to amehjoey1@gmail.com and verify real certificate delivery — notify.amehnities.org is Verifying DNS (2026-12-08); 0 templates/settings/contacts are saved, so real delivery also needs the owner’s artwork and confirmed recipient addresses. No email has been sent this turn; once Active, use More → Emails → Auth emails → Send test and the quiz Email recipients button for existing results.
- [x] Verify 47 focused/regression tests, successful deployment, unsigned-caller rejection, arbitrary-email rejection and missing-template safeguard. Actual signed-in Email recipients checked on desktop/390px phone using isolated current-Cloud connection forwarding; managed generated client untouched. Build OK. Inbox delivery, native completion through the new wrapper, real Kobo/provider delivery and physical-device behavior remain unverified while sender/template/contact prerequisites are absent.

## Quiz training analytics
- [x] Add evidence-qualified pre/post progress, pass transitions, question learning gaps and automated training actions for native, Kobo and imported results; latest chronological pairing, per-quiz thresholds, no invented answers or causal claims.
- [x] Verify per-quiz and all-assessment views, exports, data freshness and focused analytical rules without changing quiz permissions: live Kobo 72 pairs/+8.6 pp, native 14 pairs/+6.6 pp, temporary imported two pairs/+10 pp updating to three/+16.7 pp; four-sheet Excel validated, desktop/phone inspected, temporary records removed. Published site and physical-device behavior remain unverified.

- [x] Add reusable private quiz certificate templates, adjustable name placement and administrator-only PDF generation using the current quiz threshold. Signed-in PDF upload/save/reopen/download verified; native, imported and Kobo results qualify only at/above the exact pass mark, newer failed results and raised thresholds reject generation, template reuse preserves per-quiz placement. Ordinary users denied recipient reads/generation/template writes/uploads. Desktop/phone and rendered accented-name PDFs inspected; 35 focused tests pass. Temporary quizzes/results/artwork removed. Published-site and physical-device behavior remain unverified; email/self-service issuance not added.

- [x] Complete Kobo quiz saving and editable source-answer detection. Live connected Kobo schema: 70/70 keys detected across seven sets, without changing existing records. Temporary two-set UI import/save/reopen verified retained overrides through polling/reimport and source-key restore; token/secret reads remain denied and temporary records removed. All 31 focused tests pass. Browser used an isolated current-Cloud connection override; published-site connection/release remains unverified and the updated screen still requires publishing.

- [x] Fix thousand-row Geo Microplanning Excel imports end to end. Review now uses a frozen snapshot of fully loaded records, exact-before-fuzzy matching, numbered places kept distinct, saved-rows progress, and an explicit choice to import places without GPS. Signed-in 3,160-row test into a temporary project: 1,600 matched/updated, 1,500 new, 60 skipped, no duplicates, ~25 s, dashboard reached 3,100. Published site still runs the old upload until republished.

- [x] Fix complete-data Excel delivery: explicit save dialog, cancellable worker, shared low-memory styles, direct-click phone sharing and Open Excel fallback, and account/content-bound refresh handling. Signed-in isolated 6,500-record workbook saved on desktop and 390px phone; Open Excel also downloaded successfully, all 10 sheets/6,500 records preserved, ZIP integrity and cached formula-error scan pass, no page errors, page remains responsive. Delivery/lifecycle/personnel checks pass (23).
- [ ] Verify the corrected Excel download from a real Geo Microplanning project — current verified account cannot open Geo Microplanning; awaiting the user's answer identifying an account with access. No roles, records or permissions changed. Native iOS sharing remains unverified on a physical device.

- [x] Polish all 10 complete-data Excel sheets; add CDD/health-worker banking register, dated Nigerian bank directory, supported-code NUBAN checks, completeness/repeated-account review and editable-sheet validation. Signed-in real Trachoma export verified on desktop and 390px phone: 1,121 records and 1,480 personnel/facility assignments; all 12,067 formulas recalculate without errors or audit differences. All 26 focused tests pass; no source records changed. Prepared second-tap download avoids lost mobile activation. Account existence/ownership and unsupported institution codes still require bank confirmation; no live bank verification is claimed. Browser used an isolated current-Cloud connection override; generated client files untouched.

- [x] Add Excel-upload GRID3 GPS matching with scoped fuzzy search, confidence review, manual resolution for unmatched locations, preserved existing GPS and immediate import/dashboard refresh. All 26 focused/regression checks pass; real GRID3 community/settlement/facility coordinates imported into Kano RLM, saved values/provenance read back and dashboard showed 6 places, population 60,456 and 5/6 geotagged; temporary test rows removed (zero remain). Phone-sized review/apply/manual GPS and outside-LGA rejection verified. GRID3 cannot guarantee coverage of every place; no centroids invented. Browser verification required an isolated current-Cloud connection override because generated preview connection points elsewhere; generated files untouched.

- [ ] Restore the earlier ESPEN Crosscut Geospatial Microplanner heatmap treatment across every Geo Microplanning map, preserving current access, corrected location counts, FLHF markers and responsive/offline behavior; verify all map views and focused tests. Focused checks now pass (7/7: ESPEN landblock model + drawing + click tooltip + area-inspection suppression, LGA confinement, ESPEN map helpers); the canvas-drawing check was rewritten to stub jsdom's missing 2D context and to exercise the real click path instead of a bound popup. Live signed-in verification of all four map views is blocked: the hosted database is paused and cannot resume because the workspace has no Cloud credits.

- [ ] Revive the paused backend before any signed-in verification: `supabase--resume` refuses until Cloud credits are added (0.00 spendable for cloud this period; 300.49 used). This blocks the Geo map live checks, the mobile form-delete reopen test, and every migration/readback item below.

- [ ] Reconcile Geo Microplanning unique communities/settlements, record counts and GPS coverage; fix same-name settlement omission and inconsistent counts, test filtered real project dashboard.

- [ ] Verify selected blank/saved form deletion on mobile through full browser close/reopen, offline deletion, retained unselected answers, special-queue cancellation and server readback; fix observed failures.

- [x] Add KoboCollect-style Delete form with Saved Forms/Blank Forms tabs, search, Select All, Delete Selected and confirmation. Saved list includes Draft/Ready/Sent, legacy autosaves and special/collection queues; deleting blanks preserves answers, deleting saved forms cancels their local outbound copies and never deletes server submissions. Account isolation and active-send guards covered by 27 passing focused/regression tests. Signed-in real normal/special downloads verified: Cancel retains forms, selected special blank deleted offline with other blank/answers retained, selected Ready/Sent copies deleted offline, unselected draft reopens with original answer, sent server data unchanged; desktop/390px phone controls and confirmation checked, no page errors/build errors. All temporary local/server verification records removed. Physical installed-device testing remains unavailable.

- [x] Make offline form submissions wait in Ready to send until explicit selected sending online. Saved/device/legacy/special-table and Eye/Microplanning collection queues require selected IDs; recovery never resends missing rows. Search, checkboxes, selection totals, connection state, retained failures and mobile Send button above navigation. Signed-in browser verified offline draft finalization, 25-second reconnect with zero server rows, one selected send with matching server answer, unselected form retained and Sent readback. Temporary entries removed; focused queue and isolation tests pass.

- [x] Verify selected/updated forms after closing/reopening and include accessible special collectors. Fixed refresh pruning of newly downloaded special forms; separate account-scoped special grants, deterministic versions and retained See Clear schema. Browser process closed/restarted with the same device profile and backend blocked: selected real form, selected updated definition and See Clear collector remained available and special filler reopened. Published custom-domain PWA shell also reopened fully disconnected after browser close. Download list resolves all RLS-visible project collection forms plus permission-filtered built-ins; dashboard-only entries omitted, online-only tools labelled honestly and original submission destinations retained. Physical iOS/Android installed-device testing remains unavailable here; the browser checks do not certify a particular phone installation.

- [x] Connect user-selected form downloads and disable automatic definition downloads on boot/sign-in/list/creation/realtime/reconnect. Freshly authorized selected IDs only, atomic encrypted updates, saved-answer/account preservation. Signed-in real temporary forms verified: no automatic download after 35 seconds, one selected form only, update indicator without replacement until selected, phone fit, offline draft save/reopen/finalize, Ready to send → automatic reconnect → Sent with matching server answer and no duplicate after another sync interval. Temporary forms/submissions removed. Physical installed-device cold offline reopening remains unverified.

- [x] Automatically download server-authorized forms after online sign-in and replace only changed/new definitions on realtime/reconnect/focus/polling. Account-scoped encrypted library, Download form and Ready to send retained. All 33 focused checks pass; signed-in browser verified 17 definitions, unchanged no-rewrite, realtime replacement, offline capture, automatic reconnect delivery, one server row, live queue clearing and Sent readback. All temporary server records removed; preview build OK.
- [ ] Finish dashboard-count verification for automatically synced forms: the test's independently imported generated client returns PGRST202 for visible_form_submission_counts despite the function existing with authenticated grants. Recreating the existing function and backend restart did not resolve that test call; database recovered and diagnostic records were removed. Actual submission storage and Sent readback passed. Do not alter managed client configuration or weaken access to bypass this signal; installed-device cold offline reopening also remains unverified.

- [x] Make QR/reopening, shared offline forms, Dashboard and Records caches consistently account-scoped; preserve pending submissions, reject stale account completions and verify restricted/all-project access.

- [x] Test offline Forms lists for administrators and ordinary users with limited/all-project access: all four automated scenarios pass (13 tests total), including failed refresh, separate-account caches and removed access. Live Abba Babagana membership is Accelerate only; signed-in Forms matches, true disconnected selection works, and cached reload with data requests blocked preserves only Accelerate. Other three real-account scenarios were not rerun this turn; full disconnected installed-device reopening remains unverified. No grants or records changed.

- [x] Restore individual administrator-accessible projects in the Forms selector using server-verified access; ordinary users remain membership-only. Nine tests pass; signed-in Super Admin sees all 16 individual projects and selects Accelerate; the same list survives reload with data requests blocked and offline status simulated. Full disconnected preview reload cannot load the development shell; physical installed-device reopening remains unverified. No grants or records changed.

- [ ] Restrict Forms projects and their visible forms to the signed-in user's memberships, retain a separate verified offline cache, and test account isolation and refresh/removal behavior.

- [ ] Sweep every Geo Microplanning presentation path for readable text, including differently built map popups, chart tooltips, tables, dialogs, forms and exports; keep other app pages and all records/access/settings unchanged.

- [x] Correct Geo dashboard contrast: complete scoped dark theme, brighter semantic/status ink, readable tables and medicine controls, subdued banner surfaces and map-root OSIRIS colors. Eight regressions passed; 59 rendered labels/controls passed 4.5:1 contrast checks under both surrounding themes, dropdown and 390px layout checked without page errors. Signed-in real-data check remains blocked by the available account's Access Restricted result; no permissions or records changed.

- [x] Match the supplied Geo UI reference with a scoped dark GIS console, vivid indicators and an on-demand map beside operational panels. Live project values, desktop/phone layouts, Security theme and map teardown verified; 19 regression tests passed, no page errors. Records and access unchanged.

- [ ] Proceed with the requested safe migration (2026-11-21 05:50 UTC): Cloud readiness rechecked successfully; no other accessible owned project in this workspace and no candidate database backup uploads found. At 05:51 UTC the destination-access answer repeated the database address, not a separate Lovable project link; authorized destination access is still unavailable. Await the separate destination-connected project link and supported source/destination database exports plus separate private-file backups. Authorization to proceed does not satisfy these safety gates; no imports, production switch or Cloud removal performed.

- [ ] Perform a read-only Cloud/destination Amehnities comparison and verify backups before migration: completed live Cloud baseline at 2026-11-21 05:37 UTC (276 public tables, 778 accounts/776 profiles, 14,028 microplan rows, 64 eye reports, 11,925 private file objects; 2 accounts without profiles, no repairs). Saved docs/migration-assessment-2026-11-21.md and SELECT-only docs/migration-read-only-inventory.sql, with user-facing Files copies. User is unsure whether the destination has another Lovable project; owned-project name search found no match, not proof of absence. Destination comparison waits on authorized access/sanitized inventory; backups wait on supported Cloud export, separate file downloads, destination backup and disposable isolated restore environment. No backup artifact supplied, no backup verified, no restore or production changes made.

- [ ] Move all Amehnities operations from Lovable Cloud to the user's own managed backend without losing records, accounts, private files or offline queues. Preparation inventory complete: 81 function entry points, 416 Supabase-layout SQL files and 69 Drizzle-layout SQL files; these are source counts, not verified live deployment counts. Destination address received on 2026-11-21; user confirmed it already contains Amehnities data. Reconcile both copies without overwriting destination-only records, accounts or files, and review conflicting IDs/edits before merging. Blocked on authorized destination access/verified backups/collision strategy, a supported Cloud database export, separate storage downloads and replacement service credentials. Do not restore into the nonempty destination or switch production before isolated verification. Keep production unchanged until a separate destination passes read/write, access, media, offline replay, Kobo/webhook, scheduled-task and AI checks. See docs/backend-migration.md.

- [ ] Automatically unify Eye Health dashboard facility spelling variants across filters, performance, trends, WG-SS, maps, exports and trajectories on realtime data changes. Confirmed BMZ has 14 Gumel reports under five name variants and 15 Hadejia reports under two variants. Preserve original reports and totals; match within project/geography, respect distinct facility IDs, and leave ambiguous matches separate. Implementation and verification parked at the user's credit-budget stop.

- [x] Upgrade GPS findings download to a colourful four-sheet WHO-inspired workbook with embedded boundary map, legend, source and verification guidance. Analysis/compression use a cancellable section worker; map drawing yields and prepared-file delivery retains mobile activation. Real Accelerate download verified (two findings, original GPS, nonempty PNG, no formula errors); desktop/phone layout and Coverage navigation checked without page errors. All 257 Microplanning tests pass (three optional tests skipped), build OK. Native iOS share-sheet and physical Excel printing remain unverified.

- [x] Settlement phone/desktop light/dark checks done on 46 real settlements: zoom focuses main group (far-GPS points flagged, not moved), tap/hover details, scrolling, no blank-area inspection. Samia A/B GPS needs field re-capture.

- [x] Finish readable full settlement hover/tap details: geography/GPS, own census/households/source, conditions, ages, disability and individual CDDs; bank accounts only on explicit popup. Desktop light/dark full content and wheel scrolling verified, 245 regression tests pass. Bounded phone layout implemented; final phone interaction verification remains partial. Local browser checks needed an isolated live-connection override because the managed generated client references a different backend; auto-generated files untouched.
- [x] Deploy latest ODK-validated v2026.11.16f to the connected Trachoma MDA Kobo asset; current and deployed versions match, REST Service active, all four original submissions retained. Reprocessed four genuine Kobo submissions successfully, zero failed, eight scoped rows/two settlements remain with no fabricated submissions. Nine deployment tests pass. Collectors must download the updated form; a fresh post-deployment collector submission remains unverified.

- [x] Add CDD Census/Census Update to in-app, generated exports and latest Kobo population sources (including settlements), using the same cdd_census_census_update value. Published v2026.11.16f to latest download; full ODK validation, seven workbook tests and 13 focused sync tests pass. Signed-in phone/desktop light/dark selection persists after another field changes; exact downloaded workbook choice verified. Upload/redeploy on KoboToolbox remains required; no live records changed.

- [x] Correct latest Kobo settlement form: parent terrain/access/security only for community-only entries; unique-person disability total once inside disability section. v2026.11.16e published to the Super Admin latest download, signed-in menu and exact hosted workbook verified; full ODK validation and six workbook tests pass, 239 Microplanning tests pass (3 optional checks skipped). Stable field names, choice codes and details_v1 keep the deployed receiver compatible without changes. Genuine delivery remains dependent on uploading/redeploying the workbook on KoboToolbox and making a real submission; no project records changed.

- [x] Fix missing settlement layer: make scoped GPS pins discoverable, stable during map redraws and show each settlement's own population/CDD on hover and tap; verify real saved settlements, layer controls, phone/desktop light/dark and linked realtime changes.

- [x] Add full settlement-specific Kobo population, households, disability, terrain/access/security, source, leadership, CDD banking and notes; versioned settlement measure scope prevents parent census duplication. Latest Super Admin download updated; full ODK validation and three workbook tests pass, 235 Microplanning tests pass. Live deployed receiver save/retry/remove/restore and GPS rejection verified, both settlement populations/CDD accounts read back with correct categories and disability; phone/desktop light/dark checks passed. Verification records removed. Upload/redeploy latest workbook on KoboToolbox to begin real collector submissions.

- [x] Sync nested Kobo settlements to separate scoped rows with precise GPS and project attribution; retain community census/cohort/household/disability counts only on the parent, shared banking/CDD/access fields preserved. Shared normalization plots children at settlement GPS; cohort completeness excludes child rows and Communities counts distinct places. Deployed receiver validates every nested GPS and removes stale settlement rows on edited community repeats. All 232 Microplanning tests pass (3 optional converter tests skipped); final 15 focused tests pass. Signed-in live receiver save/retry/repeat removal/restore and missing-second-GPS rejection verified; realtime dashboard shows East/West rows, desktop/phone light/dark inspected and desktop table width corrected. Zero test entries remain. No existing nested submissions were found to backfill; genuine KoboCollect delivery requires uploading/redeploying the latest form.

- [x] Update the latest downloadable Kobo XLSForm with settlements repeated inside each community and mandatory GPS for both levels; community-only entry remains possible. Five rule tests and 16 existing intake tests pass; full pyxform/ODK validation passes; unchanged MDA, banking, CDD and choice fields confirmed. Updated asset published through the existing Super Admin-only latest download. Kobo upload/redeployment remains the user's next step; no live submissions or dashboard ingestion changes were made.

- [ ] Align every Geo Microplanning map's State/LGA outlines to a verified government-provenance Nigeria boundary source; retain detailed shared geometry, visible line hierarchy, offline availability and existing scoped records; verify geometry and signed-in desktop/mobile rendering.

- [x] Correct updated Kobo XLSForm ingestion, map legends and dashboard values: shared choice normalization, nested repeat discovery, configured per-community mappings, awaited realtime refresh and linked-dashboard columns; 53 existing seasonal-access rows corrected without changing counts. All 218 Microplanning tests pass. Authorized live receiver save/retry and open-dashboard readback verified population 1,394, PWD 9, child cohort 180, two individual CDDs and FLHF bank; mapped terrain legend shows Mountainous 1. Temporary rows removed, no page errors, preview build OK. Actual fresh Kobo-side delivery was not submitted from KoboCollect during this verification.

- [x] Migrate all 35 BMZ inline-photo reports to checksum-verified private storage with revision-guarded replacement; seven already stored reports untouched. All 42 reports remain, zero inline photos, attachment metadata 17 KB. Live dashboard shows 42 edit controls without submission-load errors; migrated report reopens and its privately signed source image renders, private retrieval returns 200. 105 Eye tests pass, preview build OK. Original image bytes and labels preserved; dashboard does not fetch photo binaries. Future account-free intake conversion is outside this remaining-photo migration.
- [ ] Add validated, reviewed LGA workbook imports into a public land-feature catalogue and map labels; publish only sourced geographic features, never private report, banking or person data. Existing workbooks contain reference settlements but no verified nearby building/land-feature rows from the unavailable public lookup. No catalogue or imports created. Paused at the user's credit-budget request.

- [x] Retain the shared updated-Kobo → scoped realtime rows pipeline for all Geo maps; add blank-area clicks to Planning/ESPEN, Map, Routes and OSIRIS views, satellite/hybrid inspection and attributed permitted-LGA Excel exports. Actual blank click, real Accelerate/Yobe satellite roofs, 554-row workbook download and desktop/phone fit verified with no page errors; 212 Microplanning tests pass and preview build OK. Public land-feature lookup was unavailable during verification, so habitation stays unknown; missing reference populations stay blank. No project records changed. Genuine delivery after Kobo upload still needs a real submitted form; no complete settlement census or verified uninhabited-land dataset was supplied.

- [x] Connect the updated Kobo XLSForm to validated individual CDD/FLHF banking and independent Trachoma 1–9 counts; match all 994 bank codes and repair old workbook age/leader/phone/GPS aliases. Receiver and registration/backfill deployed; 50 regression tests pass. Authenticated live receiver test saved both CDD accounts, custom banks, FLHF account and all six age counts, repeated delivery kept one ID, and the open dashboard updated without reload; invalid CDD in a second community returned 400 with zero rows saved. All temporary entries removed. Actual delivery from an uploaded/redeployed Kobo form awaits that form and a genuine submission; existing REST Service registration remains required.

- [x] BMZ Outputs & Outcomes reopens instantly from in-session and saved results; fast delta refresh first, deletion reconciliation deferred until live updates connect. 103 Eye tests pass; live timing not measured.

- [ ] Exhaustively verify real CDD/FLHF banking create, edit, clear and fresh reopen, invalid-account rejection, offline draft/queued reopen and reconnect replay; remove only temporary verification records.

- [ ] Restore existing authorized Microplanning live-save access, resolve the missing access-service signal, and verify CDD/FLHF banking save/readback without broadening permissions.

- [x] Add optional CDD/FLHF account names, 10-digit Nigerian account validation (preserving leading zeros) and searchable banks with scoped offline custom additions. Six text columns and database validation confirmed; shared device intake deployed; 994 published bank/institution names bundled. All 199 Microplanning tests pass (3 optional XLSForm conversion checks skipped); isolated shared-form desktop/390px phone checks validate input, add/reuse a custom bank offline and submit both groups without runtime errors. Existing record access is unchanged.
- [ ] Verify CDD/FLHF live save and record readback — the requesting account has no Microplanning access and its access RPC is missing from the live API schema cache. No permissions or project records changed for verification.

- [x] Enable extra Coverage Excel rows with typed LGA/Ward/FLHF/community/settlement and Target Pop; fuzzy-match associated coverage/medicine data within the authorized project/State, and preserve explicit Coverage targets. Fixed abbreviated Ward matching without weakening confidence thresholds. All 39 focused workbook/matching/reconciliation/population tests pass; saved target column confirmed and preview build clean.
- [ ] Verify typed Coverage Excel import → live save → Coverage/Reconciliation readback — the requesting account opens Access Restricted on Geo Microplanning; requires dashboard access granted by an authorized administrator. No roles or project records changed for verification.

- [x] Remove the temporary membership and add project-scoped Collector/Dashboard roles under Manage → Microplanning access. Administrator-authorized saves, protected role rows and project/read/write guards prevent self-grants or unrelated memberships. Thirty-nine regression tests pass; signed-in role save/readback/removal, phone controls and Coverage/Reconciliation navigation verified without runtime errors. Verification grants removed; preview build clean. No permanent recipient was selected on the user's behalf.

- [x] Simplify Coverage Excel to five medicine quantities with validation and explicit received-only alignment. Twenty-four tests pass; signed-in GIveWell download/upload/alignment/save and Reconciliation export read back received 200 / used 160 / lost 5 / expired 5 / returned 30 with zero balance. Desktop/phone checked; missing stock storage repaired, temporary records removed. Saved allocations unchanged.

- [x] Add a Trachoma-target-only children 1–9 KPI with independent male/female totals and completeness from filtered scoped entries. Nine tests pass; desktop/phone visibility verified using an isolated local selection, without altering saved project settings. Existing live rows contain no child sex counts, so populated totals are covered by tests rather than fabricated records.

- [x] Add optional independent male/female Trachoma counts for children aged 1–9 to the shared entry form and offline/device intake without changing population totals. Fourteen validation/target tests pass; signed-in form shows male 70 and female 80 while Trachoma total remains 10; desktop/phone checked without runtime errors. Added columns and deployed device intake; live submission readback not exercised.

- [x] Add offline-persisted, input-fresh community risk rankings and score-range filters; default Reconciliation usage from saved allocation without overwriting reported actuals, with offline edits and community balances. Twenty-three focused tests pass; real GIveWell ranking/range filtering verified. Live medicine save/readback awaits a project with a populated community allocation; reconnect interrupted the first browser check by signing out, without changes to authentication.

- [x] Add WHO-inspired Coverage Excel exchange with scoped fuzzy matching, persistent review/addition, cumulative coverage and medicine-use writes, and administrator-managed allocation snapshots. GIveWell workbook downloaded and 6,412 formulas recalculated without errors; temporary import saved 80 treated / 20 HHs / 15 treated HHs / 160 medicine units and read back in Reconciliation with returned/damaged counts. Fourteen tests pass; preview build clean. Saved matrix allocation reload and physical-device offline replay need further end-to-end verification.

- [x] Add per-community security planning risk from security, accessibility and explicit CDD gaps; unknown inputs show ranges. Verified GIveWell desktop/phone breakdowns without runtime errors; all eight scoring/table tests pass.

- [x] Improve all nine Geo Microplanning tabs: stable access-scoped source identities, cached Summary/Reconciliation/Gaps models, immediate access guards, yielding map batches and viewport-bound detail. Live GIveWell desktop/phone rapid navigation verified; map detail remains progressive rather than blocking navigation.

- [x] Strengthen offline launch and password sign-in for prepared accounts; cancel late password completions after sign-out. All 35 offline/auth/saved-form tests pass. Published login shell reopens without network; real-account isolated-browser password rejection, offline unlock and reconnect retain Forms. Browser cache preparation was isolated, not a change to the account's server password. First-use and live external services require internet.
- [ ] Verify the updated release on a physically installed device after publication; browser offline reopening is verified, but device-specific storage eviction and installation behavior require that device.

- [x] Fix manual Update stale-manifest checks (failing regression reproduced, now passing), cancellation after worker timeout, visible current/retry button feedback and inline update errors. All 23 update tests pass; signed-in online/current and offline/retry checked with visible feedback and enabled retry; preview build clean. A physically installed app's published-release activation still requires a deployed device check.

- [x] Add selectable OSIRIS security/access/terrain/CDD legends with multiple categories per group, intersections across groups, mapped counts, automatic zoom and explicit zoom/clear controls. Ten tests pass; signed-in real data filters 3 → 2 → 3 → 1, CDD intersection and clearing verified; phone fit, collapse cleanup and dashboard navigation pass without runtime errors. Preview build clean. Missing CDD names are labelled unrecorded, not confirmed absence.

- [x] Add OSIRIS Street View toggle using the lazy shared viewer, release satellite graphics and pause feed polling while open, retain camera on return, bound panorama loading and cancel stale work. Signed-in toggle availability, phone fit, collapse cleanup and Coverage navigation verified without runtime errors; seven regression tests pass and preview build is clean. Google panorama rendering and actual local imagery coverage require verification on the published domain; sandbox Google requests intentionally skipped.

- [x] Add isolated collapsed OSIRIS 3D satellite planning analysis: authenticated public-feed adapter (no project records sent upstream), State auto-framing, corrected GPS verified against LGA polygons, clustered security/access/terrain/population layers, constraint filter, settlement search and real-record detail with 10km context, full screen and safe teardown. Live GIveWell 6,233 mapped records, all three public feeds, building roofs at Sauna Gabas, desktop/phone/fullscreen and return to Coverage verified without runtime errors; seven tests pass, preview build clean. State-scale terrain switches off for stable building-scale imagery. Public feed absence is not clearance; imagery is a dated provider mosaic, not live video or guaranteed building coverage.

- [x] Strengthen LQAS against WHO guidance: methods/reference tab, both design risks, frozen campaign/eligibility/question/PPS slots, server-linked exact-sample decisions with partial/deviation review and deletion recomputation, unbiased safety protocols, descriptive round evidence/export, responsive page. Twenty-four tests pass; both XLSForms convert with pyxform; printed tally inspected; signed-in GIveWell navigation/download/design guard verified without runtime errors, preview build clean. No real surveys fabricated; live round save and Kobo result readback await genuine field data and an approved protocol (existing live round count is zero).

- [x] Refine Geo Microplanning presentation: clearer command header with grouped management actions, early permission-filtered tab navigation, restrained metric spectrum, consistent panels and semantic status accents. Live GIveWell desktop/390px phone/dark appearance and all seven tabs verified without runtime errors or horizontal overflow; four focused regression tests pass; preview build clean. Data and access rules unchanged.

- [x] Fix all seven Geo dashboard tabs: bounded Coverage/Reconciliation/Historical/Gaps display with full-data totals/exports, deferred tab content, memoized planning maps/project table, linear map aggregation, cancellable drawing and safe map disposal. Live GIveWell 6,402-row desktop/phone rapid navigation passes without runtime errors; 99 tests pass (3 optional pyxform checks skipped); preview build clean. Map detail draws progressively, not all in one blocking frame.

- [x] Add two collapsed interactive correlation heatmap views (population/households and operational constraints), Spearman/Pearson selection, coefficient/sample-size tooltips, paired scatter plots and Excel export. Missing values remain excluded and constant series or fewer than five pairs produce no coefficient. Fourteen analysis tests pass; live Accelerate nine-record readback, method/view switches, missing-evidence state, 36-row export and phone layout verified; preview build clean.

- [x] Add six collapsed ESPEN-aligned analyses from filtered live Microplanning rows: population access/security exposure, recorded facility workload, distance profile, contact completeness, population sources/planning vintage, and downloadable settlement review. Sixteen tests pass; signed-in Accelerate readback, all sections, nine-record Excel review, phone fit and collapse/reopen verified without runtime errors; preview build clean. No inferred treatment outcomes, travel times or staffing shortages.

- [x] Stabilize Longitudinal Beneficiary Records (live signed-in check pending while backend restarts): retain user-scoped saved data during background updates, merge changed records, preserve open records and scroll, prevent unsolicited recovery reloads, and verify regressions and signed-in readback.

- [ ] Finish pending saved WHO survey forms and verify saving/readback; add server-authorized Super Admin individual deletion and clearing of scorecard survey evidence, with confirmation and refreshed progress.

- [ ] Add indicator-specific WHO survey forms with validated measurements, project-scoped durable saving, cached reopening and refreshed scorecard progress; verify save/readback without inventing real survey evidence.

- [x] Add project-report-derived cascading State/LGA choices across all dashboard periods, named Excel lists, readable legacy-compatible headings, validated spreadsheet dates and calendar-assisted entry/download. Twelve tests pass; isolated signed-in browser check verifies cascade reset, calendar, typed dates, filled Excel download/import and scorecard readback with no runtime errors. Native Excel calendar availability depends on spreadsheet version; calendar is provided in the app.

- [x] Remove 57 residual BMZ screenings as requested; protected deletion tombstones prevent replay; retire old screening caches/cursors without clearing drafts/queues; 85 Eye tests pass. Live authenticated BMZ dashboard and offline reopening both show 0 screened / 0 disability / 0 reports, no runtime errors; database confirms 0 screenings and 57 replay guards.

- [x] Cascade deleted daily reports to linked WG-SS screenings in PostgreSQL and user-scoped offline queue/cache overlays; preserve independent standalone rows; constraint confirmed and deletion/failure tests pass.
- [x] Add routine service evidence to WHO cards, weighted measured follow-up outcome shares, colourful State survey Excel template and validated Excel/JSON imports; 83 Eye tests pass, isolated downloaded-workbook round-trip shows 83.3% complete and trend projection without runtime errors; preview build clean.
- [x] Resolve residual WG-SS count after user confirmed no submissions: removed the existing 57 BMZ null-parent rows only, preserving future independent screenings; live/offline KPI verified zero.

- [x] Speed up Eye Health dashboard with immediate captured-user/project cache hydration, timestamp-keyset deltas, coalesced realtime refreshes, reconnect/focus recovery, periodic ID-only deletion reconciliation, pending-write overlay, deferred map/tracker work and retained refresh feedback; 76 Eye tests pass and signed-in warm reopening/request-failure checks verified; preview build clean.
- [ ] Verify nonempty live Eye report change → realtime totals readback — current BMZ dashboard returns no reports across all years; no clinical data was fabricated. Nonempty cached totals, update events, missed deletion and account isolation verified in focused tests.

- [x] Repair header/banner Update controls with bounded single-flight checks, one safe navigation, worker activation, retryable failures and retained precaches/queues; 22 tests pass, signed-in current/offline checks and isolated release reload preserve draft/restore marker with no runtime errors; preview build clean.
- [ ] Verify this update on a physically installed app after publication — requires publishing the changes and an installed-device check; preview cannot run production service workers.

- [x] Make Forms the default on app entry without restoring previous tabs, preserving required full-screen Geo/Records workspaces and explicit navigation links; nine focused checks pass, signed-in previous-tab/reload flow returns to Forms with no runtime errors, preview build clean.

- [x] Add live distinct facility counts in dust cells and explicit 1km water/WASH proximity areas with project-scoped cached locations, registered-location priority, capture-proxy labels, realtime/refresh updates and missing-GPS counts. 65 Eye tests passed; live BMZ shows 14 facilities missing GPS, 29 dust-cell labels; isolated duplicate-report test counts one facility. Preview build clean.
- [ ] Verify real report/outcome/GPS → dashboard flow — user has no source report or confirmed GPS; do not create fabricated clinical records or WHO forecasts.

- [x] Connect attributed Jigawa snapshot: 10,574 FMWR/WPDx 2015 water records and 29 CAMS modeled dust cells (25–31 Oct 2026), automatic loading and toggles verified in live BMZ dashboard. Current WASH/sanitation conditions and validated causal corridor remain unavailable.
- [x] Add WHO 2030 milestone scorecard with official coverage gains and trachoma thresholds, validated survey import, State/LGA scopes and evidence-qualified forecasts; 61 Eye tests passed; isolated survey import updates UI to 83.3% complete / On track. Actual survey baselines/denominators are not available, so live progress correctly remains unmeasurable.

- [x] Implement real DHIS2 measured per-eye tracker pull, explicit milestone/facility/LGA mappings, pseudonymous identity, observation provenance, preview and chart refresh; 55 Eye tests pass; live metadata/settings verified.
- [x] Implement dated idempotent GPS event export, facility mapping, validation-only mode, separate retries and automatic configured GPS exchange after successful indicator pushes; facility premises unchanged.
- [ ] Verify real tracker readback/chart and committed DHIS2 GPS events — connected account exposes 20 programs but no acuity fields or point-enabled reporting stages; needs access to suitable patient-acuity and GPS programs plus mappings. No real data was invented or sent.

- [x] Add Environmental Risk & Blindness Corridor map with Jigawa boundaries, Cataract/TT screening rings, relative heatmap, attributed session-only environmental GeoJSON and reporting/GPS popups; 50 Eye tests pass and isolated import/toggle/popup flow verified. Live dashboard unavailable for selected project (report not enabled); real environmental data/validated corridor model not connected.

- [x] Add offline-preserved GPS capture and filtered Eye Health State/LGA map; simulated GPS persists after offline reopening, spatially resolves Jigawa/Dutse, interactive point/indicator controls and phone/tablet/desktop fit checked. Actual hardware GPS and hosted report readback remain unverified.
- [x] Add Visual Acuity Trajectory baseline/30/90/180-day chart, facility/LGA/episode comparisons, descriptive recovery badges, validated offline tracker import and separately labelled DHIS2 pull benchmarks. All 46 Eye tests pass; unavailable/empty screens and layouts checked.
- [ ] Verify real tracker import → hosted readback → trajectory chart and DHIS2 benchmark — preview Data API reports Eye tables missing from its schema cache; no real individual acuity feed or tracker mapping exists yet. Direct automated DHIS2 tracker ingestion requires the user's program/data-element mapping.

- [ ] Verify the supplied Daily Facility Report account's offline submission and reconnect readback — current sign-in and managed-session mint fail because the hosted service is unavailable; isolated offline completion/layout verification continues.
- [ ] Fix and test Eye Report draft patient recovery, photo storage, stable report/patient retries, and Android/tablet/desktop fit.

- [x] Default new reporting-facility selection to today's local date and fresh WG-SS entries rather than reusing prior screenings; verified live date reset and empty patient section, retaining saved report edits. Thirty Eye Health tests passed.
- [x] Fix Eye Health dashboard/DHIS2 exchange zero totals from real submissions and automatically load connected DHIS2 organisation units; live BMZ dashboard and server both show 324 consultations from 3 October reports, exchange opens October, and connected account detects Jigawa/Yobe/FCT. Regression tests passed; preview build clean. No production DHIS2 push performed (existing links target unrelated indicators).

- [x] Harden in-app project camera QR scanning and offline image decoding; tested real video decoding, real QR enrollment with collector name and camera release; retain mandatory collector name and first-online enrollment. Thirteen enrollment/QR tests passed.
- [x] Fit shared Microplan forms across Android/iOS/tablet/desktop with two-axis scroll roots, styled scrollbars, container-aware fields and keyboard-height tracking; five viewport checks passed with no overflow and reachable Save actions, offline draft persisted, no runtime errors. Physical hardware remains unverified; changes not yet published.

- [x] Add Super Admin-only project population disaggregation settings with standard/Trachoma/whole-community modes, live total preview and overlap protection; unify map/dashboard/medicine totals. Fifteen focused tests passed; Super Admin saved the existing standard selection and reloaded it successfully; build clean.

- [x] Match New Microplan Entry to the supplied illustrated form while retaining all fields and validation; desktop and Android-size fit verified.
- [x] Add project-wide Geo-only workspace settings including administrators; project isolation and lock rules tested.
- [x] Enable durable offline Microplan entry and automatic reconnect sync; live account-free offline capture returned 1 synced / 0 pending and server row confirmed.
- [x] Extend account-free QR/code collection to the Geo entry form with mandatory collector/device name; live project-code enrollment and collection verified, temporary settings restored.
- [x] Publish the upgraded Microplan form; verified published account-free enrollment → offline new-tab reopening → offline save → second offline reopening with pending record → automatic reconnect sync (1 synced / 0 pending). Server readback confirmed one entry with population 60 and ages 10/20/30, repeat sync produced no duplicate, illustrations loaded, no runtime errors; temporary entry removed, device revoked and project settings restored. Cold-reopen sync can wait for the previous tab's 60-second queue lease to expire.
- [ ] Verify physical Android QR scanning — requires an Android device camera.

- [x] Add separate beneficiary account portal with verified record links, personal Graduation progress submissions and staff review; real unlinked account privacy/sign-out and mobile fit verified.
- [ ] Verify linked beneficiary submission → staff approval → Graduation service end-to-end — needs a confirmed beneficiary/account link.
- [ ] Assign and verify real focal/person programme categories — user supplied one account only; project, facility and second account not identified.

- [x] Fix saved Access studio category enforcement, direct-page/profile guards and server-authorized actions; category preview and permission regressions passed.
- [ ] Verify category enforcement signed in as a category-assigned team member — no programme team assignments exist yet.
- [x] Remove Lovable sign-in from the donor portal; browser confirmed Google and email/password remain.
- [x] Fix Graduation verification/selection persistence; existing verification saved/read back and selected beneficiary appeared in their pathway; offline/error regressions passed.

- [x] Fix Android scrolling in the switched records-only workspace; bound the content scroller and measure a portal-rendered colourful rail below the header. Signed-in Android emulation verified swiping (255px), dragging (811px), People & care and a live beneficiary profile (6478px content); full-app rail and desktop fit checked. Physical Android hardware remains unverified.

- [x] Restrict facility focal persons to assigned-facility navigation, clinical components and care tools; enforce restrictive record/child/document policies, protect user-scoped offline caches, and preserve admin access. Seventeen regression tests passed; live admin workspace verified.
- [ ] Verify the facility-focal workflow with a real assigned account — no active facility focal-person assignments exist yet.

- [x] Apply the supplied Overview card design with direct navigation to five permission-visible dashboards; verified hosted illustrations, desktop/mobile fit, General dashboard navigation and three tests.

- [x] Integrate the beneficiary's active-component care journeys beside Overall Progress; five focused tests passed and authenticated desktop/mobile profile verified with one active Eye Health component at 60%, readable dates and pending completion/outcome.

- [x] Allow manual livelihood selection regardless of vulnerability band; fill spare opportunity places with lower-scoring recommendations and preserve user decisions across reassessment. Verified 17 tests and live 11/100 manual selection → reassessment retains Selected → Graduation shows 1 mapped/verified/selected; temporary assessment removed and original profile restored.

- [x] Strengthen livelihood recommendations with registration, WG-SS, clinical/visit evidence; scope assessments per opportunity, link decisions/services to Graduation. Verified 14 tests and live temporary assessment → score/WG evidence → Overview → full record; all assessment dropdowns exercised; test data removed.

- [x] Make Build Logframe generic with explicit Impact/Outcome/Output levels, editable verification, custom disaggregation options and arbitrary colours; preserve reports and Excel round-trip.
- [x] Build secure automatic external form ingestion and provider connection workflows; verify supported provider paths and state any authorization blockers.

- [x] Add named participant progress/search/pagination, distributions, median scores, outcomes and participant Excel export; include native/imported/Kobo assessments.
- [x] Link quizzes to exact training activity codes; reporting aggregates use post-test month and prior pre-tests; count improved people for count indicators, mean gain for percentage indicators; preserve manual entries.
- [x] Verify live training link and report auto-fill (1 improved participant, 1 pair, 40 pp); 13 tests passed; temporary quiz removed. Existing map transition error remains outside this request.
- [x] Add project-scoped quizzes to Longitudinal Beneficiary Records, reuse protected quiz creation/taking and pre/post analytics.
- [x] Add reviewed external questions/answer keys and results imports, source links, cohort/state/LGA/cadre comparisons, gain confidence intervals and Excel exports.
- [x] Verify authenticated imports and saved-results dashboard: 40% pre, 80% post, +40 pp; test quiz removed; 13 tests passed. Existing map transition error observed outside quiz components.
- [ ] Automatic external retrieval — blocked by missing Google Forms connector and undocumented Microsoft Forms/Mentimeter quiz-schema APIs; use authorized exports and verified keys.

- [x] Add dedicated donor account sign-in, signup and recovery screens; preserve donor project selection. Screens verified; email confirmation and social redirects not exercised end-to-end.
- [x] Enhance WHO-style donor overview with live aggregate risk indicators, referral completion percentage and field activity preview; authenticated desktop/mobile checks passed.
- [x] Add step-by-step creation/editing of all logframe components; authenticated unchanged-framework save and draft creation verified.
- [x] Display and calculate referral completion as a percentage; regression tests passed.

- [x] Complete automatic full Programme Report delivery and payload-preserving retries; synthetic receiver returned HTTP 200.
- [x] Connect donor dashboard to authenticated Amehnities API; verify reports, downloads, draft exclusion and access boundaries.
- [ ] Connect the actual donor receiving system — waiting for its receiving URL and integration requirements.

- [x] Move Programme Report to the major tab between Beneficiary Records and Record Quality Brain; refine the reporting interface and verify isolated tab navigation and desktop/mobile layout.
- [ ] Verify updated report navigation in the authenticated live workspace — managed preview session is immediately signed out; isolated form/tab tests passed.

- [x] Fix CCFF QR/deep links and verify isolated public form, error and confirmation screens without record/dashboard access.

- [x] Complete and verify the permission-aware longitudinal beneficiary guided tour, including safeguarding and vaulting.
- [x] Lock Record service to the current component with component-specific services/outcomes; rename to CDDs and FLHFs.

- [x] Add a standalone in-app Hand Card screen with record-linked navigation and existing exports.

- [x] Remove hand-card text collisions and verify image/PDF layout with long record details.
- [x] Harden camera permissions, camera lifecycle, and supported torch controls; refresh scanner presentation.
- [ ] Verify physical device camera/torch and paper printing — requires a camera/torch-equipped device and printer.

- [x] Replace crowded records tabs with grouped professional navigation.
- [x] Build a live project-wide General dashboard matching the supplied reference.
- [x] Preserve role, safeguarding, facility, and administration visibility rules.
- [x] Add an administrator-only LGA-to-DHIS2 review, validation, and send workflow.
- [ ] Verify the live DHIS2 LGA match and dry-run against the connected national server.
- [ ] Verify imported DHIS2 maps render Nigeria’s National, State, and LGA boundaries with live values.
- [x] Unify every Street View entry point on real high-quality Google panoramas with street-level fallback.
- [x] Remove the blank longitudinal-register option from Add Module.
- [x] Add guarded deletion for an active Comprehensive NTD programme module.
- [x] Add 30-day KPI change indicators and recorded activity dates to the General Dashboard journey.
- [x] Make the Service Uptake chart and every axis label fully visible at all dashboard widths.
- [x] Professionally space and format imported DHIS2 chart categories, labels, legends, and tooltips.
- [x] Add standard national indicators across all components to the DHIS2 Data Exchange, grouped with definitions.
- [ ] Map new indicators to DHIS2 data elements and send a live test — requires the user's DHIS2 server in the app.
- [x] Deploy updated health-exchange (indicator-aligned services/aggregation).

- [x] Build CiSKuLA-2 Programme Report Form (logframe indicators, targets, disaggregation, risks, history, auto-aggregation) with Programme Officer designation.
- [ ] Verify programme report save/history end-to-end with a designated officer account.
- [x] Verify CHEW dispatch marks beneficiary "Booked · CHEW visit in X days" live (CiSKuLA 2, Joseph Ameh record, due 10/21/2026) and visit tracked in Home visits dispatched + map.
- [ ] Investigate what set the Super Admin profile inactive (recurring preview sign-outs) — re-activated via trigger bypass; watch for automatic re-deactivation.
- [x] Quiz participant identifier fields, external link auto-detect/import, minute-level external sync with live dashboard.
- [x] Overview page is the default landing/homepage; brand write-up removed above the heading.

- [x] Protection section opens as illustrated hub cards (Safeguarding dashboard, Safeguarding cases, Community feedback) with live figures, matching the uploaded design.

- [x] Admin device preview (Desktop/Android/iOS/Tablet) for Longitudinal Beneficiary Records with one-click scale-to-fit and device-native font sizing
- [x] LQAS Global Standard phase 2: saved rounds and lots from the microplan, two-threshold decision rule, risk flags, supervisors.
- [x] LQAS round phone form + printed pack, Kobo results linked to lots, automatic mop-up, reports tab.
- [ ] LQAS live Kobo submission test — waits on a real field submission from KoboCollect.

## Geo Microplanning presentation polish
- [x] Refine workspace hierarchy, metrics, navigation, filters and map controls without changing data or access; 21 regression tests passed.
- [x] Verify isolated sample-data maps on desktop and phone, including themes, summary, expansion and settlement controls.
- [ ] Verify real-data dashboard navigation — the available signed-in account returns Access Restricted; existing permissions were not changed.

- [x] Real-account checks (2026-11-25): Geo Microplanning text readable (0 low-contrast items, signed in as Super Admin); 32 saved banking records all valid 10-digit, 0 invalid; facility-name merging and boundary tests pass (402).
- [ ] Move to own database — blocked: needs separate destination-connected project + verified export.
- [x] Land-feature catalogue: GRID3 first, OpenStreetMap fills gaps; saved on each area inspection, usable offline.
- [x] Owner-only LBR API & webhook integration document (PDF, Word, PowerPoint, TXT, JSON)

## Actual Geo Microplanning heatmaps
- [x] Replace landblock polygons on Map, Planning, Coverage and Routes with continuous weighted heat surfaces, clipped per LGA, while preserving scoped records and settlement tooltips.
- [x] Update heatmap legends and explanatory labels, add focused geometry/renderer tests (all microplanning tests pass). Desktop/phone visual check with real project data still pending.

- [x] Eye Health dashboard totals count only from 2 November 2026 (`EYE_COUNTING_WINDOW_START` in `src/lib/eyeReport/definition.ts`); the map, monthly trend, visual acuity trajectory, WHO milestone scorecard, daily-report list, facility editor and DHIS2 exchange keep all dates per the user's "dashboard totals only" answer. Verified signed in as the real account on live BMZ data: KPIs read 3,537 consulted (1,789 M · 1,748 F), WG-SS 1,635 screened / 328 with a disability, reporting days 18 with 101 reports — exactly the on/after-2-Nov totals — while the report list still shows all 102 reports; database check agrees (102 reports, 20 consulted and 7 screenings before the window). Three new counting-window tests plus all 125 Eye Health tests pass, build OK, no page errors.
# Roadmap
- [x] Email the project owner when a form submission arrives (info@amehnities.org)

## Quiz certificate email delivery
- [ ] Configure and verify a sender domain — requires the user's email-domain setup.
- [x] Add and verify certificate-only recipient address configuration, including non-members: live administrator save/reopen/remove, account email suggestions, retained contacts after reimport, invalid/unconfirmed/foreign-result rejection, desktop/phone inspection, and nine focused tests passed.
- [ ] Connect automatic pass-triggered certificate emails and delivery tracking — blocked until a sender domain is configured; emails will contain a private download link because attachments are unsupported.

- [x] Add scoped duplicate-settlement KPI and confirmed, server-validated safe cleanup within the same FLHF/community; counts, evidence preservation and signed-in flow verified. Cleanup implementation saved; all six focused regression tests pass and preview build is clean.

## Checklist map location audit
- [x] Add out-of-State point/cluster findings with monitoring-team names, reported versus GPS-derived geography, accuracy evidence and statistically qualified verdicts; GPS never claims proof of intent or dishonesty.
- [x] Keep audited points visible outside ordinary clusters, include them in initial/reset framing, and preserve existing map filters, priority points and popup details across all three map views.
- [x] Verify desktop/phone rendering, clickable reported-versus-GPS evidence, zoom persistence, dark-section contrast and interrupted-worker retry; 85 component and 81 analysis tests passed, preview build clean. Live signed-in feed contained no Checklist records, so record findings were exercised with isolated real-component sample data.
- [x] Prevent unresolved reported-State names and duplicate capture spots from inflating coordinate-mismatch or repetition findings; use recognized State polygons for denominators and distinct rounded capture spots for the qualified binomial screen.
- [x] Add exact source submission/map IDs, coordinates, submission-time caveats, approximate-distance labels, boundary provenance, a repeatable SHA-256 input fingerprint and a safe all-findings CSV download.
- [x] Verify the strengthened rules, complete export, map popups, desktop/phone presentation and existing Checklist regressions without claiming certainty about intent or field attendance: 155 tests passed, typecheck/build clean, and real served components passed duplicate-spot, repeated-spot, unresolved-State, exact-CSV, popup, phone, intelligence-map and interrupted-worker retry checks with no page errors. Representative isolated records were used; the live feed previously contained no Checklist records.

## Remove Dashboard and Supervisor pages
- [x] Remove both main-page entries and navigation for every account, normalize old links to Forms, and remove Dashboard broadcast targeting. Preserve other dashboards and Integrated Supervisory.
- [x] Verified 37 focused tests, served Sidebar for user/admin/Owner/Co-owner scenarios and old-link normalization; app compilation clean. Browser scenarios used isolated module fixtures, not live signed-in accounts.

## Native mobile app (Forms + Longitudinal Beneficiary Records)
- [x] App added under `expo/` with Amehnities branding, Forms and Records tabs (Records only for projects with an active records set-up), step-by-step form filling with skip rules, calculations, drafts and a waiting-to-send queue, records list/search, record view, registration and service recording. Checked in Quick view against real project data served by stand-in replies; 18 phone rule tests and 5 backend schema tests pass.
- [x] Phone sign-in connected (same accounts as the web); the server refuses calls without a valid sign-in (401). Forms home rebuilt like KoboCollect: Start new form, Drafts, Ready to send, Sent, Download form, Delete form. Forms are filled from downloaded copies, drafts and finalized entries stay on the phone per account, and nothing is sent until the person sends it. Checked in Quick view with a real account against the live backend: wrong password refused, download, offline fill, draft, finalize, reopening offline with a lapsed sign-in, offline send kept, one online send arriving once in the database, Records list/record/service/registration screens, delete with confirmation, sign-out keeping saved work. Two check submissions removed afterwards. 26 phone tests pass.
- [x] Sign in with Google added beside email; sign-in is one-time: the phone keeps the account, opens offline without a stored sign-in, and asks to confirm the account only before sending or downloading if the server ends the sign-in. "The forms could not be listed" traced to the preview server running the version saved before sign-in checking was connected (every call answered 500); listing now follows the web's member-project rule and tells apart no connection, a lapsed sign-in and a switched-off account. Geo Microplanning New Entry form added per project (11 sections, project-scoped State/LGA/Ward, GPS, banking and CDD checks). Checked in Quick view as the Owner against the live backend: download, offline fill, finalize, reopen offline, reopen with no stored sign-in, confirm-account prompt, one online send arriving once (removed afterwards). 32 phone tests and 16 backend tests pass.
- [ ] Google sign-in itself not exercised end to end (needs a real Google account on a device build); Sign in with Apple not added — needs the owner's Apple credentials switched on in Users → Sign in methods → Apple, and App Store review expects it beside Google. In-app account deletion and a privacy policy page are still needed before store submission.
- [ ] Microplanning on the phone: FLHF and settlement names are typed (no GRID3 pick-list), bank names are typed, up to three CDDs, no duplicate-community warning, new entries only.
- [ ] Members of a project get the microplanning form only once microplanning is switched on for that project on the web (no project has it switched on today; the Owner, granted administrators, form-access users and field designations get it).
- [ ] Not checked on an iPhone or Android device: opening with no internet there, the encrypted sign-in store, GPS capture and the keyboard. Registering a person and recording a service were opened but not saved against the live database.
- [ ] Sent entries are listed but cannot be reopened on the phone; entries have no editable name of their own.
- [ ] LGA/Ward pick-lists on the phone (currently typed where the web supplies the list), signature/photo answers, repeat sections, and the purpose-built layouts (SARMAAN ACSM, SAIRF, Bloomberg, Eye Health checklist) — not built yet.
- [x] Records tab rebuilt as a per-project hub: follow-ups due, lost to follow-up (28 days, owner's choice) and no-services lists; record a service, document a follow-up, document CDD case search, register a person; rows follow the account's team permissions and hidden pages, enforced on the server. Geo Microplanning area rule fixed for projects limited to LGAs or wards (entry saves and Excel upload). Checked in Quick view with a real account: hub, three lists, one follow-up and one potential case sent once each and removed afterwards. That account sees one record, so the due and lost lists were checked against stored data by query, not on screen.
- [ ] Sign in with Apple still waits for the owner's Apple credentials (Users → Sign in methods → Apple).
- [ ] Records on the phone do not yet cover households, MDA rounds, lesion staging, clinician confirmation of potential cases, editing a CDD, safeguarding or hand cards.
- [x] Records on the phone: CDD registration (web's questions, first in the Record section, then case search and registration), Documents services with attachments, informed consent and signature in place of status and result, and whole Clear/Close button names. Rules tested (phone and server) and tried in Quick view with stand-in data; not yet sent from a signed-in account or tried on an installed phone, and attaching audio clips or document files needs a new app version.
- [x] Phone Records tab: Make a referral (Record section) and Scan card or enter case number (People section, All records header).
- [ ] Card scanning with a real camera on iPhone and Android is not yet confirmed (Quick view has no camera); iOS needs its app shell rebuilt for the camera.
- [x] Phone: ACSM and SBC Indicator Reporting, Patient Disability Screening (WG-SS, one entry per patient), the Eye Health daily report's outreach split and corrections of a day already sent; picture questions in ordinary forms, registrations and services; every choice list is a compact drop-down.
- [ ] Not confirmed with a signed-in account or on a phone: sending the new forms, correcting a day, and a form picture reaching the web. A correction is filled in afresh (earlier figures are not shown on the phone).

## Quizzes tab on the phone
- [x] Quizzes tab beside Forms and Records: the open project's published quizzes, taken in the app with the score shown at the end; no dashboard or analytics. List, quiz, questions and score checked in Quick view (light and dark) against stand-in replies.
- [x] KoboToolbox-linked quizzes are answered in the app, scored here, and each attempt is also added to the Kobo form as a submission (owner's choice).
- [ ] Not confirmed: taking a quiz with a signed-in account, and an attempt actually arriving in KoboToolbox (not tried, so no test submission was put into the live Kobo forms). "Integrated NTD Knowledge Assessment" keeps its answer key in Kobo, so it shows as "In KoboToolbox only". Certificates are not sent for Kobo quizzes taken in the app.
- [x] One attempt per person for each of Pre-test and Post-test (by the name picked in the quiz, else the account; administrators included), and "Send to KoboToolbox again" rebuilt on the address Kobo still accepts, with the reason shown when Kobo refuses. Rules tested; screens tried in Quick view with stand-in replies; the real Kobo account answered through the new path.
- [x] Review fix: waiting copies retry independently of the currently open test; the phone reads delivery for the result being shown, not the newly opened test. Four handler/compatibility regressions pass; 149 server and 144 phone tests pass. Light/dark Quick view verifies a waiting Pre-test retry after Post-test opens, refusal messaging and successful confirmation using stand-in replies.
- [ ] Waiting on the owner's KoboToolbox account: it has reached its submission limit and the form behind "Kano 2026 ONCHO MDA Training for Independent Monitors" is archived, so no attempt has yet been accepted by Kobo. Two earlier Pre-test attempts under "Joseph Bajani" (from before the once-only rule) are still stored.

## Account-free project access on the phone
- [x] Join a project from the sign-in screen with its QR code or project code, optional PIN and a collector or device name; forms kept at joining; only Forms shown; entries sent through the web's own collection function; Leave project. Rules tested; join, fill, send, reopen and leave tried in Quick view with stand-in replies; a wrong code was refused by the real server.
- [ ] Not confirmed: joining with a real project code, an entry actually arriving from a joined phone, and scanning a QR code with a real camera. Project cases are not on the phone (no project has case types yet). Bloomberg, SARMAAN and SAIRF forms and corrections of an Eye Health daily report still need a signed-in account.

- [x] Joined phones (project code or QR) also get the Records and Quizzes tabs of their project: short-lived access as the project collection account, per-phone quiz results. Checked against two real projects; a quiz was not actually submitted from a joined phone.

## Training indicators from quizzes
- [x] Any logframe activity can carry an assessment (Quizzes & assessments → Link assessments to logframe training activities), with an optional choice of how its indicator is counted; the records dashboard shows a live Training & learning indicators section; the Programme Report fills linked activities; the phone shows the training, its indicator and the person's own part at the end of a test. Totals checked against two real quizzes' stored results; phone card checked in Quick view (light and dark) with stand-in replies.
- [ ] Not confirmed: the dashboard section and the linking screen as a signed-in administrator (signed-in web checks are not available here), and a real test sent from a phone for a linked quiz. Only one quiz is linked today (Accelerate, unpublished, no results yet).

## Native special forms: outreach switch and submitted screens
- [x] Eye Health daily report: facility/outreach switch on every figures step, independent figures, day totals.
- [x] Web-style submitted screen on every special form (kept, then submitted once sent).
- [x] Review correction: disabled outreach is excluded from live sign-off totals and submitted figures/community, while raw draft answers remain available when re-enabled. Quick view light/dark checks passed with facility 3/outreach 7; disabled totals and payload retained only facility 3. All 175 phone tests and lint passed; app check clean. Sending used isolated responses, not live records.
- [ ] Check both on an installed phone (needs a new app version; forms show as updated in Download form).

## Native app: unlimited WG-SS patients, signature page, picture storage
- [x] Independent review found no critical/high defects. Tightened its remaining privacy question: facility-restricted staff may read their own Eye report uploads, not other staff's report photographs via the folder exemption; upload permissions unchanged.
- [x] Eye Health daily report takes as many WG-SS patients as are entered (up to 500 a report), one screen each, with Add another patient / Remove patient. Quick view light and dark: 13 patients, add/remove, eleven filled and sent.
- [x] Signatures are signed on a full-screen page and shown on the form as drawn; imported signature questions open it too. Quick view light and dark: drawn, kept after leaving the step, sent.
- [x] Picture and file storage: administrators, owners and Eye report-only accounts were refused by the storage rules (no project assignment); rules corrected in the database. Checked by the rule's own answer for the Owner and a stranger, not by a real upload from a phone.
- [x] Accounts without a profile restored 2026-12-30, so storage's active-account rule accepts them (see the database section).
- [ ] Check all three on an installed phone with a real account (needs a new app version; the Eye report shows as updated in Download form).


## Native app: mandatory GPS, live submission check (2026-12-30)
- [x] Every GPS question that shows must be captured before a form is finalized, whatever the form says; follow-ups, case searches and home verifications need their GPS location; BMZ, ACSM/SBC, SAIRF and Geo Microplanning GPS questions marked required (Settlement GPS shows once a settlement is named). Checked on the phone only, so entries already waiting on older installs are still accepted. Rules tested (185 phone tests); not tried on screen or on an installed phone; needs a new app version.
- [ ] See a real submission from an installed phone on the live site: waits on the user sending one. Two phone submissions from the Owner (Accelerate, 2026-12-28) are in the database; none since the publish.

## Kobo supervisory checklist on the phone (2026-12-30)
- [x] Connected Kobo checklist forms (Integrated Supervisory Checklist page) list under Download form for all approved staff accounts (owner's choice), in a "KoboToolbox" section under every project; an archived Kobo form is listed as not taking entries.
- [x] Filled in KoboCollect's layout from Kobo's own definition: one question or field-list group per screen, Back/Next, skip rules, State > LGA > Ward lists, respondents added one at a time, one observation screen per child, required/GPS checks, Go to question, Check for errors, Save as draft / Finalize. Walked start to finish in Quick view (light and dark) on the real checklist; rules tested (25 engine and rule tests).
- [x] Sent into the Kobo form itself with pictures, then the web Checklist Dashboard is woken. Live test agreed by the owner and done: one marked entry (two respondents, a child observation) was accepted by KoboToolbox, a re-send made no duplicate, and it was deleted (none left).
- [x] Server no longer refuses a special form solely for a missing GPS answer (older app versions' waiting entries); the phone still requires GPS.
- [ ] Not seen: downloading and sending from a signed-in account on an installed phone (signed-in checks are not available here; needs a new app version), a picture travelling with an entry, and the dashboard refreshing on screen.
- [ ] Of the three connected forms, the oldest ("integrated MDA Supervisory Checklist", 11,220 entries) is archived in KoboToolbox and cannot take entries until redeployed. The web dashboard's shared feed reads the first connection, which is that archived one.
- [ ] Not on the phone: other languages of a Kobo form (its default is shown), audio/video/barcode/file questions (a form with any is listed as not available), editing a sent entry.

## Settlements under a community in the Geospatial Microplanning form (2026-12-30)
- [x] Web and phone form ask whether the community has settlements and how many; each settlement has its own details, terrain, population, disability and CDDs; the community's own figures are not asked. Saved as the dashboard already reads Kobo entries (community entry without figures + one per settlement). Web tried on screen through a project-code device (stand-in intake, nothing sent live); phone tried in Quick view start to send with stand-in replies; rules tested on both.
- [x] Account-free intake (`project-collect`) deployed with the settlement mark; account-free microplanning entries on the web are now sent when saved and by the Sync button (they stayed pending before).
- [ ] Reaches the live site and phones (as a form update in Download form) only when published. Publishing is held while web offline opening is half rebuilt.
- [ ] Not seen: a signed-in save on the web dashboard and a real phone submission (no account here); editing an existing entry stays one row at a time.

## Repeated Geospatial Microplanning entries (2027-01-02)
- [x] Review fixes: repeat lookup now uses project-authorized access (admins/owners/co-owners retained); phone mixed correction/new-settlement retries resume only unsaved rows under the caller. All 43 focused tests pass. Live authorization walkthrough could not find a suitable active ordinary account; no records or accounts changed.
- [ ] Decide whether an untouched CDD-from-community toggle in a correction preserves the earlier answer — question sent to the owner; current off-switch behavior unchanged.
- [x] Decline a community or settlement already on the dashboard for the same FLHF, year, campaign and type of MDA (fuzzy names) unless it is a correction; a correction overrides and keeps skipped fields. Database check and merge live; joined-device intake deployed; signed-in web, account-free web and phone send route built. Rule tests, a self-undoing database test and the web dialog (desktop, 390 px) passed.
- [ ] Publish so the signed-in web form, the account-free web form's dialog and the phone's send route use it (waits on the user's publish decision; web offline opening is still half rebuilt).
- [ ] Unverified: a signed-in correction on the live dashboard, and a declined then corrected entry from an installed phone.

## Chat tab and calls on the phone (2027-01-02)
- [x] Fourth tab, Chat: the open project's chats for the signed-in account, conversation with live updates, replies, report and block; voice and video calls between phones and with the web app. Two Quick view phones called each other through the live call room (picture and sound both ways, camera off/on, hang-up); call engine also tried against the web's call protocol with real media; database notices checked with a self-undoing test.
- [ ] Publish, then rebuild the phone app: the Chat services are not on the published site yet, and calls need the new build (calling engine, microphone/camera wording).
- [ ] Not tried: a signed-in account on an installed phone (this project's accounts cannot be signed in from here); a call across two different mobile networks.
- [x] Relay service for calls: owner chose no relay for now (2027-01-02); calls connect directly. Adding TURN_URLS, TURN_USERNAME, TURN_CREDENTIAL secrets later needs no new build.
- [x] Review fixes: the call room is private to the chat group's members on web and phone; only the last person out of a linked call closes it for the group. The private room itself could not be tried without a signed-in account.
- [ ] Not built: ringing while the app is closed, sending photos or voice notes from the phone, one-to-one direct chats.


## Chat: WhatsApp-style features on phone and web (2027-01-02)
- [x] Phone: chats read ahead so a conversation opens at once; live updates also for reactions, votes, event answers, read marks and typing. Pictures, videos, documents, voice notes, polls, location, events, reactions, edit, delete with Undo, forward, star, pin, message info, read ticks, mentions, typing line, search, starred list, chat info with block/unblock, picture viewer, jump to latest. Tried in Quick view with stand-in chat data (13 steps incl. a recorded voice note); rules tested.
- [x] Web: latest 200 messages with "Load earlier", own messages shown at once, edit, forward, star + starred filter, reply quotes, pinned banner, real read ticks and message info, voice-note recording. Typecheck only: not tried on screen (no signed-in account here).
- [x] Review fix: a quote of a blocked sender is no longer sent to the phone.
- [ ] Publish and rebuild the phone app (voice notes and copy add new parts; chat services are not on the published site yet).
- [ ] Not tried: real accounts on an installed phone, camera/photo/file pickers, location, playing a voice note on iPhone/Android, live doorbell between two signed-in people.
- [ ] Not built: one-to-one direct chats on the phone, ringing/notifications while the phone app is closed, disappearing messages, status/stories, chat wallpaper, muting a chat, group creation and member management on the phone (web only), swipe-to-reply, link previews.
