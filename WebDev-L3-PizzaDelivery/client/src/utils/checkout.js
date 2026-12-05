import api from '../api/api';

const RAZORPAY_SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';
const VERIFY_DELAYS_MS = [0, 1500, 3000, 5000];
const PENDING_STORAGE_PREFIX = 'pizza_pending_payment_';

export function loadRazorpayScript() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) {
      resolve(window.Razorpay);
      return;
    }

    const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT}"]`);
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.Razorpay) resolve(window.Razorpay);
        else reject(new Error('Payment gateway could not be loaded'));
      });
      existing.addEventListener('error', () =>
        reject(new Error('Payment gateway could not be loaded'))
      );
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT;
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) resolve(window.Razorpay);
      else reject(new Error('Payment gateway could not be loaded'));
    };
    script.onerror = () => reject(new Error('Payment gateway could not be loaded'));
    document.body.appendChild(script);
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function pendingKey(orderId) {
  return `${PENDING_STORAGE_PREFIX}${orderId}`;
}

function storePendingVerification(orderId, response) {
  try {
    sessionStorage.setItem(pendingKey(orderId), JSON.stringify(response));
  } catch {
    // Ignore storage failures; the user can still retry from the orders page.
  }
}

function clearPendingVerification(orderId) {
  try {
    sessionStorage.removeItem(pendingKey(orderId));
  } catch {
    // Ignore storage failures.
  }
}

export function getPendingVerification(orderId) {
  try {
    const raw = sessionStorage.getItem(pendingKey(orderId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const providerOrderId = parsed?.providerOrderId ?? parsed?.razorpay_order_id;
    const providerPaymentId = parsed?.providerPaymentId ?? parsed?.razorpay_payment_id;
    const signature = parsed?.signature ?? parsed?.razorpay_signature;

    if (
      typeof providerOrderId !== 'string' ||
      typeof providerPaymentId !== 'string' ||
      typeof signature !== 'string'
    ) {
      return null;
    }

    return { providerOrderId, providerPaymentId, signature };
  } catch {
    return null;
  }
}

function isRetryableVerificationError(error) {
  if (!error?.response) return true;
  const status = error.response.status;
  if (status === 408 || status === 429) return true;
  return status >= 500 && status !== 503;
}

export function isVerificationPendingError(error) {
  return Boolean(error?.verificationPending);
}

async function verifyPayment(orderId, response) {
  let lastError = null;

  for (let attempt = 0; attempt < VERIFY_DELAYS_MS.length; attempt += 1) {
    if (VERIFY_DELAYS_MS[attempt] > 0) {
      await sleep(VERIFY_DELAYS_MS[attempt]);
    }

    try {
      const { data } = await api.post(`/orders/${orderId}/payment/verify`, {
        providerOrderId: response.providerOrderId,
        providerPaymentId: response.providerPaymentId,
        signature: response.signature,
      });
      return data;
    } catch (err) {
      lastError = err;
      if (!isRetryableVerificationError(err)) {
        throw err;
      }
    }
  }

  const pendingError = new Error(
    'Your payment may have been received, but we could not confirm it yet. Check your order status before trying again.'
  );
  pendingError.verificationPending = true;
  pendingError.cause = lastError;
  throw pendingError;
}

export async function retryPendingVerification(orderId) {
  const pending = getPendingVerification(orderId);
  if (!pending) {
    throw new Error('No pending payment confirmation was found for this order.');
  }

  try {
    const verified = await verifyPayment(orderId, pending);
    clearPendingVerification(orderId);
    return verified;
  } catch (err) {
    if (!isVerificationPendingError(err)) {
      clearPendingVerification(orderId);
    }
    throw err;
  }
}

export async function payOrder(orderId, prefill = {}) {
  const { data } = await api.post(`/orders/${orderId}/payment`);

  if (data.provider === 'mock') {
    return { mock: true, checkout: data };
  }

  const Razorpay = await loadRazorpayScript();

  return new Promise((resolve, reject) => {
    let settled = false;
    let handlerStarted = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };

    let checkout;
    try {
      checkout = new Razorpay({
        key: data.key,
        amount: data.amount,
        currency: data.currency,
        name: data.name,
        description: data.description,
        order_id: data.order_id,
        prefill: {
          name: data.prefill?.name || prefill.name || '',
          email: data.prefill?.email || prefill.email || '',
        },
        theme: { color: '#D93627' },
        handler: async (response) => {
          handlerStarted = true;
          const verificationPayload = {
            providerOrderId: response.razorpay_order_id,
            providerPaymentId: response.razorpay_payment_id,
            signature: response.razorpay_signature,
          };
          storePendingVerification(orderId, verificationPayload);

          try {
            const verified = await verifyPayment(orderId, verificationPayload);
            clearPendingVerification(orderId);
            finish({
              paid: true,
              order: verified.order,
              alreadyPaid: Boolean(verified.alreadyPaid),
            });
          } catch (err) {
            if (!isVerificationPendingError(err)) {
              clearPendingVerification(orderId);
            }
            fail(err);
          }
        },
        modal: {
          ondismiss: () => {
            if (handlerStarted) return;
            finish({ paid: false, dismissed: true });
          },
        },
      });
    } catch (err) {
      fail(err);
      return;
    }

    checkout.on('payment.failed', (response) => {
      const error = new Error(response?.error?.description || 'Payment failed');
      error.paymentFailed = true;
      fail(error);
    });

    try {
      checkout.open();
    } catch (err) {
      fail(err);
    }
  });
}

export async function simulateMockPayment(orderId, checkout, scenario) {
  const { data } = await api.post(`/orders/${orderId}/payment/mock/simulate`, {
    mockOrderId: checkout.mockOrderId,
    scenario,
    token: checkout.token,
  });

  if (scenario === 'cancelled') {
    clearPendingVerification(orderId);
    return { paid: false, cancelled: true, outcome: 'cancelled' };
  }

  const callback = {
    providerOrderId: data.callback.providerOrderId,
    providerPaymentId: data.callback.providerPaymentId,
    signature: data.callback.signature,
  };

  storePendingVerification(orderId, callback);

  try {
    const verified = await verifyPayment(orderId, callback);
    clearPendingVerification(orderId);
    return {
      paid: verified.order?.paymentStatus === 'paid',
      order: verified.order,
      alreadyPaid: Boolean(verified.alreadyPaid),
      outcome: data.outcome,
    };
  } catch (err) {
    if (!isVerificationPendingError(err)) {
      clearPendingVerification(orderId);
    }
    throw err;
  }
}

export function paymentErrorMessage(error) {
  if (isVerificationPendingError(error)) {
    return 'Your payment may have been received, but we could not confirm it yet. Check your order status before trying again.';
  }
  if (error?.response?.status === 503) {
    return 'Online payment is currently unavailable. Please try again later.';
  }
  return (
    error?.response?.data?.error ||
    error?.message ||
    'Payment could not be completed. Please try again.'
  );
}
