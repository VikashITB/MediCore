BEGIN;

DO $$ DECLARE provider uuid; patient uuid; dept uuid; admin uuid; conflict_ok boolean := false; BEGIN
  SELECT id INTO provider FROM providers LIMIT 1;
  SELECT id INTO patient FROM patients LIMIT 1;
  SELECT id INTO dept FROM departments LIMIT 1;
  SELECT id INTO admin FROM users WHERE role = 'admin' LIMIT 1;

  INSERT INTO appointments (patient_id, provider_id, department_id, booked_by, reason, starts_at, ends_at)
  VALUES (patient, provider, dept, admin, 'TEST baseline appointment', '2040-01-01 10:00+00', '2040-01-01 11:00+00');

  BEGIN
    INSERT INTO appointments (patient_id, provider_id, department_id, booked_by, reason, starts_at, ends_at)
    VALUES (patient, provider, dept, admin, 'TEST overlapping appointment', '2040-01-01 10:15+00', '2040-01-01 10:45+00');
  EXCEPTION WHEN exclusion_violation THEN conflict_ok := true;
  END;
  IF NOT conflict_ok THEN RAISE EXCEPTION 'overlapping appointment was not rejected'; END IF;

  INSERT INTO appointments (patient_id, provider_id, department_id, booked_by, status, reason, starts_at, ends_at)
  VALUES (patient, provider, dept, admin, 'cancelled', 'TEST cancelled appointment', '2040-01-01 10:00+00', '2040-01-01 11:00+00');

  UPDATE appointments SET status = 'cancelled' WHERE reason = 'TEST baseline appointment';
  INSERT INTO appointments (patient_id, provider_id, department_id, booked_by, reason, starts_at, ends_at)
  VALUES (patient, provider, dept, admin, 'TEST booking after cancellation', '2040-01-01 10:15+00', '2040-01-01 10:45+00');
  BEGIN
    INSERT INTO appointments (patient_id, provider_id, department_id, booked_by, reason, starts_at, ends_at)
    VALUES ('ffffffff-ffff-ffff-ffff-ffffffffffff', provider, dept, admin, 'TEST invalid foreign key', '2040-01-02 10:00+00', '2040-01-02 10:30+00');
    RAISE EXCEPTION 'foreign key was not rejected';
  EXCEPTION WHEN foreign_key_violation THEN NULL;
  END;
  DELETE FROM appointments WHERE reason LIKE 'TEST %';

  BEGIN
    INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id) VALUES (admin, 'TEST', 'patient', patient);
    UPDATE audit_logs SET action = 'MUTATED' WHERE action = 'TEST';
    RAISE EXCEPTION 'audit log update was not rejected';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id) VALUES (admin, 'TEST_DELETE', 'patient', patient);
    DELETE FROM audit_logs WHERE action = 'TEST_DELETE';
    RAISE EXCEPTION 'audit log delete was not rejected';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

ROLLBACK;

-- Foreign-key rejection is verified separately by the Node runner because it needs
-- a temporary transaction and a deliberately invalid UUID.
