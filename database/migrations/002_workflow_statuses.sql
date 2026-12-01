BEGIN;

ALTER TYPE appointment_status ADD VALUE IF NOT EXISTS 'in_progress';

INSERT INTO schema_migrations (version) VALUES ('002_workflow_statuses') ON CONFLICT (version) DO NOTHING;

COMMIT;
