import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createInternalRouter } from '../routes/internal.js';

const originalSecret = process.env.LOW_STOCK_CRON_SECRET;

test.afterEach(() => {
  if (originalSecret === undefined) {
    delete process.env.LOW_STOCK_CRON_SECRET;
  } else {
    process.env.LOW_STOCK_CRON_SECRET = originalSecret;
  }
});

async function withServer(runCheck, fn) {
  const app = express();
  app.use('/api/internal', createInternalRouter({ runCheck }));
  const server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  const { port } = server.address();
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('returns 503 when the cron secret is not configured', async () => {
  delete process.env.LOW_STOCK_CRON_SECRET;

  await withServer(
    async () => ({ lowStock: 0, emailed: false }),
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/internal/check-low-stock`, {
        method: 'POST',
      });
      assert.equal(response.status, 503);
    }
  );
});

test('returns 401 without a valid secret', async () => {
  process.env.LOW_STOCK_CRON_SECRET = 'test-secret';

  await withServer(
    async () => ({ lowStock: 0, emailed: false }),
    async (baseUrl) => {
      const missing = await fetch(`${baseUrl}/api/internal/check-low-stock`, {
        method: 'POST',
      });
      assert.equal(missing.status, 401);

      const wrong = await fetch(`${baseUrl}/api/internal/check-low-stock`, {
        method: 'POST',
        headers: { 'x-cron-secret': 'wrong-secret' },
      });
      assert.equal(wrong.status, 401);
    }
  );
});

test('runs the low-stock check with a valid header secret', async () => {
  process.env.LOW_STOCK_CRON_SECRET = 'test-secret';
  let calls = 0;

  await withServer(
    async () => {
      calls += 1;
      return { lowStock: 2, emailed: true, stateSaved: true };
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/internal/check-low-stock`, {
        method: 'POST',
        headers: { 'x-cron-secret': 'test-secret' },
      });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        lowStock: 2,
        emailed: true,
        stateSaved: true,
      });
      assert.equal(calls, 1);
    }
  );
});

test('accepts a Bearer secret', async () => {
  process.env.LOW_STOCK_CRON_SECRET = 'test-secret';

  await withServer(
    async () => ({ lowStock: 0, emailed: false }),
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/internal/check-low-stock`, {
        method: 'POST',
        headers: { authorization: 'Bearer test-secret' },
      });
      assert.equal(response.status, 200);
    }
  );
});

test('returns 500 when the low-stock check fails', async () => {
  process.env.LOW_STOCK_CRON_SECRET = 'test-secret';

  await withServer(
    async () => {
      throw new Error('test failure');
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/internal/check-low-stock`, {
        method: 'POST',
        headers: { 'x-cron-secret': 'test-secret' },
      });
      assert.equal(response.status, 500);
    }
  );
});
