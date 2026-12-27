# Database rebuild rehearsal

Replays `supabase/migrations` then `drizzle/migrations` on a throwaway local Postgres 17 (with pgvector) to prove the history rebuilds the schema before it is applied to the Supabase project.

- `stubs.sql`: stand-ins for Supabase-owned schemas (auth, storage, realtime, cron, net, vault) and roles.
- `run.sh`: recreates database `r`, replays every file in its own transaction, writes OK/FAIL per file to `/tmp/rehearse/result.txt`. `CREATE EXTENSION pg_cron/pg_net` lines are stripped; a file under `/tmp/rehearse/patched/` overrides the original.
- Expected objects come from the last generated types before the reconnection (`git show 738faf60d:src/integrations/supabase/types.ts`): 284 tables, 4 views.

State on 2026-12-27: 520 of 533 files replay. Seven tables were created outside the recorded history and must be reconstructed before drizzle 0005-0018 and 0070 can run: `programme_reports`, `programme_report_entries`, `programme_report_officers`, `project_feedback`, `feedback_viewers`, `household_coverage_surveys`, `project_mhgap_drugs`. Three early files (20260509113000, 20260509140000, 20260626005234) fail on already-present columns or seed rows and need a patched copy; 20261227104241 is redundant on a fresh build.
