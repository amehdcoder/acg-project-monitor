# Quiz training improvement analytics

The shared Training improvement studio is available in every quiz's Analytics view and in the administrator's all-assessment overview. Existing access rules remain unchanged.

## Evidence and decisions

- Match the latest completed post-test to the latest preceding baseline using quiz ID and source-qualified participant ID, never name matching.
- Deduplicate repeat attempts and exclude invalid dates, unsupported phases, missing identity and out-of-range scores; missing tests remain missing, not zero.
- Show matched gain, gain confidence interval, follow-up coverage, each quiz's own pass threshold, and four passing-status transitions.
- Offer advisory coaching, score-decline review, incomplete follow-up and baseline reconciliation actions; no scores, certificates, assignments or permissions change automatically.
- Question gaps use scored native answers and Kobo per-question evidence, retain set-qualified item identities, show per-phase denominators, matched item gains, persistent errors and frequent wrong responses. Total-only imports cannot supply question evidence.
- Item review is an explicitly disclosed advisory flag below 70% correct with at least five post observations, distinct from the quiz pass mark.
- Export decisions, filtered learner follow-up, all question gaps and evidence methodology into a four-sheet Excel workbook.
- Reviewed markers last only for the open analytics session, not a durable task workflow.

## Interpretation safeguards

Confidence intervals use paired percentage-point differences with the existing statistical helper. Very small samples need caution. Constant gains do not estimate a standardized effect. Associations do not prove causation, assessment equivalence, skill certification or long-term retention. All-assessment aggregation describes multiple learner-assessment records, not a controlled estimate of programme impact.

## Verification

Signed-in checks used real Kobo and native quiz results. The Kobo quiz showed 72 pairs, +8.6 pp matched gain and 12 missing follow-ups; native data showed 14 pairs and +6.6 pp. A temporary imported quiz at an 80% pass mark showed the expected +10 pp for two pairs, coaching for a failing participant and a lost-pass review; adding a result refreshed the UI to three pairs and +16.7 pp. The all-assessment view read the same records and thresholds. Search, review markers and four-sheet Excel download were checked. Desktop and phone captures were inspected and temporary data removed. Verification used an isolated current-Cloud connection override because the generated preview client points elsewhere; generated client files were not edited. Published-site and physical-device checks remain unverified.