import { PaymentConfigError } from './provider.js';
import razorpayProvider from './razorpayProvider.js';
import mockProvider from './mockProvider.js';

export function configuredProviderName() {
  return (process.env.PAYMENT_PROVIDER || 'razorpay').trim().toLowerCase();
}

export function isMockProviderAvailable() {
  return (
    process.env.NODE_ENV !== 'production' &&
    process.env.MOCK_PAYMENTS_ENABLED !== 'false'
  );
}

export function getPaymentProvider(name = configuredProviderName()) {
  const providerName = (name || 'razorpay').trim().toLowerCase();

  if (providerName === 'razorpay') {
    return razorpayProvider;
  }

  if (providerName === 'mock') {
    if (process.env.NODE_ENV === 'production') {
      throw new PaymentConfigError('Mock payments are not available in production');
    }
    if (process.env.MOCK_PAYMENTS_ENABLED === 'false') {
      throw new PaymentConfigError('Mock payments are disabled');
    }
    return mockProvider;
  }

  throw new PaymentConfigError(`Unknown payment provider: ${providerName}`);
}

export { mockProvider, razorpayProvider };
