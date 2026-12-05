import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { runLowStockCheck } from '../jobs/lowStockAlert.js';

try {
  await connectDB();
  const result = await runLowStockCheck({ force: true });
  console.log('Low-stock check result:', JSON.stringify(result, null, 2));
} catch (err) {
  console.error('Low-stock check failed:', err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
