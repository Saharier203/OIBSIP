import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CreditCard,
  Minus,
  Pizza,
  Plus,
  Salad,
  ShoppingCart,
  X,
} from 'lucide-react';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { isVerificationPendingError, payOrder } from '../utils/checkout';

const formatPrice = (value) => `₹${Number(value).toLocaleString('en-IN')}`;

const CartPage = () => {
  const { items, subtotal, count, updateQuantity, removeItem, clearCart } = useCart();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState('');
  const submittingRef = useRef(false);

  const isCustomer = user?.role === 'user';

  const handleCheckout = async () => {
    setError('');

    if (submittingRef.current) return;

    if (!user) {
      navigate('/login?redirect=/cart');
      return;
    }
    if (!isCustomer) {
      setError('Only customer accounts can place orders. Please sign in with a customer account.');
      return;
    }
    if (items.length === 0) return;

    submittingRef.current = true;
    setPlacing(true);

    let order;
    try {
      const payload = {
        items: items.map((line) => ({
          itemType: line.itemType,
          itemId: line.itemId,
          quantity: line.quantity,
        })),
      };
      const response = await api.post('/orders', payload);
      order = response.data;
    } catch (err) {
      setError(
        err?.response?.data?.error ||
          'Could not place your order. Please review your cart and try again.'
      );
      submittingRef.current = false;
      setPlacing(false);
      return;
    }

    clearCart();

    try {
      const result = await payOrder(order._id, { name: user.name, email: user.email });
      if (result.mock) {
        navigate(`/orders/${order._id}/mock-payment`, { replace: true });
        return;
      }
      if (result.paid) {
        navigate(`/orders/${order._id}/success`, { replace: true });
        return;
      }
      if (result.dismissed) {
        navigate(`/orders/my?order=${order._id}&payment=cancelled`, { replace: true });
        return;
      }
      navigate(`/orders/my?order=${order._id}&payment=failed`, { replace: true });
    } catch (err) {
      if (isVerificationPendingError(err)) {
        navigate(`/orders/my?order=${order._id}&payment=pending`, { replace: true });
      } else if (err?.response?.status === 503) {
        navigate(`/orders/my?order=${order._id}&payment=unconfigured`, { replace: true });
      } else {
        navigate(`/orders/my?order=${order._id}&payment=failed`, { replace: true });
      }
    } finally {
      submittingRef.current = false;
      setPlacing(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="bg-cream min-h-[70vh] flex items-center justify-center px-4">
        <div className="text-center bg-white border border-border rounded-2xl p-10 max-w-md w-full shadow-sm">
          <span className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
            <ShoppingCart className="h-8 w-8" strokeWidth={1.6} aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-bold text-charcoal mb-2">Your cart is empty</h1>
          <p className="text-muted mb-6">
            Add a signature pizza or build your own to get started.
          </p>
          <Link
            to="/menu"
            className="inline-block bg-primary text-white font-semibold px-6 py-2.5 rounded-full hover:bg-primary/90 transition-colors"
          >
            Browse Menu
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-cream min-h-screen">
      <div className="max-w-5xl mx-auto px-4 py-10">
        <h1 className="text-3xl font-extrabold text-charcoal mb-8">Your Cart</h1>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 mb-6">
            {error}
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-4">
            {items.map((line) => (
              <div
                key={line.key}
                className="bg-white border border-border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-4"
              >
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  {line.itemType === 'pizza' ? (
                    <Pizza className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
                  ) : (
                    <Salad className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
                  )}
                </div>
                <div className="relative flex-1 min-w-0 pr-8">
                  <button
                    type="button"
                    onClick={() => removeItem(line.key)}
                    aria-label={`Remove ${line.name} from cart`}
                    title="Remove item"
                    className="absolute right-0 top-0 inline-flex h-8 w-8 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-600 shadow-sm transition-colors hover:bg-red-100 hover:text-red-700"
                  >
                    <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  </button>
                  <h2 className="font-semibold text-charcoal truncate">{line.name}</h2>
                  <p className="text-sm text-muted">
                    {formatPrice(line.price)}
                    {line.stockUnit ? ` / ${line.stockUnit}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center border border-border rounded-full overflow-hidden">
                    <button
                      type="button"
                      onClick={() => updateQuantity(line.key, line.quantity - 1)}
                      className="px-3 py-1.5 text-charcoal hover:bg-cream"
                      aria-label={`Decrease ${line.name}`}
                    >
                      <Minus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    </button>
                    <span className="w-10 text-center text-sm font-semibold">
                      {line.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(line.key, line.quantity + 1)}
                      className="px-3 py-1.5 text-charcoal hover:bg-cream"
                      aria-label={`Increase ${line.name}`}
                    >
                      <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                  <span className="w-20 text-right font-bold text-charcoal">
                    {formatPrice(line.price * line.quantity)}
                  </span>
                </div>
              </div>
            ))}
            <Link
              to="/menu"
              className="inline-flex items-center gap-1.5 text-primary font-medium hover:underline"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Add more items
            </Link>
          </div>

          <aside className="bg-white border border-border rounded-2xl p-6 h-fit shadow-sm">
            <h2 className="text-lg font-bold text-charcoal mb-4">Order Summary</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-muted">
                <span>Items ({count})</span>
                <span>{formatPrice(subtotal)}</span>
              </div>
              <div className="flex justify-between text-muted">
                <span>Delivery</span>
                <span className="text-green-700 font-medium">Free</span>
              </div>
              <div className="border-t border-border pt-3 mt-3 flex justify-between text-lg font-extrabold text-charcoal">
                <span>Total</span>
                <span>{formatPrice(subtotal)}</span>
              </div>
            </div>

            {!user && (
              <p className="text-xs text-muted mt-4">
                You will be asked to sign in before placing the order.
              </p>
            )}
            {user && !isCustomer && (
              <p className="text-xs text-red-600 mt-4">
                Admin accounts cannot place customer orders.
              </p>
            )}

            <button
              type="button"
              onClick={handleCheckout}
              disabled={placing || (user && !isCustomer)}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 bg-primary text-white font-semibold py-3 rounded-full hover:bg-primary/90 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {placing ? (
                'Opening payment...'
              ) : (
                <>
                  <CreditCard className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                  {user ? 'Proceed to Payment' : 'Sign in to Order'}
                </>
              )}
            </button>
            <p className="text-xs text-muted mt-3 text-center">
              Online payment in test mode. No real money is charged.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default CartPage;
