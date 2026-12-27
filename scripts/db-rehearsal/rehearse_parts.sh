#!/bin/bash
cd /tmp/rehearse; B=$(cat /tmp/pgbin.txt); P="$B/psql -h /tmp/pgscratch -p 55432 -U postgres -X -q"; N=$1
$P -d postgres -c "drop database if exists r2" >/dev/null 2>&1
for r in anon authenticated service_role authenticator supabase_auth_admin supabase_storage_admin supabase_admin dashboard_user supabase_realtime_admin sandbox_exec_vhuixgcjmrmfowzrulac sandbox_exec; do $P -d postgres -c "drop role if exists $r" 2>/dev/null; done
$P -d postgres -c "create database r2" >/dev/null
$P -d r2 -v ON_ERROR_STOP=1 -f stubs.sql >/dev/null 2>stubs.err || { tail -3 stubs.err; exit 1; }
$P -d r2 -c 'alter database r2 set search_path = "$user", public, extensions'
for i in $(seq 1 $N); do sed -E 's/^\s*CREATE EXTENSION IF NOT EXISTS (pg_cron|pg_net)[^;]*;//I' out/rebuild-part-$i-of-$N.sql > cur_part.sql; $P -d r2 -v ON_ERROR_STOP=1 -f cur_part.sql >/dev/null 2>part$i.err; echo "part $i exit $? $(rg -m2 'ERROR' part$i.err | cut -c1-250)"; done
