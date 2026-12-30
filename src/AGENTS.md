
- `src/clientBoot.ts` is loaded browser-only from `src/router.tsx` (a `src/client.tsx` is never run); files loaded only for what they do at load (it, the session guard, server error capture, CSS) must be listed in `package.json` `sideEffects` — why: the published build silently drops their start-up steps otherwise, while the preview still runs them.
