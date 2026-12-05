import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldEmailAlert, startLowStockJob } from '../jobs/lowStockAlert.js';

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

test('emails when the low-stock signature changes', () => {
  assert.equal(
    shouldEmailAlert({
      signature: 'a:1|b:2',
      lastSignature: 'a:1|b:3',
      lastAlertAt: Date.now(),
    }),
    true
  );
});

test('does not email the same signature within the repeat window', () => {
  const now = Date.now();
  assert.equal(
    shouldEmailAlert({
      signature: 'a:1|b:2',
      lastSignature: 'a:1|b:2',
      lastAlertAt: now - SIX_HOURS_MS + 1000,
      now,
    }),
    false
  );
});

test('emails the same signature after the repeat window', () => {
  const now = Date.now();
  assert.equal(
    shouldEmailAlert({
      signature: 'a:1|b:2',
      lastSignature: 'a:1|b:2',
      lastAlertAt: now - SIX_HOURS_MS - 1000,
      now,
    }),
    true
  );
});

test('force bypasses the repeat window', () => {
  const now = Date.now();
  assert.equal(
    shouldEmailAlert({
      signature: 'a:1|b:2',
      lastSignature: 'a:1|b:2',
      lastAlertAt: now,
      now,
      force: true,
    }),
    true
  );
});

test('does not start the in-process job in production', () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalAlerts = process.env.LOW_STOCK_ALERTS;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.LOW_STOCK_ALERTS;
    assert.equal(startLowStockJob(), null);
  } finally {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalAlerts === undefined) delete process.env.LOW_STOCK_ALERTS;
    else process.env.LOW_STOCK_ALERTS = originalAlerts;
  }
});
