import { razorpayService, PaymentConfigError } from '../razorpayService.js';
import {
  PaymentGatewayError,
  PaymentVerificationError,
} from './provider.js';
import { getProviderOrderId } from './orderFields.js';

function isConfigError(err) {
  return err instanceof PaymentConfigError;
}

function gatewayStatus(err) {
  const code = err?.statusCode ?? err?.status_code;
  return Number.isFinite(code) ? Number(code) : null;
}

async function createPayment({ amount, currency, receipt, notes }) {
  const order = await razorpayService.createOrder({ amount, currency, receipt, notes });
  return {
    providerOrderId: order.id,
    amount: Number(order.amount),
    currency: order.currency,
  };
}

function buildCheckoutInfo({ order, user }) {
  return {
    key: razorpayService.getPublicKeyId(),
    order_id: getProviderOrderId(order),
    amount: order.paymentAmount,
    currency: order.paymentCurrency,
    name: process.env.FROM_NAME || 'Pizza Delivery',
    description: `Pizza order ${order._id}`,
    prefill: {
      name: user?.name || '',
      email: user?.email || '',
    },
  };
}

async function verifyPayment({ order, callback }) {
  const { providerOrderId, providerPaymentId, signature } = callback;

  if (
    typeof providerOrderId !== 'string' ||
    typeof providerPaymentId !== 'string' ||
    typeof signature !== 'string' ||
    !/^[0-9a-f]{64}$/i.test(signature)
  ) {
    throw new PaymentVerificationError('Invalid payment signature', 400);
  }

  let signatureValid;
  try {
    signatureValid = razorpayService.verifySignature({
      razorpayOrderId: providerOrderId,
      razorpayPaymentId: providerPaymentId,
      razorpaySignature: signature,
    });
  } catch (err) {
    if (isConfigError(err)) {
      throw err;
    }
    throw new PaymentGatewayError('Payment verification service unavailable', 502);
  }

  if (!signatureValid) {
    throw new PaymentVerificationError('Invalid payment signature', 400);
  }

  let payment;
  try {
    payment = await razorpayService.fetchPayment(providerPaymentId);
  } catch (err) {
    if (isConfigError(err)) {
      throw err;
    }
    const status = gatewayStatus(err);
    if (status === 400 || status === 404) {
      throw new PaymentVerificationError('Payment could not be verified', 400);
    }
    throw new PaymentGatewayError('Payment verification service unavailable', 502);
  }

  const matchesOrder = (candidate) =>
    candidate &&
    candidate.id === providerPaymentId &&
    candidate.order_id === getProviderOrderId(order) &&
    Number(candidate.amount) === order.paymentAmount &&
    candidate.currency === order.paymentCurrency;

  if (!matchesOrder(payment)) {
    throw new PaymentVerificationError('Payment details do not match this order', 400);
  }

  if (payment.status === 'authorized') {
    try {
      payment = await razorpayService.capturePayment(
        payment.id,
        payment.amount,
        payment.currency
      );
    } catch (err) {
      if (isConfigError(err)) {
        throw err;
      }
      throw new PaymentGatewayError(
        'Payment could not be captured. Please retry verification.',
        502
      );
    }
    if (!matchesOrder(payment)) {
      throw new PaymentVerificationError('Payment details do not match this order', 400);
    }
  }

  if (payment.status !== 'captured' || payment.captured === false) {
    throw new PaymentVerificationError('Payment is not captured', 400);
  }

  return {
    outcome: 'paid',
    providerOrderId,
    providerPaymentId,
    amount: Number(payment.amount),
    currency: payment.currency,
  };
}

async function fetchPayment(paymentId) {
  return razorpayService.fetchPayment(paymentId);
}

async function refundPayment(paymentId, options) {
  return razorpayService.refundPayment(paymentId, options);
}

async function fetchRefund(paymentId, refundId) {
  return razorpayService.fetchRefund(paymentId, refundId);
}

async function fetchRefundsForPayment(paymentId) {
  return razorpayService.fetchRefundsForPayment(paymentId);
}

export const razorpayProvider = {
  name: 'razorpay',
  isConfigured: () => razorpayService.isConfigured(),
  createPayment,
  buildCheckoutInfo,
  verifyPayment,
  fetchPayment,
  refundPayment,
  fetchRefund,
  fetchRefundsForPayment,
};

export default razorpayProvider;
