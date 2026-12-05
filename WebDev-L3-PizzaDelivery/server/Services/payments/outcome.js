import { PAYMENT_OUTCOMES } from './provider.js';

export function paymentPatchForOutcome(verification) {
  if (!verification || !PAYMENT_OUTCOMES.includes(verification.outcome)) {
    throw new Error('Invalid payment outcome');
  }

  if (verification.outcome === 'paid') {
    return {
      paymentStatus: 'paid',
      paidAt: new Date(),
    };
  }

  if (verification.outcome === 'failed') {
    return { paymentStatus: 'failed' };
  }

  return null;
}
