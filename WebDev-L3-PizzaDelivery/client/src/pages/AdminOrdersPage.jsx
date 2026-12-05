import { useCallback, useEffect, useState } from 'react';
import {
  ChefHat,
  CircleCheck,
  CircleX,
  Pizza,
  RefreshCw,
  Salad,
  Truck,
} from 'lucide-react';
import api from '../api/api';

const STATUSES = ['placed', 'preparing', 'out-for-delivery', 'delivered', 'cancelled'];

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

const NEXT_ACTIONS = {
  placed: [{ label: 'Start Preparing', status: 'preparing' }],
  preparing: [{ label: 'Out for Delivery', status: 'out-for-delivery' }],
  'out-for-delivery': [{ label: 'Mark Delivered', status: 'delivered' }],
  delivered: [],
  cancelled: [],
};

const ACTION_ICONS = {
  preparing: ChefHat,
  'out-for-delivery': Truck,
  delivered: CircleCheck,
};

const CANCELLABLE = ['placed', 'preparing', 'out-for-delivery'];
const REFUNDABLE = ['placed', 'preparing', 'out-for-delivery'];

const formatPrice = (value) => `₹${Number(value).toLocaleString('en-IN')}`;

const formatDate = (value) =>
  new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

const AdminOrdersPage = () => {
  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [actionId, setActionId] = useState('');

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 20 };
      if (statusFilter) params.status = statusFilter;
      const res = await api.get('/admin/orders', { params });
      setOrders(Array.isArray(res.data?.orders) ? res.data.orders : []);
      setPagination(res.data?.pagination || { page: 1, total: 0, totalPages: 0 });
      setError('');
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not load orders.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleStatus = async (order, nextStatus) => {
    const label = STATUS_META[nextStatus]?.label || nextStatus;
    if (!window.confirm(`Move order #${order._id.slice(-8)} to "${label}"?`)) return;

    setActionId(order._id);
    setError('');
    setNotice('');
    try {
      await api.patch(`/admin/orders/${order._id}/status`, { status: nextStatus });
      setNotice(`Order #${order._id.slice(-8)} updated to "${label}".`);
      await fetchOrders();
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not update the order status.');
    } finally {
      setActionId('');
    }
  };

  const handleRefund = async (order) => {
    if (
      !window.confirm(
        `Refund ${formatPrice(order.total)} for order #${order._id.slice(-8)} and cancel it?`
      )
    ) {
      return;
    }

    setActionId(order._id);
    setError('');
    setNotice('');
    try {
      const res = await api.post(`/admin/orders/${order._id}/refund`);
      setNotice(
        res.status === 202
          ? 'Refund is pending confirmation with the payment provider.'
          : `Order #${order._id.slice(-8)} was refunded and cancelled.`
      );
      await fetchOrders();
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not refund this order.');
    } finally {
      setActionId('');
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-extrabold text-charcoal">Orders</h1>
          <p className="text-muted mt-1">Manage delivery status, cancellations and refunds.</p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="status-filter" className="text-sm text-muted">
            Status
          </label>
          <select
            id="status-filter"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
            className="border border-border rounded-lg px-3 py-2 text-sm bg-white"
          >
            <option value="">All statuses</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_META[status].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {notice && (
        <div className="bg-green-50 border border-green-200 text-green-800 rounded-xl p-4 mb-4">
          {notice}
        </div>
      )}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 mb-4">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center py-16">
          <div className="h-16 w-16 rounded-full border-4 border-border border-t-primary animate-spin" />
          <p className="text-muted mt-4">Loading orders...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="text-center bg-white border border-border rounded-2xl p-10 text-muted">
          No orders found.
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const status = STATUS_META[order.status] || STATUS_META.placed;
            const payment = PAYMENT_META[order.paymentStatus] || PAYMENT_META.pending;
            const isPaid = order.paymentStatus === 'paid';
            const isRefunded = order.paymentStatus === 'refunded';
            const busy = actionId === order._id;
            const actions = NEXT_ACTIONS[order.status] || [];
            const canCancel = CANCELLABLE.includes(order.status) && !isPaid;
            const canRefund = REFUNDABLE.includes(order.status) && isPaid;

            return (
              <article
                key={order._id}
                className="bg-white border border-border rounded-2xl shadow-sm overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border bg-cream/60">
                  <div>
                    <p className="font-bold text-charcoal">Order #{order._id.slice(-8)}</p>
                    <p className="text-xs text-muted">{formatDate(order.createdAt)}</p>
                  </div>
                  <div className="text-sm">
                    <p className="font-semibold text-charcoal">
                      {order.customer?.name || 'Unknown customer'}
                    </p>
                    <p className="text-xs text-muted">{order.customer?.email || ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-semibold px-3 py-1 rounded-full ${status.color}`}>
                      {status.label}
                    </span>
                    <span className={`text-xs font-semibold px-3 py-1 rounded-full ${payment.color}`}>
                      {payment.label}
                    </span>
                  </div>
                </div>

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

                  <div className="flex flex-wrap items-center justify-between gap-3 mt-4 pt-4 border-t border-border">
                    <span className="text-lg font-extrabold text-charcoal">
                      Total {formatPrice(order.total)}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {actions.map((action) => {
                        const ActionIcon = ACTION_ICONS[action.status];
                        return (
                          <button
                            key={action.status}
                            type="button"
                            disabled={busy}
                            onClick={() => handleStatus(order, action.status)}
                            className="inline-flex items-center gap-1.5 bg-primary text-white font-semibold text-sm px-4 py-2 rounded-full hover:bg-primary/90 transition-colors disabled:opacity-60"
                          >
                            {ActionIcon && (
                              <ActionIcon className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                            )}
                            {action.label}
                          </button>
                        );
                      })}
                      {canCancel && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleStatus(order, 'cancelled')}
                          className="inline-flex items-center gap-1.5 border border-red-300 text-red-700 font-semibold text-sm px-4 py-2 rounded-full hover:bg-red-50 transition-colors disabled:opacity-60"
                        >
                          <CircleX className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                          Cancel Order
                        </button>
                      )}
                      {canRefund && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRefund(order)}
                          className="inline-flex items-center gap-1.5 border border-red-300 text-red-700 font-semibold text-sm px-4 py-2 rounded-full hover:bg-red-50 transition-colors disabled:opacity-60"
                        >
                          <RefreshCw className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                          Refund &amp; Cancel
                        </button>
                      )}
                      {isRefunded && (
                        <span className="text-xs text-muted">Refund completed</span>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between mt-6 text-sm">
          <span className="text-muted">
            Page {pagination.page} of {pagination.totalPages} • {pagination.total} orders
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              className="px-4 py-2 rounded-full border border-border bg-white disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((value) => value + 1)}
              className="px-4 py-2 rounded-full border border-border bg-white disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminOrdersPage;
