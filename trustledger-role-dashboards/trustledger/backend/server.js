require('dotenv').config();
const app = require('./src/app');
const { pool } = require('./src/config/db');

const port = Number(process.env.PORT || 3000);
const server = app.listen(port, () => {
  console.log(`TrustLedger API listening at http://localhost:${port}`);
});

async function shutdown(signal) {
  console.log(`${signal} received. Closing server...`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
