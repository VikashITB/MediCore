import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import pg from 'pg';

const { Pool } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const pool = new Pool({
  connectionString: process.env.DATABASE_URL ?? 'postgresql://medicore:medicore@localhost:5433/medicore',
});

const sql = async (relativePath) => readFile(path.join(root, relativePath), 'utf8');
const migrationFiles = async () => (await readdir(path.join(root, 'database/migrations')))
  .filter((file) => file.endsWith('.sql')).sort();

async function migrate() {
  for (const file of await migrationFiles()) {
    const version = file.replace(/\.sql$/, '');
    const table = await pool.query("SELECT to_regclass('public.schema_migrations') AS name");
    const already = table.rows[0].name ? await pool.query('SELECT 1 FROM schema_migrations WHERE version = $1', [version]) : { rowCount: 0 };
    if (already.rowCount) continue;
    await pool.query(await sql(`database/migrations/${file}`));
    console.log(`Migration applied: ${version}`);
  }
}

async function seed() {
  await pool.query(await sql('database/seeds/001_demo_seed.sql'));
  console.log('Seed applied: 001_demo_seed (DEMO/SYNTHETIC only)');
}

async function status() {
  const result = await pool.query("SELECT version, applied_at FROM schema_migrations ORDER BY version");
  console.table(result.rows);
}

async function verify() {
  const client = await pool.connect();
  try {
    const base = await client.query('SELECT current_database() AS database, current_user AS user');
    console.log(`Connected to ${base.rows[0].database} as ${base.rows[0].user}`);
    await client.query('BEGIN');
    const ids = (await client.query("SELECT (SELECT id FROM providers LIMIT 1) provider_id, (SELECT id FROM patients LIMIT 1) patient_id, (SELECT id FROM departments LIMIT 1) department_id, (SELECT id FROM users WHERE role='admin' LIMIT 1) admin_id")).rows[0];
    await client.query(`INSERT INTO appointments (patient_id, provider_id, department_id, booked_by, reason, starts_at, ends_at) VALUES ($1,$2,$3,$4,'VERIFY baseline','2041-01-01 10:00+00','2041-01-01 11:00+00')`, [ids.patient_id, ids.provider_id, ids.department_id, ids.admin_id]);
    await client.query('SAVEPOINT overlap_check');
    try {
      await client.query(`INSERT INTO appointments (patient_id, provider_id, department_id, booked_by, reason, starts_at, ends_at) VALUES ($1,$2,$3,$4,'VERIFY overlap','2041-01-01 10:15+00','2041-01-01 10:45+00')`, [ids.patient_id, ids.provider_id, ids.department_id, ids.admin_id]);
      throw new Error('overlap was not rejected');
    } catch (error) {
      if (error.code !== '23P01') throw error;
      await client.query('ROLLBACK TO SAVEPOINT overlap_check');
      console.log('PASS appointment overlap rejected with PostgreSQL 23P01');
    }
    await client.query("UPDATE appointments SET status = 'cancelled' WHERE reason = 'VERIFY baseline'");
    await client.query(`INSERT INTO appointments (patient_id, provider_id, department_id, booked_by, reason, starts_at, ends_at) VALUES ($1,$2,$3,$4,'VERIFY after cancellation','2041-01-01 10:15+00','2041-01-01 10:45+00')`, [ids.patient_id, ids.provider_id, ids.department_id, ids.admin_id]);
    console.log('PASS cancelled appointment does not block booking');
    await client.query(`INSERT INTO appointments (patient_id, provider_id, department_id, booked_by, reason, starts_at, ends_at) VALUES ($1,$2,$3,$4,'VERIFY non-overlap','2041-01-01 11:00+00','2041-01-01 11:30+00')`, [ids.patient_id, ids.provider_id, ids.department_id, ids.admin_id]);
    console.log('PASS non-overlapping appointment succeeds');
    await client.query('SAVEPOINT foreign_key_check');
    try {
      await client.query(`INSERT INTO appointments (patient_id, provider_id, department_id, booked_by, reason, starts_at, ends_at) VALUES ('ffffffff-ffff-ffff-ffff-ffffffffffff',$1,$2,$3,'VERIFY invalid foreign key','2041-01-02 10:00+00','2041-01-02 10:30+00')`, [ids.provider_id, ids.department_id, ids.admin_id]);
      throw new Error('foreign key was not rejected');
    } catch (error) {
      if (error.code !== '23503') throw error;
      await client.query('ROLLBACK TO SAVEPOINT foreign_key_check');
      console.log('PASS invalid patient foreign key rejected');
    }
  } catch (error) {
    throw error;
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
  const fk = await pool.query("SELECT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'appointments_patient_id_fkey') AS foreign_key_present");
  if (!fk.rows[0].foreign_key_present) throw new Error('patient foreign key missing');
  console.log('PASS foreign-key constraints present');

  const audit = await pool.connect();
  try {
    await audit.query('BEGIN');
    const inserted = await audit.query("INSERT INTO audit_logs (action, entity_type) VALUES ('VERIFY', 'foundation') RETURNING id");
    for (const statement of [
      `UPDATE audit_logs SET action = 'MUTATED' WHERE id = $1`,
      `DELETE FROM audit_logs WHERE id = $1`,
    ]) {
      await audit.query('SAVEPOINT audit_mutation_check');
      try {
        await audit.query(statement, [inserted.rows[0].id]);
        throw new Error('audit log mutation was not rejected');
      } catch (error) {
        if (error.code !== '42501') throw error;
        await audit.query('ROLLBACK TO SAVEPOINT audit_mutation_check');
      }
    }
    await audit.query('ROLLBACK');
    console.log('PASS audit log UPDATE and DELETE are blocked');
  } finally { audit.release(); }
}

const command = process.argv[2] ?? 'status';
try {
  await ({ migrate, seed, status, verify }[command] ?? (() => { throw new Error(`Unknown command: ${command}`); }))();
} finally { await pool.end(); }
