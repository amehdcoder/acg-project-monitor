# Phone operation schemas and helpers

- Every phone operation calls `requireActiveAccount`, and Forms on the phone lists by `memberProjects` (`src/lib/api-schemas/mobile-access.server.ts`, mirroring `formsProjectMembership.ts`) — why: phones stay signed in for good, so switching an account off must stop them, and web and phone must list the same projects.
- Picture answers named `picture:<id>` are put in place by `inlinePictures` (from `mobile_form_pictures`, own rows only) before a form, registration or service is saved, and removed after — why: the web reads a form's picture as a data URL in the answers, and a phone request cannot carry several.
- An Eye Health daily report sent as a correction updates the row held for that facility and day as the caller and keeps earlier source documents — why: one row per facility per day, and evidence is never lost.

