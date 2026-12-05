import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react';
import api from '../api/api';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setError('This verification link is missing its token.');
      return;
    }

    let active = true;
    api
      .get(`/auth/verify-email/${encodeURIComponent(token)}`)
      .then((res) => {
        if (!active) return;
        setMessage(res.data?.message || 'Email verified successfully.');
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.response?.data?.error || 'This verification link is invalid or expired.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="bg-cream min-h-[70vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white rounded-2xl border border-border shadow-sm p-8 text-center">
        <span
          className={`mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full ${
            loading
              ? 'bg-primary/10 text-primary'
              : error
              ? 'bg-red-50 text-red-600'
              : 'bg-green-50 text-green-600'
          }`}
        >
          {loading ? (
            <LoaderCircle className="h-8 w-8 animate-spin" strokeWidth={1.8} aria-hidden="true" />
          ) : error ? (
            <CircleAlert className="h-8 w-8" strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <CircleCheck className="h-8 w-8" strokeWidth={1.8} aria-hidden="true" />
          )}
        </span>
        <h1 className="text-2xl font-extrabold text-charcoal mb-2">Email verification</h1>

        {loading && <p className="text-muted">Verifying your email...</p>}

        {!loading && message && (
          <p className="text-green-700 bg-green-50 border border-green-200 rounded-lg px-4 py-3 text-sm">
            {message}
          </p>
        )}

        {!loading && error && (
          <p className="text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm">
            {error}
          </p>
        )}

        <div className="mt-6 flex items-center justify-center gap-4 text-sm">
          <Link to="/login" className="text-primary font-medium hover:underline">
            Go to login
          </Link>
          <Link to="/" className="text-muted hover:text-primary">
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
