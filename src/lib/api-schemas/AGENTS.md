# Phone operation schemas and helpers

- Every phone operation calls `requireActiveAccount`, and Forms on the phone lists by `memberProjects` (`src/lib/api-schemas/mobile-access.server.ts`, mirroring `formsProjectMembership.ts`) — why: phones stay signed in for good, so switching an account off must stop them, and web and phone must list the same projects.
