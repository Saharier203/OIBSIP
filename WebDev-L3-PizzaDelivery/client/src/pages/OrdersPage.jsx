import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CreditCard, Package, Pizza, RefreshCw, RotateCcw, Salad, X } from 'lucide-react';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';
import {
  getPendingVerification,
  isVerificationPendingError,
  payOrder,
  paymentErrorMessage,
  retryPendingVerification,
} from '../utils/checkout';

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

const OrdersPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const orderParam = searchParams.get('order');
  const paymentParam = searchParams.get('payment');
  const placedParam = searchParams.get('placed');
  const warningPayment = ['cancelled', 'failed', 'pending', 'unconfigured'].includes(paymentParam);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [payingId, setPayingId] = useState('');
  const [confirmingId, setConfirmingId] = useState('');
  const [cancellingId, setCancellingId] = useState('');
  const mounted = useRef(true);
  const payingRef = useRef(false);
  const confirmingRef = useRef(false);
  const cancellingRef = useRef(false);

  const fetchOrders = useCallback(async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await api.get('/orders/my');
      if (mounted.current) {
        setOrders(Array.isArray(res.data) ? res.data : []);
        setError('');
      }
    } catch (err) {
      if (mounted.current) {
        setError(err?.response?.data?.error || 'Could not load your orders.');
      }
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    fetchOrders(true);
    const timer = window.setInterval(() => fetchOrders(false), 20000);
    return () => {
      mounted.current = false;
      window.clearInterval(timer);
    };
  }, [fetchOrders]);

  useEffect(() => {
    if (placedParam === '1') {
      setNotice('Order placed successfully!');
    } else if (paymentParam === 'cancelled') {
      setNotice('Payment was cancelled. Your order is saved; you can pay again below.');
    } else if (paymentParam === 'failed') {
      setNotice('Payment failed. Your order is saved; you can try again below.');
    } else if (paymentParam === 'pending') {
      setNotice('We could not confirm your payment yet. Check the order status below before retrying.');
    } else if (paymentParam === 'unconfigured') {
      setNotice('Order placed, but online payment is currently unavailable. Please try again later.');
    }
  }, [placedParam, paymentParam]);

  useEffect(() => {
    if (!orderParam || loading) return;
    const element = document.getElementById(`order-${orderParam}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [orderParam, loading, orders]);

  const handlePay = async (order) => {
    if (payingRef.current) return;
    payingRef.current = true;
    setPayingId(order._id);
    setNotice('');
    setError('');
    try {
      const result = await payOrder(order._id, { name: user?.name, email: user?.email });
      if (result.mock) {
        navigate(`/orders/${order._id}/mock-payment`, { replace: true });
        return;
      }
      if (result.paid) {
        navigate(`/orders/${order._id}/success`, { replace: true });
        return;
      }
      if (result.dismissed) {
        setNotice('Payment was cancelled. You can pay again from this page.');
      }
    } catch (err) {
      if (isVerificationPendingError(err)) {
        setNotice(paymentErrorMessage(err));
      } else if (err?.response?.status === 503) {
        setNotice(paymentErrorMessage(err));
      } else {
        setError(paymentErrorMessage(err));
      }
      await fetchOrders(false);
    } finally {
      payingRef.current = false;
      if (mounted.current) setPayingId('');
    }
  };

  const handleConfirmPayment = async (order) => {
    if (confirmingRef.current) return;
    confirmingRef.current = true;
    setConfirmingId(order._id);
    setNotice('');
    setError('');
    try {
      await retryPendingVerification(order._id);
      navigate(`/orders/${order._id}/success`, { replace: true });
      return;
    } catch (err) {
      if (isVerificationPendingError(err)) {
        setNotice(paymentErrorMessage(err));
      } else {
        setError(paymentErrorMessage(err));
      }
      await fetchOrders(false);
    } finally {
      confirmingRef.current = false;
      if (mounted.current) setConfirmingId('');
    }
  };

  const handleCancel = async (order) => {
    if (cancellingRef.current) return;
    if (!window.confirm('Cancel this order? Any reserved ingredients will be restored.')) {
      return;
    }

    cancellingRef.current = true;
    setCancellingId(order._id);
    setNotice('');
    setError('');

    try {
      await api.post(`/orders/${order._id}/cancel`);
      setNotice('Order cancelled. Reserved ingredients have been restored.');
      await fetchOrders(false);
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not cancel this order. Please try again.');
      await fetchOrders(false);
    } finally {
      cancellingRef.current = false;
      if (mounted.current) setCancellingId('');
    }
  };

  return (
    <div className="bg-cream min-h-screen">
      <div className="max-w-5xl mx-auto px-4 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold text-charcoal">My Orders</h1>
            <p className="text-muted mt-1">Track your orders and complete pending payments.</p>
          </div>
          <Link
            to="/menu"
            className="inline-flex items-center gap-1.5 bg-primary text-white font-semibold text-sm px-5 py-2 rounded-full hover:bg-primary/90 transition-colors"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            Order Again
          </Link>
        </div>

        {notice && (
          <div
            className={`rounded-xl p-4 mb-6 border ${
              warningPayment
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-green-50 border-green-200 text-green-800'
            }`}
          >
            {notice}
          </div>
        )}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 mb-6">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex flex-col items-center py-16">
            <div className="h-16 w-16 rounded-full border-4 border-border border-t-primary animate-spin" />
            <p className="text-muted mt-4">Loading your orders...</p>
          </div>
        ) : orders.length === 0 ? (
          <div className="text-center bg-white border border-border rounded-2xl p-10">
            <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Package className="h-8 w-8" strokeWidth={1.6} aria-hidden="true" />
            </span>
            <h2 className="text-xl font-bold text-charcoal mb-2">No orders yet</h2>
            <p className="text-muted mb-6">Your first delicious order is just a click away.</p>
            <Link
              to="/menu"
              className="inline-block bg-primary text-white font-semibold px-6 py-2.5 rounded-full hover:bg-primary/90 transition-colors"
            >
              Browse Menu
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {orders.map((order) => {
              const status = STATUS_META[order.status] || STATUS_META.placed;
              const payment = PAYMENT_META[order.paymentStatus] || PAYMENT_META.pending;
              const currentStep = STATUS_STEPS.indexOf(order.status);
              const canPay =
                order.status !== 'cancelled' &&
                ['pending', 'failed'].includes(order.paymentStatus || 'pending');
              const canCancel =
                order.status === 'placed' &&
                ['pending', 'failed'].includes(order.paymentStatus || 'pending') &&
                !order.providerPaymentId &&
                !order.razorpayPaymentId &&
                !order.paidAt &&
                (!order.refundStatus || order.refundStatus === 'none');
              const pendingVerification = getPendingVerification(order._id);
              const busy =
                payingId === order._id ||
                confirmingId === order._id ||
                cancellingId === order._id;

              return (
                <article
                  key={order._id}
                  id={`order-${order._id}`}
                  className={`bg-white border border-border rounded-2xl shadow-sm overflow-hidden ${
                    orderParam === order._id ? 'ring-2 ring-primary/40' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border bg-cream/60">
                    <div className="min-w-0">
                      <p
                        className="max-w-xs truncate font-bold text-charcoal"
                        title={order.items?.map((line) => line.name).join(', ') || 'Order'}
                      >
                        {formatOrderTitle(order)}
                      </p>
                      <p className="text-xs text-muted">{formatDate(order.createdAt)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-semibold px-3 py-1 rounded-full ${status.color}`}>
                        {status.label}
                      </span>
                      <span className={`text-xs font-semibold px-3 py-1 rounded-full ${payment.color}`}>
                        {payment.label}
                      </span>
                      {canCancel && (
                        <button
                          type="button"
                          onClick={() => handleCancel(order)}
                          disabled={busy}
                          aria-label={`Cancel ${formatOrderTitle(order)}`}
                          title="Cancel order"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-600 shadow-sm transition-colors hover:bg-red-100 hover:text-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {cancellingId === order._id ? (
                            <RefreshCw
                              className="h-4 w-4 animate-spin"
                              strokeWidth={1.8}
                              aria-hidden="true"
                            />
                          ) : (
                            <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {order.status !== 'cancelled' && (
                    <div className="px-5 pt-4">
                      <div className="flex items-center">
                        {STATUS_STEPS.map((step, index) => {
                          const done = index <= currentStep;
                          return (
                            <div key={step} className="flex-1 flex items-center last:flex-none">
                              <div className="flex flex-col items-center">
                                <div
                                  className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold ${
                                    done
                                      ? 'bg-primary text-white'
                                      : 'bg-border text-muted'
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
                    </div>
                  )}

                  <div className="p-5">
                    <ul className="divide-y divide-border">
                      {order.items.map((line, index) => (
                        <li
                          key={`${line.itemId}-${index}`}
                          className="py-2 flex items-center justify-between gap-3 text-sm"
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

                    <div className="flex flex-wrap items-center justify-between gap-4 mt-4 pt-4 border-t border-border">
                      <div className="text-sm text-muted">
                        {order.paymentStatus === 'paid' && order.paidAt
                          ? `Paid on ${formatDate(order.paidAt)}`
                          : 'Pay online in test mode.'}
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="text-lg font-extrabold text-charcoal">
                          Total {formatPrice(order.total)}
                        </span>
                        {pendingVerification && canPay ? (
                          <button
                            type="button"
                            onClick={() => handleConfirmPayment(order)}
                            disabled={busy}
                            className="inline-flex items-center gap-1.5 bg-primary text-white font-semibold text-sm px-5 py-2 rounded-full hover:bg-primary/90 transition-colors disabled:opacity-60"
                          >
                            <RefreshCw
                              className="h-4 w-4"
                              strokeWidth={1.8}
                              aria-hidden="true"
                            />
                            {confirmingId === order._id ? 'Confirming...' : 'Confirm payment'}
                          </button>
                        ) : canPay ? (
                          <button
                            type="button"
                            onClick={() => handlePay(order)}
                            disabled={busy}
                            className="inline-flex items-center gap-1.5 bg-primary text-white font-semibold text-sm px-5 py-2 rounded-full hover:bg-primary/90 transition-colors disabled:opacity-60"
                          >
                            <CreditCard className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                            {payingId === order._id ? 'Opening...' : 'Pay Now'}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default OrdersPage;
