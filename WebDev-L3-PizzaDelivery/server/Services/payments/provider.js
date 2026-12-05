export { PaymentConfigError } from '../razorpayService.js';

export class PaymentVerificationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'PaymentVerificationError';
    this.status = status;
  }
}

export class PaymentGatewayError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'PaymentGatewayError';
    this.status = status;
  }
}

export const PAYMENT_OUTCOMES = ['paid', 'failed', 'cancelled'];

export const PAYMENT_PROVIDER_NAMES = ['razorpay', 'mock', 'bkash'];
