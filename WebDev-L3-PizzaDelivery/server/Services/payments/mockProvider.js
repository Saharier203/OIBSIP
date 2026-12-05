import crypto from 'node:crypto';
import {
  PaymentConfigError,
  PaymentGatewayError,
  PaymentVerificationError,
} from './provider.js';
import { getProviderOrderId } from './orderFields.js';

const PROVIDER_NAME = 'mock';
const SCENARIOS = ['success', 'failed', 'cancelled'];
const STATUS_BY_SCENARIO = {
  success: 'success',
  failed: 'failed',
  cancelled: 'cancelled',
};

let ephemeralSecret = null;

function getSecret() {
  const configured = process.env.MOCK_PAYMENT_SECRET?.trim();
  if (configured) {
    return configured;
  }

  if (!ephemeralSecret) {
    ephemeralSecret = crypto.randomBytes(32).toString('hex');
    console.warn(
      '[payments] MOCK_PAYMENT_SECRET is not set; using an ephemeral development-only secret.'
    );
  }

  return ephemeralSecret;
}

function assertDevelopment() {
  if (process.env.NODE_ENV === 'production') {
    throw new PaymentConfigError('Mock payments are not available in production');
  }
  if (process.env.MOCK_PAYMENTS_ENABLED === 'false') {
    throw new PaymentConfigError('Mock payments are disabled');
  }
}

function sign(value) {
  return crypto.createHmac('sha256', getSecret()).update(value).digest('hex');
}

function safeHexEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') {
    return false;
  }
  if (!/^[0-9a-f]+$/i.test(left) || !/^[0-9a-f]+$/i.test(right)) {
    return false;
  }
  const leftBuffer = Buffer.from(left, 'hex');
  const rightBuffer = Buffer.from(right, 'hex');
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function createToken(data) {
  const body = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  return `${body}.${sign(body)}`;
}

function verifyToken(token) {
  if (typeof token !== 'string') {
    return null;
  }

  const [body, signature] = token.split('.');
  if (!body || !signature) {
    return null;
  }
  if (!safeHexEqual(signature, sign(body))) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function orderIdOf(order) {
  return String(order?._id ?? order?.id ?? '');
}

function callbackSignature(providerOrderId, providerPaymentId, status) {
  return sign(`${providerOrderId}|${providerPaymentId}|${status}`);
}

function newId(prefix) {
  return `${prefix}_${crypto.randomBytes(12).toString('hex')}`;
}

export class MockPaymentProvider {
  constructor() {
    this.name = PROVIDER_NAME;
    this.orders = new Map();
    this.payments = new Map();
    this.refunds = new Map();
  }

  reset() {
    this.orders.clear();
    this.payments.clear();
    this.refunds.clear();
  }

  isConfigured() {
    try {
      assertDevelopment();
      return true;
    } catch {
      return false;
    }
  }

  assertConfigured() {
    assertDevelopment();
  }

  createPayment({ order, amount, currency }) {
    this.assertConfigured();

    const orderId = orderIdOf(order);
    if (!orderId) {
      throw new PaymentVerificationError('Invalid order for mock payment', 400);
    }

    const providerOrderId = newId('mockord');
    const token = createToken({
      providerOrderId,
      orderId,
      amount,
      currency,
    });

    this.orders.set(providerOrderId, {
      providerOrderId,
      orderId,
      amount,
      currency,
      status: 'created',
      paymentId: null,
      token,
    });

    return {
      providerOrderId,
      amount,
      currency,
      clientPayload: {
        mockOrderId: providerOrderId,
        amount,
        currency,
        token,
        scenarios: [...SCENARIOS],
      },
    };
  }

  buildCheckoutInfo({ order, user }) {
    this.assertConfigured();

    const providerOrderId = getProviderOrderId(order);
    const transaction = providerOrderId ? this.orders.get(providerOrderId) : null;
    if (!transaction) {
      throw new PaymentVerificationError('Mock payment session was not found', 409);
    }

    return {
      provider: PROVIDER_NAME,
      mockOrderId: transaction.providerOrderId,
      amount: transaction.amount,
      currency: transaction.currency,
      token: transaction.token,
      scenarios: [...SCENARIOS],
      name: process.env.FROM_NAME || 'Pizza Delivery',
      description: `Pizza order ${order._id}`,
      prefill: {
        name: user?.name || '',
        email: user?.email || '',
      },
    };
  }

  simulate({ order, providerOrderId, scenario, token }) {
    this.assertConfigured();

    if (!SCENARIOS.includes(scenario)) {
      throw new PaymentVerificationError('Invalid mock payment scenario', 400);
    }

    const transaction = this.orders.get(providerOrderId);
    if (!transaction) {
      throw new PaymentVerificationError('Invalid mock transaction', 400);
    }

    const orderId = orderIdOf(order);
    if (transaction.orderId !== orderId) {
      throw new PaymentVerificationError('Mock transaction does not match this order', 400);
    }

    const claims = verifyToken(token);
    if (
      !claims ||
      claims.providerOrderId !== providerOrderId ||
      claims.orderId !== orderId ||
      Number(claims.amount) !== Number(transaction.amount) ||
      claims.currency !== transaction.currency
    ) {
      throw new PaymentVerificationError('Invalid mock payment token', 400);
    }

    const desiredStatus = STATUS_BY_SCENARIO[scenario];

    if (transaction.status === 'success' && desiredStatus !== 'success') {
      throw new PaymentVerificationError('Mock payment is already completed', 409);
    }

    if (transaction.status === desiredStatus && transaction.paymentId) {
      return this.callbackFor(transaction);
    }

    const paymentId =
      desiredStatus === transaction.status && transaction.paymentId
        ? transaction.paymentId
        : newId('mockpay');

    transaction.status = desiredStatus;
    transaction.paymentId = paymentId;

    this.payments.set(paymentId, {
      id: paymentId,
      providerOrderId,
      orderId,
      amount: transaction.amount,
      currency: transaction.currency,
      status: desiredStatus,
      amountRefunded: 0,
    });

    return this.callbackFor(transaction);
  }

  callbackFor(transaction) {
    return {
      providerOrderId: transaction.providerOrderId,
      providerPaymentId: transaction.paymentId,
      signature: callbackSignature(
        transaction.providerOrderId,
        transaction.paymentId,
        transaction.status
      ),
      outcome: transaction.status === 'success' ? 'paid' : transaction.status,
    };
  }

  verifyPayment({ order, callback }) {
    this.assertConfigured();

    const { providerOrderId, providerPaymentId, signature } = callback;

    if (
      typeof providerOrderId !== 'string' ||
      typeof providerPaymentId !== 'string' ||
      typeof signature !== 'string' ||
      !providerOrderId.trim() ||
      !providerPaymentId.trim() ||
      !signature.trim()
    ) {
      throw new PaymentVerificationError('Mock payment details are required', 400);
    }

    const payment = this.payments.get(providerPaymentId);
    if (!payment) {
      throw new PaymentVerificationError('Invalid mock transaction', 400);
    }

    if (payment.providerOrderId !== providerOrderId) {
      throw new PaymentVerificationError('Mock payment details do not match this order', 400);
    }

    if (payment.orderId !== orderIdOf(order)) {
      throw new PaymentVerificationError('Mock payment details do not match this order', 400);
    }

    const expected = callbackSignature(
      payment.providerOrderId,
      payment.id,
      payment.status
    );
    if (!safeHexEqual(signature, expected)) {
      throw new PaymentVerificationError('Invalid mock payment signature', 400);
    }

    if (
      Number(payment.amount) !== Number(order.paymentAmount) ||
      payment.currency !== order.paymentCurrency
    ) {
      throw new PaymentVerificationError('Mock payment details do not match this order', 400);
    }

    if (payment.status === 'success') {
      return {
        outcome: 'paid',
        providerOrderId,
        providerPaymentId,
        amount: payment.amount,
        currency: payment.currency,
      };
    }

    if (payment.status === 'failed') {
      return {
        outcome: 'failed',
        providerOrderId,
        providerPaymentId,
        amount: payment.amount,
        currency: payment.currency,
      };
    }

    if (payment.status === 'cancelled') {
      return {
        outcome: 'cancelled',
        providerOrderId,
        providerPaymentId,
        amount: payment.amount,
        currency: payment.currency,
      };
    }

    throw new PaymentVerificationError('Mock payment is not completed', 400);
  }

  fetchPayment(paymentId) {
    this.assertConfigured();

    const payment = this.payments.get(paymentId);
    if (!payment) {
      throw new PaymentGatewayError('Mock payment was not found', 404);
    }

    const refunded = payment.amountRefunded >= payment.amount;
    return {
      id: payment.id,
      order_id: payment.providerOrderId,
      amount: payment.amount,
      currency: payment.currency,
      status: refunded
        ? 'refunded'
        : payment.status === 'success'
          ? 'captured'
          : 'failed',
      amount_refunded: payment.amountRefunded,
      refund_status: refunded ? 'full' : null,
    };
  }

  refundPayment(paymentId, { amount } = {}) {
    this.assertConfigured();

    const payment = this.payments.get(paymentId);
    if (!payment) {
      throw new PaymentGatewayError('Mock payment was not found', 404);
    }
    if (payment.status !== 'success') {
      throw new PaymentGatewayError('Mock payment is not captured', 409);
    }

    const existing = [...this.refunds.values()].find(
      (refund) => refund.payment_id === paymentId && refund.status === 'processed'
    );
    if (existing) {
      return existing;
    }

    const refund = {
      id: newId('mockref'),
      payment_id: paymentId,
      amount: Number(amount ?? payment.amount),
      currency: payment.currency,
      status: 'processed',
    };

    payment.amountRefunded = refund.amount;
    this.refunds.set(refund.id, refund);
    return refund;
  }

  fetchRefund(paymentId, refundId) {
    this.assertConfigured();

    const refund = this.refunds.get(refundId);
    if (!refund || refund.payment_id !== paymentId) {
      throw new PaymentGatewayError('Mock refund was not found', 404);
    }
    return refund;
  }

  fetchRefundsForPayment(paymentId) {
    this.assertConfigured();
    return [...this.refunds.values()].filter((refund) => refund.payment_id === paymentId);
  }
}

export const mockProvider = new MockPaymentProvider();
export default mockProvider;
