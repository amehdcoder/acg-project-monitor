#!/bin/bash
# usage: run.sh  -> rebuilds scratch db "r" and replays all history; logs to /tmp/rehearse/result.txt
B=$(cat /tmp/pgbin.txt); P="$B/psql -h /tmp/pgscratch -p 55432 -U postgres -X -q"
$P -d postgres -c "drop database if exists r" -c "create database r" >/dev/null
for r in anon authenticated service_role authenticator supabase_auth_admin supabase_storage_admin supabase_admin dashboard_user supabase_realtime_admin sandbox_exec_vhuixgcjmrmfowzrulac sandbox_exec; do $P -d postgres -c "drop role if exists $r" 2>/dev/null; done
$P -d r -v ON_ERROR_STOP=1 -f /tmp/rehearse/stubs.sql > /tmp/rehearse/stubs.log 2>&1 || { echo STUBS FAILED; tail -5 /tmp/rehearse/stubs.log; exit 1; }
$P -d r -c "alter database r set search_path = \"\$user\", public, extensions" 
: > /tmp/rehearse/result.txt
ok=0; bad=0
for f in /dev-server/supabase/migrations/*.sql /tmp/rehearse/gap.sql /dev-server/drizzle/migrations/*.sql; do
  src=/tmp/rehearse/cur.sql; if [ -f "/tmp/rehearse/patched/$(basename $f)" ]; then cp "/tmp/rehearse/patched/$(basename $f)" $src; else sed -E 's/^\s*CREATE EXTENSION IF NOT EXISTS (pg_cron|pg_net)[^;]*;//I' "$f" > $src; fi
  if out=$($P -d r -1 -v ON_ERROR_STOP=1 -f "$src" 2>&1 >/dev/null | rg -m1 'ERROR|FATAL'); [ -z "$out" ]; then ok=$((ok+1)); echo "OK $(basename $f)" >> /tmp/rehearse/result.txt
  else bad=$((bad+1)); echo "FAIL $(basename $f) :: $out" >> /tmp/rehearse/result.txt; fi
done
echo "ok=$ok bad=$bad"
