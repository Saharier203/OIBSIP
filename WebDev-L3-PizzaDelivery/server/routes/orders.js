import express from 'express';
import mongoose from 'mongoose';
import Order, {
  ORDER_ITEM_TYPES,
  MAX_ORDER_ITEMS,
  MAX_ITEM_QUANTITY,
  MAX_MONEY,
} from '../Models/Order.js';
import Pizza from '../Models/Pizza.js';
import InventoryItem from '../Models/InventoryItem.js';
import { requireAuth, requireCustomer } from '../middleware/auth.js';
import { restoreIngredientStock } from '../Services/orderStock.js';
import { getPaymentProvider } from '../Services/payments/index.js';
import {
  PaymentConfigError,
  PaymentGatewayError,
  PaymentVerificationError,
} from '../Services/payments/provider.js';
import {
  getProviderOrderId,
  getProviderPaymentId,
  getStoredProviderOrderFilter,
  setProviderIdFields,
} from '../Services/payments/orderFields.js';
import { paymentPatchForOutcome } from '../Services/payments/outcome.js';

const router = express.Router();

router.use(requireAuth, requireCustomer);

const PAYMENT_CURRENCY = 'INR';
const MIN_PAYMENT_AMOUNT = 100;
const CUSTOMER_CANCELLABLE_PAYMENT_STATUSES = ['pending', 'failed'];

class OrderError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'OrderError';
    this.status = status;
  }
}

function roundMoney(value) {
  return Math.round(value * 100) / 100;
}

function parseQuantity(value) {
  if (value === undefined || value === null || value === '') {
    return { error: 'quantity is required' };
  }
  if (typeof value === 'boolean' || (typeof value !== 'number' && typeof value !== 'string')) {
    return { error: `quantity must be a safe integer between 1 and ${MAX_ITEM_QUANTITY}` };
  }
  if (typeof value === 'string' && value.trim() === '') {
    return { error: `quantity must be a safe integer between 1 and ${MAX_ITEM_QUANTITY}` };
  }

  const quantity = Number(value);
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_ITEM_QUANTITY) {
    return { error: `quantity must be a safe integer between 1 and ${MAX_ITEM_QUANTITY}` };
  }
  return { value: quantity };
}

function parseItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { error: 'items must be a non-empty array' };
  }
  if (rawItems.length > MAX_ORDER_ITEMS) {
    return { error: `An order can contain at most ${MAX_ORDER_ITEMS} items` };
  }

  const items = [];
  const seen = new Set();

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { error: 'Each item must be an object with itemType, itemId and quantity' };
    }

    const { itemType, itemId } = raw;
    if (!ORDER_ITEM_TYPES.includes(itemType)) {
      return { error: `itemType must be one of: ${ORDER_ITEM_TYPES.join(', ')}` };
    }
    if (typeof itemId !== 'string' || !mongoose.isValidObjectId(itemId)) {
      return { error: 'itemId must be a valid id' };
    }

    const quantity = parseQuantity(raw.quantity);
    if (quantity.error) {
      return { error: quantity.error };
    }

    const key = `${itemType}:${itemId}`;
    if (seen.has(key)) {
      return { error: 'Duplicate items are not allowed; combine the quantities instead' };
    }
    seen.add(key);

    items.push({ itemType, itemId, quantity: quantity.value });
  }

  return { items };
}

function assertValidMoney(value) {
  if (!Number.isFinite(value) || value < 0 || value > MAX_MONEY) {
    throw new OrderError(400, 'One or more order amounts are invalid');
  }
}

function assertValidPrice(value) {
  if (!Number.isFinite(value) || value < 0 || value > MAX_MONEY) {
    throw new OrderError(400, 'One or more items have an invalid price');
  }
}

function paymentAmountForOrder(order) {
  const amount = Math.round(order.total * 100);
  if (!Number.isSafeInteger(amount) || amount < MIN_PAYMENT_AMOUNT) {
    return null;
  }
  return amount;
}

function payablePaymentStatusFilter() {
  return {
    $or: [
      { paymentStatus: { $in: ['pending', 'failed'] } },
      { paymentStatus: { $exists: false } },
    ],
  };
}

function uninitializedPaymentFilter() {
  return {
    $and: [
      { $or: [{ providerOrderId: null }, { providerOrderId: { $exists: false } }] },
      { $or: [{ razorpayOrderId: null }, { razorpayOrderId: { $exists: false } }] },
    ],
  };
}

function paymentIsInitialized(order) {
  return Boolean(
    getProviderOrderId(order) && order.paymentAmount && order.paymentCurrency
  );
}

function customerCancellationError(order) {
  if (order.status === 'cancelled') {
    return 'Order is already cancelled';
  }
  if (order.status !== 'placed') {
    return 'Orders that have started preparation cannot be cancelled';
  }
  if (order.paymentStatus === 'paid') {
    return 'Paid orders cannot be cancelled here. Please contact support for a refund.';
  }
  if (order.paymentStatus === 'refunded') {
    return 'This order payment has already been refunded';
  }
  if (!CUSTOMER_CANCELLABLE_PAYMENT_STATUSES.includes(order.paymentStatus || 'pending')) {
    return 'This order cannot be cancelled at its current payment stage';
  }
  if (order.refundStatus && order.refundStatus !== 'none') {
    return 'A refund is already in progress for this order';
  }
  if (order.paidAt || getProviderPaymentId(order)) {
    return 'This order has a recorded payment. Please contact support to cancel it safely.';
  }
  return null;
}

function checkoutInfo(provider, order, user) {
  return {
    appOrderId: order._id,
    provider: provider.name,
    amount: order.paymentAmount,
    currency: order.paymentCurrency,
    paymentStatus: order.paymentStatus || 'pending',
    ...provider.buildCheckoutInfo({ order, user }),
  };
}

function paymentRequestDetails(req) {
  const body = req.body || {};
  return {
    providerOrderId:
      body.providerOrderId ??
      body.razorpayOrderId ??
      body.razorpay_order_id ??
      body.mockOrderId,
    providerPaymentId:
      body.providerPaymentId ??
      body.razorpayPaymentId ??
      body.razorpay_payment_id ??
      body.mockPaymentId,
    signature:
      body.signature ??
      body.razorpaySignature ??
      body.razorpay_signature ??
      body.mockSignature,
  };
}

router.post('/', async (req, res) => {
  const parsed = parseItems(req.body?.items);
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }

  let session;
  try {
    session = await mongoose.startSession();

    const order = await session.withTransaction(async () => {
      const requested = parsed.items;
      const pizzaIds = requested
        .filter((item) => item.itemType === 'pizza')
        .map((item) => item.itemId);
      const ingredientIds = requested
        .filter((item) => item.itemType === 'ingredient')
        .map((item) => item.itemId);

      const pizzas = pizzaIds.length
        ? await Pizza.find({ _id: { $in: pizzaIds } }).session(session)
        : [];
      const ingredients = ingredientIds.length
        ? await InventoryItem.find({ _id: { $in: ingredientIds } }).session(session)
        : [];

      const pizzaById = new Map(pizzas.map((pizza) => [pizza.id, pizza]));
      const ingredientById = new Map(ingredients.map((item) => [item.id, item]));

      const lines = [];
      const ingredientLines = [];

      for (const item of requested) {
        if (item.itemType === 'pizza') {
          const pizza = pizzaById.get(item.itemId);
          if (!pizza) {
            throw new OrderError(404, 'One or more items were not found');
          }

          assertValidPrice(pizza.price);
          const lineTotal = roundMoney(pizza.price * item.quantity);
          assertValidMoney(lineTotal);

          lines.push({
            itemType: 'pizza',
            itemId: pizza._id,
            name: pizza.name,
            slug: pizza.slug,
            category: pizza.category,
            stockUnit: '',
            unitPrice: pizza.price,
            quantity: item.quantity,
            lineTotal,
          });
          continue;
        }

        const ingredient = ingredientById.get(item.itemId);
        if (!ingredient) {
          throw new OrderError(404, 'One or more items were not found');
        }
        if (ingredient.stock < item.quantity) {
          throw new OrderError(400, `Insufficient stock for ${ingredient.name}`);
        }

        assertValidPrice(ingredient.price);
        const lineTotal = roundMoney(ingredient.price * item.quantity);
        assertValidMoney(lineTotal);

        lines.push({
          itemType: 'ingredient',
          itemId: ingredient._id,
          name: ingredient.name,
          slug: ingredient.slug,
          category: ingredient.category,
          stockUnit: ingredient.stockUnit,
          unitPrice: ingredient.price,
          quantity: item.quantity,
          lineTotal,
        });
        ingredientLines.push({
          id: ingredient._id,
          name: ingredient.name,
          quantity: item.quantity,
        });
      }

      const subtotal = roundMoney(lines.reduce((sum, line) => sum + line.lineTotal, 0));
      assertValidMoney(subtotal);
      const total = subtotal;

      for (const line of ingredientLines) {
        const updated = await InventoryItem.findOneAndUpdate(
          { _id: line.id, stock: { $gte: line.quantity } },
          { $inc: { stock: -line.quantity } },
          { returnDocument: 'after', session }
        );

        if (!updated) {
          throw new OrderError(409, `Insufficient stock for ${line.name}`);
        }
      }

      const created = await Order.create(
        [
          {
            customer: req.user._id,
            items: lines,
            subtotal,
            total,
            status: 'placed',
          },
        ],
        { session }
      );

      return created[0];
    });

    res.status(201).json(order);
  } catch (err) {
    if (err instanceof OrderError) {
      return res.status(err.status).json({ error: err.message });
    }
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: 'Invalid order data' });
    }
    console.error('Order placement error:', err);
    res.status(500).json({ error: 'Could not place order. Please try again.' });
  } finally {
    if (session) {
      try {
        await session.endSession();
      } catch (err) {
        console.error('Order session cleanup error:', err);
      }
    }
  }
});

router.post('/:id/cancel', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid order id' });
  }

  let session;
  try {
    session = await mongoose.startSession();

    const cancelled = await session.withTransaction(async () => {
      const order = await Order.findOne({ _id: id, customer: req.user._id }).session(session);
      if (!order) {
        throw new OrderError(404, 'Order not found');
      }

      const cancellationError = customerCancellationError(order);
      if (cancellationError) {
        throw new OrderError(409, cancellationError);
      }

      const updated = await Order.findOneAndUpdate(
        {
          _id: order._id,
          customer: req.user._id,
          status: 'placed',
          $and: [
            {
              $or: [
                { paymentStatus: { $in: CUSTOMER_CANCELLABLE_PAYMENT_STATUSES } },
                { paymentStatus: null },
              ],
            },
            { providerPaymentId: null },
            { razorpayPaymentId: null },
            { paidAt: null },
            { $or: [{ refundStatus: 'none' }, { refundStatus: null }] },
          ],
        },
        { $set: { status: 'cancelled' } },
        { returnDocument: 'after', session, runValidators: true }
      );

      if (!updated) {
        throw new OrderError(409, 'Order state changed; please retry');
      }

      await restoreIngredientStock(
        order,
        session,
        (status, message) => new OrderError(status, message)
      );

      return updated;
    });

    res.json(cancelled);
  } catch (err) {
    if (err instanceof OrderError) {
      return res.status(err.status).json({ error: err.message });
    }
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: 'Invalid order data' });
    }
    console.error('Order cancellation error:', err);
    res.status(500).json({ error: 'Order could not be cancelled. Please try again.' });
  } finally {
    if (session) {
      try {
        await session.endSession();
      } catch (err) {
        console.error('Order cancellation session cleanup error:', err);
      }
    }
  }
});

router.post('/:id/payment', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid order id' });
  }

  let order;
  try {
    order = await Order.findOne({ _id: id, customer: req.user._id });
  } catch (err) {
    console.error('Payment initialization lookup error:', err);
    return res.status(500).json({ error: 'Payment initialization failed' });
  }

  if (!order) {
    return res.status(404).json({ error: 'Order not found' });
  }
  if (order.status === 'cancelled') {
    return res.status(409).json({ error: 'Cancelled orders cannot be paid' });
  }
  if (order.paymentStatus === 'paid') {
    return res.status(409).json({ error: 'Order is already paid' });
  }
  if (order.paymentStatus === 'refunded') {
    return res.status(409).json({ error: 'Order payment was refunded' });
  }

  let provider;
  try {
    provider = getPaymentProvider(order.paymentProvider || undefined);
  } catch (err) {
    if (err instanceof PaymentConfigError) {
      return res.status(503).json({ error: 'Payment service is not configured' });
    }
    console.error('Payment provider selection error:', err);
    return res.status(500).json({ error: 'Payment initialization failed' });
  }

  if (!provider.isConfigured()) {
    return res.status(503).json({ error: 'Payment service is not configured' });
  }

  try {
    if (paymentIsInitialized(order)) {
      return res.json(checkoutInfo(provider, order, req.user));
    }
    if (getProviderOrderId(order) || order.paymentAmount || order.paymentCurrency) {
      return res.status(409).json({ error: 'Payment initialization is incomplete; please contact support' });
    }

    const amount = paymentAmountForOrder(order);
    if (!amount) {
      return res.status(400).json({ error: 'Order total is too low for online payment' });
    }

    let created;
    try {
      created = await provider.createPayment({
        order,
        amount,
        currency: PAYMENT_CURRENCY,
        receipt: `${order._id}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        notes: {
          appOrderId: order._id.toString(),
          customerId: req.user._id.toString(),
        },
      });
    } catch (err) {
      if (err instanceof PaymentConfigError) {
        return res.status(503).json({ error: 'Payment service is not configured' });
      }
      if (err instanceof PaymentGatewayError) {
        console.error('Payment provider order creation error:', err);
        return res.status(err.status || 502).json({ error: 'Payment service unavailable' });
      }
      console.error('Payment provider order creation error:', err);
      return res.status(502).json({ error: 'Payment service unavailable' });
    }

    if (
      !created ||
      typeof created.providerOrderId !== 'string' ||
      Number(created.amount) !== amount ||
      created.currency !== PAYMENT_CURRENCY
    ) {
      console.error('Payment provider order response validation failed');
      return res.status(502).json({ error: 'Payment service returned an invalid order' });
    }

    let updated;
    try {
      updated = await Order.findOneAndUpdate(
        {
          _id: order._id,
          customer: req.user._id,
          status: { $ne: 'cancelled' },
          ...uninitializedPaymentFilter(),
          ...payablePaymentStatusFilter(),
        },
        {
          $set: {
            paymentStatus: 'pending',
            paymentProvider: provider.name,
            paymentAmount: amount,
            paymentCurrency: PAYMENT_CURRENCY,
            ...setProviderIdFields(provider.name, 'Order', created.providerOrderId),
          },
        },
        { returnDocument: 'after', runValidators: true }
      );
    } catch (err) {
      console.error('Payment initialization database error:', err);
      return res.status(500).json({ error: 'Payment initialization could not be saved. Please retry.' });
    }

    if (!updated) {
      const latest = await Order.findOne({ _id: order._id, customer: req.user._id });
      if (!latest) {
        return res.status(404).json({ error: 'Order not found' });
      }
      if (latest.status === 'cancelled') {
        return res.status(409).json({ error: 'Cancelled orders cannot be paid' });
      }
      if (latest.paymentStatus === 'paid') {
        return res.status(409).json({ error: 'Order is already paid' });
      }
      if (latest.paymentStatus === 'refunded') {
        return res.status(409).json({ error: 'Order payment was refunded' });
      }
      if (paymentIsInitialized(latest)) {
        let latestProvider;
        try {
          latestProvider = getPaymentProvider(latest.paymentProvider || provider.name);
        } catch (err) {
          if (err instanceof PaymentConfigError) {
            return res.status(503).json({ error: 'Payment service is not configured' });
          }
          throw err;
        }
        return res.json(checkoutInfo(latestProvider, latest, req.user));
      }
      return res.status(409).json({ error: 'Payment initialization changed; please retry' });
    }

    return res.status(201).json(checkoutInfo(provider, updated, req.user));
  } catch (err) {
    if (err instanceof PaymentConfigError) {
      return res.status(503).json({ error: 'Payment service is not configured' });
    }
    if (err instanceof PaymentVerificationError) {
      return res.status(err.status || 400).json({ error: err.message });
    }
    console.error('Payment initialization error:', err);
    return res.status(500).json({ error: 'Payment initialization failed' });
  }
});

router.post('/:id/payment/mock/simulate', async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).json({ error: 'Not found' });
  }

  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid order id' });
  }

  let order;
  try {
    order = await Order.findOne({ _id: id, customer: req.user._id });
  } catch (err) {
    console.error('Mock payment lookup error:', err);
    return res.status(500).json({ error: 'Mock payment failed' });
  }

  if (!order || order.paymentProvider !== 'mock') {
    return res.status(404).json({ error: 'Not found' });
  }
  if (order.status === 'cancelled') {
    return res.status(409).json({ error: 'Cancelled orders cannot be paid' });
  }
  if (order.paymentStatus === 'paid') {
    return res.status(409).json({ error: 'Order is already paid' });
  }
  if (order.paymentStatus === 'refunded') {
    return res.status(409).json({ error: 'Order payment was refunded' });
  }

  let provider;
  try {
    provider = getPaymentProvider('mock');
  } catch (err) {
    if (err instanceof PaymentConfigError) {
      return res.status(404).json({ error: 'Not found' });
    }
    throw err;
  }

  const providerOrderId =
    req.body?.mockOrderId ?? req.body?.providerOrderId ?? getProviderOrderId(order);
  if (!providerOrderId) {
    return res.status(409).json({ error: 'Payment has not been initialized for this order' });
  }

  try {
    const callback = provider.simulate({
      order,
      providerOrderId,
      scenario: req.body?.scenario,
      token: req.body?.token,
    });
    return res.json({ provider: 'mock', outcome: callback.outcome, callback });
  } catch (err) {
    if (err instanceof PaymentConfigError) {
      return res.status(404).json({ error: 'Not found' });
    }
    if (err instanceof PaymentVerificationError) {
      return res.status(err.status || 400).json({ error: err.message });
    }
    console.error('Mock payment simulation error:', err);
    return res.status(500).json({ error: 'Mock payment failed' });
  }
});

router.post('/:id/payment/verify', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return res.status(400).json({ error: 'Invalid order id' });
  }

  let order;
  try {
    order = await Order.findOne({ _id: id, customer: req.user._id });
  } catch (err) {
    console.error('Payment verification lookup error:', err);
    return res.status(500).json({ error: 'Payment verification failed' });
  }

  if (!order) {
    return res.status(404).json({ error: 'Order not found' });
  }

  let provider;
  try {
    provider = getPaymentProvider(order.paymentProvider || 'razorpay');
  } catch (err) {
    if (err instanceof PaymentConfigError) {
      return res.status(503).json({ error: 'Payment service is not configured' });
    }
    console.error('Payment provider selection error:', err);
    return res.status(500).json({ error: 'Payment verification failed' });
  }

  if (!provider.isConfigured()) {
    return res.status(503).json({ error: 'Payment service is not configured' });
  }

  const callback = paymentRequestDetails(req);
  if (
    typeof callback.providerOrderId !== 'string' ||
    typeof callback.providerPaymentId !== 'string' ||
    typeof callback.signature !== 'string' ||
    !callback.providerOrderId.trim() ||
    !callback.providerPaymentId.trim() ||
    !callback.signature.trim()
  ) {
    return res.status(400).json({
      error: `${provider.name} payment details are required`,
    });
  }

  try {
    const storedProviderOrderId = getProviderOrderId(order);
    const storedProviderPaymentId = getProviderPaymentId(order);

    if (order.paymentStatus === 'paid') {
      if (
        storedProviderOrderId === callback.providerOrderId &&
        storedProviderPaymentId === callback.providerPaymentId
      ) {
        return res.json({ order, alreadyPaid: true });
      }
      return res.status(409).json({ error: 'Order is already paid' });
    }
    if (order.paymentStatus === 'refunded') {
      return res.status(409).json({ error: 'Order payment was refunded' });
    }
    if (order.status === 'cancelled') {
      return res.status(409).json({ error: 'Cancelled orders cannot be paid' });
    }
    if (!paymentIsInitialized(order)) {
      return res.status(409).json({ error: 'Payment has not been initialized for this order' });
    }
    if (storedProviderOrderId !== callback.providerOrderId) {
      return res.status(400).json({ error: 'Payment order does not match this order' });
    }

    let verification;
    try {
      verification = await provider.verifyPayment({ order, callback });
    } catch (err) {
      if (err instanceof PaymentConfigError) {
        return res.status(503).json({ error: 'Payment service is not configured' });
      }
      if (err instanceof PaymentVerificationError) {
        return res.status(err.status || 400).json({ error: err.message });
      }
      if (err instanceof PaymentGatewayError) {
        console.error('Payment verification service error:', err);
        return res.status(err.status || 502).json({ error: 'Payment verification service unavailable' });
      }
      console.error('Payment verification service error:', err);
      return res.status(502).json({ error: 'Payment verification service unavailable' });
    }

    const patch = paymentPatchForOutcome(verification);

    if (!patch) {
      return res.status(409).json({
        error: 'Payment was cancelled',
        outcome: 'cancelled',
        order,
      });
    }

    if (patch.paymentStatus === 'failed') {
      let failedOrder;
      try {
        failedOrder = await Order.findOneAndUpdate(
          {
            _id: order._id,
            customer: req.user._id,
            status: { $ne: 'cancelled' },
            ...payablePaymentStatusFilter(),
          },
          { $set: patch },
          { returnDocument: 'after', runValidators: true }
        );
      } catch (err) {
        console.error('Payment failure recording error:', err);
        return res.status(500).json({ error: 'Payment failure could not be recorded. Please retry.' });
      }

      if (!failedOrder) {
        const latest = await Order.findOne({ _id: id, customer: req.user._id });
        if (!latest) {
          return res.status(404).json({ error: 'Order not found' });
        }
        if (latest.paymentStatus === 'paid') {
          return res.status(409).json({ error: 'Order is already paid' });
        }
        if (latest.status === 'cancelled') {
          return res.status(409).json({ error: 'Cancelled orders cannot be paid' });
        }
        return res.status(409).json({ error: 'Order payment state changed; please retry' });
      }

      return res.status(402).json({
        error: 'Payment failed',
        outcome: 'failed',
        order: failedOrder,
      });
    }

    Object.assign(
      patch,
      setProviderIdFields(provider.name, 'Payment', verification.providerPaymentId)
    );

    let updated;
    try {
      updated = await Order.findOneAndUpdate(
        {
          _id: order._id,
          customer: req.user._id,
          status: { $ne: 'cancelled' },
          ...getStoredProviderOrderFilter(order),
          ...payablePaymentStatusFilter(),
        },
        { $set: patch },
        { returnDocument: 'after', runValidators: true }
      );
    } catch (err) {
      console.error('Payment verification database error:', err);
      return res.status(500).json({
        error: 'Payment was verified but could not be recorded. Please retry verification.',
      });
    }

    if (!updated) {
      const latest = await Order.findOne({ _id: id, customer: req.user._id });
      if (!latest) {
        return res.status(404).json({ error: 'Order not found' });
      }
      if (
        latest.paymentStatus === 'paid' &&
        getProviderOrderId(latest) === callback.providerOrderId &&
        getProviderPaymentId(latest) === callback.providerPaymentId
      ) {
        return res.json({ order: latest, alreadyPaid: true });
      }
      if (latest.paymentStatus === 'paid') {
        return res.status(409).json({ error: 'Order is already paid' });
      }
      if (latest.status === 'cancelled') {
        return res.status(409).json({ error: 'Cancelled orders cannot be paid' });
      }
      return res.status(409).json({ error: 'Order payment state changed; please retry' });
    }

    return res.json({ order: updated, alreadyPaid: false });
  } catch (err) {
    if (err instanceof PaymentConfigError) {
      return res.status(503).json({ error: 'Payment service is not configured' });
    }
    if (err instanceof PaymentVerificationError) {
      return res.status(err.status || 400).json({ error: err.message });
    }
    console.error('Payment verification error:', err);
    return res.status(500).json({ error: 'Payment verification failed' });
  }
});

router.get('/my', async (req, res) => {
  try {
    const orders = await Order.find({ customer: req.user._id }).sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) {
    console.error('Order history error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
