-- Run after migration and seed with: psql "$env:DATABASE_URL" -f database/scripts/verify-foundation.sql
SELECT extname FROM pg_extension WHERE extname IN ('btree_gist', 'pgcrypto') ORDER BY extname;
SELECT conname FROM pg_constraint WHERE conname LIKE 'appointments_%excl%';
SELECT tgname FROM pg_trigger WHERE tgname = 'audit_logs_append_only';
SELECT role, count(*) FROM users GROUP BY role ORDER BY role;
SELECT count(*) AS synthetic_patients FROM patients WHERE synthetic_data;
