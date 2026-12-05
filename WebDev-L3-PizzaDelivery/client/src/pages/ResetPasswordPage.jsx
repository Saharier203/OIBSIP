import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import api from '../api/api';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');

    if (!token) {
      setError('This reset link is missing its token.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post(`/auth/reset-password/${encodeURIComponent(token)}`, { password });
      setMessage(res.data?.message || 'Password reset successful. You can now log in.');
      setPassword('');
      setConfirm('');
    } catch (err) {
      setError(err?.response?.data?.error || 'This reset link is invalid or expired.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-cream min-h-[70vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white rounded-2xl border border-border shadow-sm p-8">
        <h1 className="text-2xl font-extrabold text-charcoal mb-1">Reset password</h1>
        <p className="text-muted text-sm mb-6">Choose a new password for your account.</p>

        {message && (
          <div className="bg-green-50 text-green-800 border border-green-200 rounded-lg px-4 py-3 text-sm mb-4">
            {message}
          </div>
        )}
        {error && (
          <div className="bg-red-50 text-red-700 border border-red-200 rounded-lg px-4 py-3 text-sm mb-4">
            {error}
          </div>
        )}

        {!message && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-charcoal mb-1">
                New password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-lg border border-border px-3 py-2 text-charcoal focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                placeholder="At least 6 characters"
              />
            </div>
            <div>
              <label htmlFor="confirm" className="block text-sm font-medium text-charcoal mb-1">
                Confirm new password
              </label>
              <input
                id="confirm"
                type="password"
                autoComplete="new-password"
                required
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                className="w-full rounded-lg border border-border px-3 py-2 text-charcoal focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                placeholder="Re-enter password"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
          className="inline-flex w-full items-center justify-center gap-2 bg-primary text-white font-semibold py-2.5 rounded-lg hover:bg-primary/90 disabled:opacity-60 transition-colors"
        >
          <KeyRound className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          {loading ? 'Resetting...' : 'Reset password'}
        </button>
          </form>
        )}

        <p className="text-sm text-muted mt-6 text-center">
          <Link to="/login" className="text-primary font-medium hover:underline">
            Back to login
          </Link>
        </p>
      </div>
    </div>
  );
}
