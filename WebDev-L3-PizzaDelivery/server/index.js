import 'dotenv/config';

import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import orderRoutes from './routes/orders.js';
import adminOrderRoutes from './routes/adminOrders.js';
import adminInventoryRoutes from './routes/adminInventory.js';
import internalRoutes from './routes/internal.js';
import { requireAuth } from './middleware/auth.js';
import { connectDB } from './config/db.js';
import { startLowStockJob } from './jobs/lowStockAlert.js';
import { configuredProviderName, getPaymentProvider } from './Services/payments/index.js';

const app = express();
const port = process.env.PORT || 5000;

try {
  const providerName = configuredProviderName();
  const provider = getPaymentProvider(providerName);
  console.log(`Payment provider: ${providerName} (configured: ${provider.isConfigured()})`);
} catch (err) {
  console.warn(`Payment provider unavailable: ${err.message}`);
}

// Parse JSON bodies and cookies
app.use(express.json());
app.use(cookieParser());

// Allow the Vite dev server on any localhost port plus any explicit
// CLIENT_URL origins (comma-separated) for direct cross-origin deployments.
const allowedOrigins = new Set(
  (process.env.CLIENT_URL || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
);

app.use(cors({
  origin(origin, callback) {
    if (
      !origin ||
      /^http:\/\/localhost:\d+$/.test(origin) ||
      allowedOrigins.has(origin)
    ) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true,
}));

// Health check (no DB needed)
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Server is running' });
});

// --- Auth routes ---
app.use('/api/auth', authRoutes);

// --- Catalog routes (public) ---
app.use('/api/catalog', catalogRoutes);

// --- Customer order routes ---
app.use('/api/orders', orderRoutes);

// --- Admin order routes ---
app.use('/api/admin/orders', adminOrderRoutes);

// --- Admin inventory routes ---
app.use('/api/admin/inventory', adminInventoryRoutes);

// --- Internal scheduler routes (secret token) ---
app.use('/api/internal', internalRoutes);

// --- Protected example route (demo) ---
app.get('/api/protected', requireAuth, (req, res) => {
  res.json({ message: 'This is a protected route', user: req.user });
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found', code: 'NOT_FOUND' });
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({ error: 'Invalid JSON request body.', code: 'INVALID_JSON' });
  }
  console.error('Unhandled request error:', err);
  res.status(500).json({ error: 'Internal server error', code: 'SERVER_ERROR' });
});

try {
  await connectDB();
  console.log('Connected to MongoDB');
  startLowStockJob();
} catch (err) {
  console.error('MongoDB connection error (server still starting):', err.message);
}

const server = app.listen(port, () => console.log(`Server running on port ${port}`));

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `Port ${port} is already in use. Stop the other server or set PORT to a free port.`
    );
  } else {
    console.error('HTTP server error:', err.message);
  }
  process.exit(1);
});