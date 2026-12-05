import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Pizza,
  RefreshCw,
  Salad,
} from 'lucide-react';
import api from '../api/api';

const STATUS_STEPS = ['placed', 'preparing', 'out-for-delivery', 'delivered'];

const STATUS_META = {
  placed: { label: 'Placed', color: 'bg-blue-100 text-blue-700' },
  preparing: { label: 'Preparing', color: 'bg-amber-100 text-amber-700' },
  'out-for-delivery': { label: 'Out for delivery', color: 'bg-purple-100 text-purple-700' },
  delivered: { label: 'Delivered', color: 'bg-green-100 text-green-700' },
  cancelled: { label: 'Cancelled', color: 'bg-red-100 text-red-700' },
};

const PAYMENT_META = {
  pending: { label: 'Payment pending', color: 'bg-amber-100 text-amber-700' },
  paid: { label: 'Paid', color: 'bg-green-100 text-green-700' },
  failed: { label: 'Payment failed', color: 'bg-red-100 text-red-700' },
  refunded: { label: 'Refunded', color: 'bg-gray-200 text-gray-700' },
};

const formatPrice = (value) => `₹${Number(value).toLocaleString('en-IN')}`;

const formatDate = (value) =>
  new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

const formatOrderTitle = (order) => {
  const items = Array.isArray(order?.items) ? order.items : [];
  if (items.length === 0) return 'Order';

  const label = (line) =>
    `${line.name}${line.quantity > 1 ? ` × ${line.quantity}` : ''}`;

  if (items.length <= 2) {
    return items.map(label).join(', ');
  }

  return `${label(items[0])} +${items.length - 1} more`;
};

const OrderSuccessPage = () => {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchOrder = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setLoading(true);
      else setRefreshing(true);

      try {
        const res = await api.get('/orders/my');
        const found = (Array.isArray(res.data) ? res.data : []).find(
          (item) => item._id === id
        );

        if (!found) {
          setOrder(null);
          setError('We could not find this order in your account.');
        } else {
          setOrder(found);
          setError('');
        }
      } catch (err) {
        setError(err?.response?.data?.error || 'Could not load your order.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id]
  );

  useEffect(() => {
    fetchOrder(true);
  }, [fetchOrder]);

  if (loading) {
    return (
      <div className="bg-cream min-h-[70vh] flex flex-col items-center justify-center px-4">
        <div className="h-16 w-16 rounded-full border-4 border-border border-t-primary animate-spin" />
        <p className="text-muted mt-4">Loading your order...</p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="bg-cream min-h-[70vh] flex items-center justify-center px-4">
        <div className="bg-white border border-border rounded-2xl p-8 max-w-md w-full text-center shadow-sm">
          <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-50 text-red-600">
            <Clock className="h-8 w-8" strokeWidth={1.6} aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-bold text-charcoal mb-2">Order not available</h1>
          <p className="text-muted mb-6">{error || 'We could not find this order.'}</p>
          <Link
            to="/orders/my"
            className="inline-block bg-primary text-white font-semibold px-6 py-2.5 rounded-full hover:bg-primary/90 transition-colors"
          >
            Back to my orders
          </Link>
        </div>
      </div>
    );
  }

  const isRefunded = order.paymentStatus === 'refunded';
  const isCancelled = order.status === 'cancelled';
  const success = order.paymentStatus === 'paid' && !isCancelled;
  const status = STATUS_META[order.status] || STATUS_META.placed;
  const payment = PAYMENT_META[order.paymentStatus] || PAYMENT_META.pending;
  const currentStep = STATUS_STEPS.indexOf(order.status);

  const heading = success
    ? 'Payment successful'
    : isRefunded
      ? 'Payment refunded'
      : isCancelled
        ? 'Order cancelled'
        : 'Payment not confirmed yet';

  const subtitle = success
    ? 'Your order is confirmed. We are preparing it now.'
    : isRefunded
      ? 'The payment for this order was refunded.'
      : isCancelled
        ? 'This order was cancelled.'
        : 'We have not received a verified payment for this order. If you completed a payment, refresh the status below.';

  return (
    <div className="bg-cream min-h-screen">
      <div className="max-w-3xl mx-auto px-4 py-12">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 mb-4">
            {error}
          </div>
        )}

        <section className="bg-white border border-border rounded-2xl shadow-sm p-8 text-center">
          <span
            className={`mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full ${
              success ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
            }`}
          >
            {success ? (
              <CheckCircle2 className="h-8 w-8" strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <Clock className="h-8 w-8" strokeWidth={1.8} aria-hidden="true" />
            )}
          </span>

          <h1 className="text-3xl font-extrabold text-charcoal">{heading}</h1>
          <p className="text-muted mt-2">{subtitle}</p>

          <div className="mt-6 grid sm:grid-cols-2 gap-4 text-left">
            <div className="rounded-xl bg-cream/70 border border-border p-4">
              <p className="text-xs uppercase tracking-wide text-muted">Items</p>
              <p className="text-sm font-medium text-charcoal mt-1">{formatOrderTitle(order)}</p>
            </div>
            <div className="rounded-xl bg-cream/70 border border-border p-4">
              <p className="text-xs uppercase tracking-wide text-muted">Placed</p>
              <p className="text-sm font-medium text-charcoal mt-1">
                {formatDate(order.createdAt)}
              </p>
            </div>
            <div className="rounded-xl bg-cream/70 border border-border p-4">
              <p className="text-xs uppercase tracking-wide text-muted">Payment</p>
              <span
                className={`inline-block text-xs font-semibold px-3 py-1 rounded-full mt-2 ${payment.color}`}
              >
                {payment.label}
              </span>
            </div>
            <div className="rounded-xl bg-cream/70 border border-border p-4">
              <p className="text-xs uppercase tracking-wide text-muted">Amount</p>
              <p className="text-lg font-extrabold text-charcoal mt-1">
                {formatPrice(order.total)}
              </p>
            </div>
          </div>

          {(order.providerPaymentId || order.razorpayPaymentId) && (
            <p className="text-xs text-muted mt-4 break-all">
              Payment reference:{' '}
              <span className="font-mono">
                {order.providerPaymentId || order.razorpayPaymentId}
              </span>
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/orders/my"
              className="inline-flex items-center gap-2 bg-primary text-white font-semibold px-5 py-2.5 rounded-full hover:bg-primary/90 transition-colors"
            >
              <CreditCard className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Track order
            </Link>
            <Link
              to="/menu"
              className="inline-flex items-center gap-2 border border-border bg-white text-charcoal font-semibold px-5 py-2.5 rounded-full hover:bg-cream transition-colors"
            >
              Order again
            </Link>
            <button
              type="button"
              onClick={() => fetchOrder(false)}
              disabled={refreshing}
              className="inline-flex items-center gap-2 border border-border bg-white text-charcoal font-semibold px-5 py-2.5 rounded-full hover:bg-cream transition-colors disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                strokeWidth={1.8}
                aria-hidden="true"
              />
              {refreshing ? 'Refreshing...' : 'Refresh status'}
            </button>
          </div>

          {success && (
            <p className="text-xs text-muted mt-4">
              {order.paymentProvider === 'mock'
                ? 'Mock payment (development only). No real money was charged.'
                : 'Test mode payment. No real money was charged.'}
            </p>
          )}
        </section>

        <section className="bg-white border border-border rounded-2xl shadow-sm p-6 mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-lg font-bold text-charcoal">Order summary</h2>
            <span className={`text-xs font-semibold px-3 py-1 rounded-full ${status.color}`}>
              {status.label}
            </span>
          </div>

          <ul className="divide-y divide-border">
            {order.items.map((line, index) => (
              <li
                key={`${line.itemId}-${index}`}
                className="py-3 flex items-center justify-between gap-3 text-sm"
              >
                <span className="flex items-center gap-2 text-charcoal">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    {line.itemType === 'pizza' ? (
                      <Pizza className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                    ) : (
                      <Salad className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                    )}
                  </span>
                  <span>
                    {line.name}
                    <span className="text-muted"> × {line.quantity}</span>
                  </span>
                </span>
                <span className="font-medium text-charcoal">
                  {formatPrice(line.lineTotal)}
                </span>
              </li>
            ))}
          </ul>

          <div className="border-t border-border pt-4 mt-2 flex justify-between text-lg font-extrabold text-charcoal">
            <span>Total</span>
            <span>{formatPrice(order.total)}</span>
          </div>
        </section>

        {!isCancelled && (
          <section className="bg-white border border-border rounded-2xl shadow-sm p-6 mt-6">
            <h2 className="text-lg font-bold text-charcoal mb-4">Delivery status</h2>
            <div className="flex items-center">
              {STATUS_STEPS.map((step, index) => {
                const done = index <= currentStep;
                return (
                  <div key={step} className="flex-1 flex items-center last:flex-none">
                    <div className="flex flex-col items-center">
                      <div
                        className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold ${
                          done ? 'bg-primary text-white' : 'bg-border text-muted'
                        }`}
                      >
                        {index + 1}
                      </div>
                      <span className="text-[10px] text-muted mt-1 whitespace-nowrap">
                        {STATUS_META[step].label}
                      </span>
                    </div>
                    {index < STATUS_STEPS.length - 1 && (
                      <div
                        className={`h-1 flex-1 mx-1 rounded ${
                          index < currentStep ? 'bg-primary' : 'bg-border'
                        }`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <Link
          to="/orders/my"
          className="inline-flex items-center gap-1.5 text-primary font-medium hover:underline mt-6"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          Back to my orders
        </Link>
      </div>
    </div>
  );
};

export default OrderSuccessPage;
