const express = require('express');
const { checkDatabase } = require('../config/db');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const database = await checkDatabase();
    res.json({
      success: true,
      service: 'TrustLedger API',
      status: 'healthy',
      database: 'connected',
      databaseName: database.database_name,
      timestamp: database.database_time
    });
  } catch (error) {
    res.status(503).json({
      success: false,
      service: 'TrustLedger API',
      status: 'unhealthy',
      database: 'disconnected'
    });
  }
});

module.exports = router;
