# Database rebuild rehearsal

Replays `supabase/migrations` then `drizzle/migrations` on a throwaway local Postgres 17 (with pgvector) to prove the history rebuilds the schema before it is applied to the Supabase project.

- `stubs.sql`: stand-ins for Supabase-owned schemas (auth, storage, realtime, cron, net, vault) and roles.
- `run.sh`: recreates database `r`, replays every file in its own transaction, writes OK/FAIL per file to `/tmp/rehearse/result.txt`. `CREATE EXTENSION pg_cron/pg_net` lines are stripped; a file under `/tmp/rehearse/patched/` overrides the original.
- Expected objects come from the last generated types before the reconnection (`git show 738faf60d:src/integrations/supabase/types.ts`): 284 tables, 4 views.

- `gap.sql`: the seven tables created outside the recorded history, rebuilt from the generated types and app usage.
- `patched/`: replacements for history files that cannot run on a fresh build.
- `clear.sql` + `build.py N`: writes the N-part rebuild script to `/tmp/rehearse/out` (old project ref and keys repointed, `sandbox_exec` grants removed, one transaction per file).
- `rehearse_parts.sh N`: runs those parts on a target-like scratch database with Supabase default grants.

State on 2026-12-27: all 534 steps replay; the 4-part script yields 284 tables, 1,021 policies, 59 storage policies and every expected column. Applied to the Supabase project on 2026-12-27 with `apply.py`.

- `apply.py`: applies the history to the connected project one file per call through a temporary service-role-only `public._rebuild_apply(text)` (created and dropped by migration). Never replays history files after `20261227104241`, which are the clearing/helper steps themselves.
