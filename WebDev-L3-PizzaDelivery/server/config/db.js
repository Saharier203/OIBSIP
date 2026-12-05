import dns from 'node:dns';
import mongoose from 'mongoose';

// A dropped Atlas/network connection emits an 'error' event on the Mongoose
// connection. Without a listener, Node treats that as an unhandled 'error'
// event and crashes the whole process (which surfaces to the browser as an
// ECONNRESET on the in-flight request). Log it instead and let Mongoose retry.
mongoose.connection.on('error', (err) => {
  console.error('MongoDB connection error:', err?.message || err);
});

mongoose.connection.on('disconnected', () => {
  console.warn('MongoDB disconnected; Mongoose will attempt to reconnect.');
});

mongoose.connection.on('reconnected', () => {
  console.log('MongoDB reconnected.');
});

async function ensureSrvDns(uri) {
  if (!uri?.startsWith('mongodb+srv://')) return;
  const host = uri.replace('mongodb+srv://', '').split('@').pop().split(/[/?]/)[0];
  try {
    await dns.promises.resolveSrv(`_mongodb._tcp.${host}`);
  } catch (err) {
    if (['EBADRESP', 'ESERVFAIL', 'ETIMEOUT', 'ECONNREFUSED'].includes(err.code)) {
      const servers = (process.env.MONGODB_DNS_SERVERS || '9.9.9.9,149.112.112.112').split(',');
      dns.setServers(servers);
    }
  }
}

export async function connectDB(uri = process.env.MONGODB_URI) {
  await ensureSrvDns(uri);
  return mongoose.connect(uri);
}
