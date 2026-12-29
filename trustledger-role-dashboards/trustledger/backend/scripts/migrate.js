require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../src/config/db');

async function run() {
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock(731942)');
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(200) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);

    const schemaVersion = '000_initial_schema';
    const alreadyApplied = await client.query(
      'SELECT 1 FROM schema_migrations WHERE version = $1', [schemaVersion]
    );
    if (alreadyApplied.rowCount === 0) {
      const schemaPath = path.join(__dirname, '../../database/schema.sql');
      const sql = fs.readFileSync(schemaPath, 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [schemaVersion]);
        await client.query('COMMIT');
        console.log(`Applied ${schemaVersion}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    } else {
      console.log(`${schemaVersion} already applied`);
    }

    const dir = path.join(__dirname, '../../database/migrations');
    const files = fs.readdirSync(dir).filter((file) => /^\d+.*\.sql$/i.test(file)).sort();
    for (const file of files) {
      const applied = await client.query('SELECT 1 FROM schema_migrations WHERE version = $1', [file]);
      if (applied.rowCount > 0) {
        console.log(`Skipped ${file} (already applied)`);
        continue;
      }
      await client.query('BEGIN');
      try {
        await client.query(fs.readFileSync(path.join(dir, file), 'utf8'));
        await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(`Applied ${file}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file} failed: ${error.message}`);
      }
    }
    console.log('Database migrations complete.');
  } finally {
    try { await client.query('SELECT pg_advisory_unlock(731942)'); } catch (_) {}
    client.release();
    await pool.end();
  }
}

run().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
