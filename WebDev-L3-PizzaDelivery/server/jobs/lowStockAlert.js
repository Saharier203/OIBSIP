import cron from 'node-cron';
import InventoryItem from '../Models/InventoryItem.js';
import { sendEmail } from '../Services/emailService.js';

const REPEAT_INTERVAL_MS = 6 * 60 * 60 * 1000;

let lastSignature = null;
let lastAlertAt = 0;
let running = false;

function alertRecipient() {
  return (
    process.env.LOW_STOCK_EMAIL ||
    process.env.ADMIN_EMAIL ||
    process.env.FROM_EMAIL ||
    ''
  ).trim();
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildHtml(items) {
  const rows = items
    .map(
      (item) => `
        <tr>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;">${escapeHtml(item.name)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;text-transform:capitalize;">${escapeHtml(item.category)}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;color:#c0392b;font-weight:bold;">${item.stock} ${escapeHtml(item.stockUnit || '')}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;">${item.lowStockThreshold}</td>
        </tr>`
    )
    .join('');

  return `
    <div style="font-family:Arial,sans-serif;color:#24211F;">
      <h2 style="color:#D93627;">Low stock alert</h2>
      <p>The following ${items.length} inventory item(s) are at or below their low-stock threshold:</p>
      <table style="border-collapse:collapse;width:100%;max-width:640px;">
        <thead>
          <tr style="text-align:left;background:#FFF9F0;">
            <th style="padding:8px 12px;">Item</th>
            <th style="padding:8px 12px;">Category</th>
            <th style="padding:8px 12px;">Stock</th>
            <th style="padding:8px 12px;">Threshold</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <p style="margin-top:16px;">Please restock these items from the admin inventory page.</p>
    </div>`;
}

export async function runLowStockCheck({ force = false } = {}) {
  if (running) {
    return { skipped: true, reason: 'check already running' };
  }

  running = true;
  try {
    const items = await InventoryItem.find({
      $expr: {
        $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 10] }],
      },
    }).sort({ stock: 1, name: 1 });

    if (items.length === 0) {
      lastSignature = '';
      return { lowStock: 0, emailed: false };
    }

    const signature = items
      .map((item) => `${item._id}:${item.stock}`)
      .join('|');
    const shouldEmail =
      force || signature !== lastSignature || Date.now() - lastAlertAt > REPEAT_INTERVAL_MS;

    if (!shouldEmail) {
      return { lowStock: items.length, emailed: false, reason: 'no change since last alert' };
    }

    const to = alertRecipient();
    if (!to) {
      lastSignature = signature;
      console.warn(
        'Low stock alert skipped: set LOW_STOCK_EMAIL or ADMIN_EMAIL to receive alerts.'
      );
      return { lowStock: items.length, emailed: false, reason: 'no recipient configured' };
    }

    await sendEmail({
      to,
      subject: `Low stock alert: ${items.length} item(s) need restocking`,
      html: buildHtml(items),
    });

    lastSignature = signature;
    lastAlertAt = Date.now();
    return { lowStock: items.length, emailed: true };
  } finally {
    running = false;
  }
}

export function startLowStockJob() {
  if (process.env.LOW_STOCK_ALERTS === 'false') {
    console.log('Low-stock alerts disabled (LOW_STOCK_ALERTS=false)');
    return null;
  }

  const expression = process.env.LOW_STOCK_CRON || '0 * * * *';
  if (!cron.validate(expression)) {
    console.error(`Invalid LOW_STOCK_CRON expression "${expression}"; low-stock alerts not started.`);
    return null;
  }

  const task = cron.schedule(expression, () => {
    runLowStockCheck()
      .then((result) => {
        if (result.emailed) {
          console.log(`Low-stock alert emailed for ${result.lowStock} item(s).`);
        }
      })
      .catch((err) => console.error('Low-stock check failed:', err.message));
  });

  console.log(`Low-stock alerts scheduled (${expression}).`);
  return task;
}
