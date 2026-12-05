import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { MockPaymentProvider } from '../Services/payments/mockProvider.js';
import { getPaymentProvider } from '../Services/payments/index.js';
import {
  PaymentConfigError,
  PaymentVerificationError,
} from '../Services/payments/provider.js';
import { paymentPatchForOutcome } from '../Services/payments/outcome.js';

const ORDER_ID = '507f1f77bcf86cd799439011';
const ORDER_ID_2 = '507f1f77bcf86cd799439012';

const savedEnv = {};

function saveEnv() {
  for (const key of [
    'NODE_ENV',
    'MOCK_PAYMENTS_ENABLED',
    'MOCK_PAYMENT_SECRET',
    'PAYMENT_PROVIDER',
  ]) {
    savedEnv[key] = process.env[key];
  }
}

function restoreEnv() {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

beforeEach(() => {
  saveEnv();
  process.env.NODE_ENV = 'test';
  process.env.MOCK_PAYMENTS_ENABLED = 'true';
  process.env.MOCK_PAYMENT_SECRET = 'test-mock-secret';
  process.env.PAYMENT_PROVIDER = 'mock';
});

afterEach(() => {
  restoreEnv();
});

function makeOrder(overrides = {}) {
  return {
    _id: ORDER_ID,
    paymentProvider: 'mock',
    paymentStatus: 'pending',
    paymentAmount: 50000,
    paymentCurrency: 'INR',
    ...overrides,
  };
}

function createCheckout(provider, order, amount = 50000) {
  const created = provider.createPayment({ order, amount, currency: 'INR' });
  return {
    providerOrderId: created.providerOrderId,
    token: created.clientPayload.token,
    amount: created.amount,
    currency: created.currency,
  };
}

function simulate(provider, order, checkout, scenario) {
  return provider.simulate({
    order,
    providerOrderId: checkout.providerOrderId,
    scenario,
    token: checkout.token,
  });
}

test('successful mock payment is verified as paid', async () => {
  const provider = new MockPaymentProvider();
  const order = makeOrder();
  const checkout = createCheckout(provider, order);

  const callback = simulate(provider, order, checkout, 'success');
  const result = await provider.verifyPayment({ order, callback });

  assert.equal(result.outcome, 'paid');
  assert.equal(result.providerPaymentId, callback.providerPaymentId);

  const patch = paymentPatchForOutcome(result);
  assert.equal(patch.paymentStatus, 'paid');
  assert.ok(patch.paidAt instanceof Date);
});

test('failed mock payment does not mark the order paid', async () => {
  const provider = new MockPaymentProvider();
  const order = makeOrder();
  const checkout = createCheckout(provider, order);

  const callback = simulate(provider, order, checkout, 'failed');
  const result = await provider.verifyPayment({ order, callback });

  assert.equal(result.outcome, 'failed');
  assert.notEqual(result.outcome, 'paid');
  assert.equal(order.paymentStatus, 'pending');

  const patch = paymentPatchForOutcome(result);
  assert.equal(patch.paymentStatus, 'failed');
  assert.notEqual(patch.paymentStatus, 'paid');
});

test('cancelled mock payment does not mark the order paid', async () => {
  const provider = new MockPaymentProvider();
  const order = makeOrder();
  const checkout = createCheckout(provider, order);

  const callback = simulate(provider, order, checkout, 'cancelled');
  const result = await provider.verifyPayment({ order, callback });

  assert.equal(result.outcome, 'cancelled');
  assert.notEqual(result.outcome, 'paid');
  assert.equal(order.paymentStatus, 'pending');
  assert.equal(paymentPatchForOutcome(result), null);
});

test('duplicate mock payment callback is idempotent', async () => {
  const provider = new MockPaymentProvider();
  const order = makeOrder();
  const checkout = createCheckout(provider, order);

  const first = simulate(provider, order, checkout, 'success');
  const second = simulate(provider, order, checkout, 'success');

  assert.equal(first.providerPaymentId, second.providerPaymentId);
  assert.equal(first.signature, second.signature);

  const verifiedFirst = await provider.verifyPayment({ order, callback: first });
  const verifiedSecond = await provider.verifyPayment({ order, callback: second });

  assert.equal(verifiedFirst.outcome, 'paid');
  assert.equal(verifiedSecond.outcome, 'paid');
  assert.equal(verifiedFirst.providerPaymentId, verifiedSecond.providerPaymentId);
});

test('invalid transaction: tampered token is rejected', () => {
  const provider = new MockPaymentProvider();
  const order = makeOrder();
  const checkout = createCheckout(provider, order);

  const last = checkout.token.at(-1);
  const tamperedToken = `${checkout.token.slice(0, -1)}${last === 'a' ? 'b' : 'a'}`;

  assert.throws(
    () =>
      provider.simulate({
        order,
        providerOrderId: checkout.providerOrderId,
        scenario: 'success',
        token: tamperedToken,
      }),
    PaymentVerificationError
  );
});

test('invalid transaction: unknown payment id is rejected', async () => {
  const provider = new MockPaymentProvider();
  const order = makeOrder();
  const checkout = createCheckout(provider, order);
  const callback = simulate(provider, order, checkout, 'success');

  await assert.rejects(
    Promise.resolve().then(() =>
      provider.verifyPayment({
        order,
        callback: { ...callback, providerPaymentId: 'mockpay_unknown' },
      })
    ),
    PaymentVerificationError
  );
});

test('invalid transaction: tampered callback signature is rejected', () => {
  const provider = new MockPaymentProvider();
  const order = makeOrder();
  const checkout = createCheckout(provider, order);
  const callback = simulate(provider, order, checkout, 'success');

  const first = callback.signature[0];
  const tampered = {
    ...callback,
    signature: `${first === 'a' ? 'b' : 'a'}${callback.signature.slice(1)}`,
  };

  assert.throws(
    () => provider.verifyPayment({ order, callback: tampered }),
    PaymentVerificationError
  );
});

test('invalid transaction: amount mismatch is rejected', async () => {
  const provider = new MockPaymentProvider();
  const order = makeOrder();
  const checkout = createCheckout(provider, order);
  const callback = simulate(provider, order, checkout, 'success');

  await assert.rejects(
    Promise.resolve().then(() =>
      provider.verifyPayment({ order: makeOrder({ paymentAmount: 60000 }), callback })
    ),
    PaymentVerificationError
  );
});

test('invalid transaction: callback for another order is rejected', async () => {
  const provider = new MockPaymentProvider();
  const order = makeOrder();
  const checkout = createCheckout(provider, order);
  const callback = simulate(provider, order, checkout, 'success');

  await assert.rejects(
    Promise.resolve().then(() =>
      provider.verifyPayment({ order: makeOrder({ _id: ORDER_ID_2 }), callback })
    ),
    PaymentVerificationError
  );
});

test('invalid transaction: unknown scenario is rejected', () => {
  const provider = new MockPaymentProvider();
  const order = makeOrder();
  const checkout = createCheckout(provider, order);

  assert.throws(
    () => simulate(provider, order, checkout, 'refund'),
    PaymentVerificationError
  );
});

test('a fabricated frontend success callback cannot mark a payment as paid', () => {
  const provider = new MockPaymentProvider();
  const order = makeOrder();
  createCheckout(provider, order);

  const fabricated = {
    providerOrderId: 'mockord_fabricated',
    providerPaymentId: 'mockpay_fabricated',
    signature: '0'.repeat(64),
  };

  assert.throws(
    () => provider.verifyPayment({ order, callback: fabricated }),
    PaymentVerificationError
  );
});

test('a failed mock payment can be retried successfully', async () => {
  const provider = new MockPaymentProvider();
  const order = makeOrder();
  const checkout = createCheckout(provider, order);

  const failedCallback = simulate(provider, order, checkout, 'failed');
  const failed = await provider.verifyPayment({ order, callback: failedCallback });
  assert.equal(failed.outcome, 'failed');

  const successCallback = simulate(provider, order, checkout, 'success');
  assert.notEqual(successCallback.providerPaymentId, failedCallback.providerPaymentId);

  const paid = await provider.verifyPayment({ order, callback: successCallback });
  assert.equal(paid.outcome, 'paid');
});

test('mock refund is processed and reflected in payment state', async () => {
  const provider = new MockPaymentProvider();
  const order = makeOrder();
  const checkout = createCheckout(provider, order);

  const callback = simulate(provider, order, checkout, 'success');
  await provider.verifyPayment({ order, callback });

  const captured = provider.fetchPayment(callback.providerPaymentId);
  assert.equal(captured.status, 'captured');
  assert.equal(captured.amount, order.paymentAmount);

  const refund = provider.refundPayment(callback.providerPaymentId, {
    amount: order.paymentAmount,
  });
  assert.equal(refund.status, 'processed');
  assert.equal(refund.payment_id, callback.providerPaymentId);

  const fetched = provider.fetchRefund(callback.providerPaymentId, refund.id);
  assert.equal(fetched.id, refund.id);

  const refunded = provider.fetchPayment(callback.providerPaymentId);
  assert.equal(refunded.status, 'refunded');
  assert.equal(refunded.amount_refunded, order.paymentAmount);
});

test('mock mode cannot be activated in production', () => {
  process.env.NODE_ENV = 'production';

  assert.throws(() => getPaymentProvider('mock'), PaymentConfigError);

  const provider = new MockPaymentProvider();
  assert.equal(provider.isConfigured(), false);

  assert.throws(
    () => provider.createPayment({ order: makeOrder(), amount: 50000, currency: 'INR' }),
    PaymentConfigError
  );
});

test('payment provider factory returns Razorpay by default and rejects unknown providers', () => {
  delete process.env.PAYMENT_PROVIDER;

  assert.equal(getPaymentProvider().name, 'razorpay');
  assert.throws(() => getPaymentProvider('stripe'), PaymentConfigError);
});
