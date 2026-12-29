require('dotenv').config();
const { pool } = require('../src/config/db');

async function run() {
  try {
    const tables = await pool.query(`
      SELECT COUNT(*)::int AS count
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    `);
    const migration = await pool.query('SELECT version, applied_at FROM schema_migrations ORDER BY version');
    const sample = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM users) AS users,
        (SELECT COUNT(*)::int FROM products) AS products,
        (SELECT COUNT(*)::int FROM orders) AS orders,
        (SELECT COUNT(*)::int FROM transactions) AS transactions
    `);
    console.log(JSON.stringify({ success: true, tableCount: tables.rows[0].count, migrations: migration.rows, sampleData: sample.rows[0] }, null, 2));
  } finally {
    await pool.end();
  }
}
run().catch((error) => { console.error(error.message); process.exit(1); });
