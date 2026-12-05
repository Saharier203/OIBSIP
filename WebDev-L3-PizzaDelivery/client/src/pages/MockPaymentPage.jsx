import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Ban, CheckCircle2, FlaskConical, XCircle } from 'lucide-react';
import api from '../api/api';
import {
  isVerificationPendingError,
  paymentErrorMessage,
  simulateMockPayment,
} from '../utils/checkout';

const SCENARIOS = [
  {
    id: 'success',
    label: 'Pay successfully',
    description: 'Simulate a captured payment.',
    icon: CheckCircle2,
    className: 'bg-green-600 hover:bg-green-700 text-white',
  },
  {
    id: 'failed',
    label: 'Simulate failure',
    description: 'Leave the order unpaid.',
    icon: XCircle,
    className: 'bg-red-600 hover:bg-red-700 text-white',
  },
  {
    id: 'cancelled',
    label: 'Cancel payment',
    description: 'Leave the order unpaid.',
    icon: Ban,
    className: 'bg-white hover:bg-cream text-charcoal border border-border',
  },
];

const formatPrice = (paise) => `₹${(Number(paise) / 100).toLocaleString('en-IN')}`;

const MockPaymentPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [checkout, setCheckout] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const loadCheckout = useCallback(async () => {
    const { data } = await api.post(`/orders/${id}/payment`);
    return data;
  }, [id]);

  useEffect(() => {
    if (!import.meta.env.DEV) {
      navigate('/orders/my', { replace: true });
      return undefined;
    }

    let active = true;

    (async () => {
      try {
        const data = await loadCheckout();
        if (!active) return;

        if (data.provider !== 'mock') {
          navigate('/orders/my', { replace: true });
          return;
        }

        setCheckout(data);
        setError('');
      } catch (err) {
        if (active) {
          setError(err?.response?.data?.error || 'Could not start the mock payment.');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [loadCheckout, navigate]);

  const runScenario = async (scenario) => {
    if (!checkout || busy) return;

    setBusy(scenario);
    setError('');

    try {
      const result = await simulateMockPayment(id, checkout, scenario);
      if (result.cancelled) {
        navigate(`/orders/my?order=${id}&payment=cancelled`, { replace: true });
        return;
      }
      if (result.paid) {
        navigate(`/orders/${id}/success`, { replace: true });
        return;
      }
      navigate(`/orders/my?order=${id}&payment=pending`, { replace: true });
    } catch (err) {
      if (isVerificationPendingError(err)) {
        navigate(`/orders/my?order=${id}&payment=pending`, { replace: true });
        return;
      }

      const outcome = err?.response?.data?.outcome;
      if (outcome === 'failed' || outcome === 'cancelled') {
        navigate(`/orders/my?order=${id}&payment=${outcome}`, { replace: true });
        return;
      }

      setError(paymentErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  if (!import.meta.env.DEV) {
    return null;
  }

  if (loading) {
    return (
      <div className="bg-cream min-h-[70vh] flex flex-col items-center justify-center px-4">
        <div className="h-16 w-16 rounded-full border-4 border-border border-t-primary animate-spin" />
        <p className="text-muted mt-4">Preparing mock payment...</p>
      </div>
    );
  }

  return (
    <div className="bg-cream min-h-screen">
      <div className="max-w-2xl mx-auto px-4 py-10">
        <Link
          to="/orders/my"
          className="inline-flex items-center gap-1.5 text-primary font-medium hover:underline mb-6"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          Back to my orders
        </Link>

        <section className="bg-white border border-border rounded-2xl shadow-sm p-8">
          <div className="flex items-center gap-3 mb-2">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <FlaskConical className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold text-charcoal">Mock Payment</h1>
              <p className="text-sm text-muted">Development only. No real money is charged.</p>
            </div>
          </div>

          <div className="mt-6 rounded-xl bg-cream/70 border border-border p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-muted">Order</p>
              <p className="font-mono text-sm text-charcoal mt-1">#{String(id).slice(-8)}</p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase tracking-wide text-muted">Amount</p>
              <p className="text-xl font-extrabold text-charcoal mt-1">
                {checkout ? formatPrice(checkout.amount) : '—'}
              </p>
            </div>
          </div>

          {error && (
            <div className="mt-5 bg-red-50 border border-red-200 text-red-700 rounded-xl p-4">
              {error}
            </div>
          )}

          <div className="mt-6 space-y-3">
            {SCENARIOS.map((scenario) => {
              const Icon = scenario.icon;
              return (
                <button
                  key={scenario.id}
                  type="button"
                  onClick={() => runScenario(scenario.id)}
                  disabled={Boolean(busy)}
                  className={`w-full flex items-center justify-between gap-4 rounded-xl px-5 py-4 font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${scenario.className}`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                    <span className="text-left">
                      <span className="block">{scenario.label}</span>
                      <span className="block text-xs font-normal opacity-80">
                        {scenario.description}
                      </span>
                    </span>
                  </span>
                  <span className="text-sm">
                    {busy === scenario.id ? 'Processing...' : 'Run'}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-xs text-muted mt-6">
            The backend validates the signed mock callback and decides the final payment status.
            Frontend messages are never trusted.
          </p>
        </section>
      </div>
    </div>
  );
};

export default MockPaymentPage;
