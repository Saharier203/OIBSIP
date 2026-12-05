import crypto from 'node:crypto';
import express from 'express';
import { runLowStockCheck } from '../jobs/lowStockAlert.js';

function timingSafeEqualStrings(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || !left || !right) {
    return false;
  }
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function requestSecret(req) {
  const headerSecret = req.get('x-cron-secret');
  if (headerSecret) {
    return headerSecret.trim();
  }
  const authorization = req.get('authorization') || '';
  return authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
}

export function createInternalRouter({ runCheck = runLowStockCheck } = {}) {
  const router = express.Router();

  router.post('/check-low-stock', async (req, res) => {
    const expected = (process.env.LOW_STOCK_CRON_SECRET || '').trim();
    if (!expected) {
      return res.status(503).json({ error: 'Low-stock check is not configured' });
    }

    const provided = requestSecret(req);
    if (!timingSafeEqualStrings(provided, expected)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
      const result = await runCheck();
      return res.json(result);
    } catch (err) {
      console.error('Low-stock check endpoint error:', err.message);
      return res.status(500).json({ error: 'Low-stock check failed' });
    }
  });

  return router;
}

export default createInternalRouter();
