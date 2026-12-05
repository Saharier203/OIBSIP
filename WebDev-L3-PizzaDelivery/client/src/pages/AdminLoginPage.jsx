import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LogIn, ShieldCheck } from 'lucide-react';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';

const AdminLoginPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const denied = searchParams.get('denied') === '1';
  const redirect = searchParams.get('redirect') || '/admin/orders';

  const handleLogin = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      await api.post('/auth/admin/login', { email, password });
      const user = await refresh();
      if (!user || user.role !== 'admin') {
        setError('This account does not have admin access.');
        return;
      }
      navigate(redirect, { replace: true });
    } catch (err) {
      setError(err?.response?.data?.error || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-cream min-h-screen flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-white border border-border rounded-2xl shadow-sm p-8">
        <div className="text-center mb-6">
          <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <ShieldCheck className="h-7 w-7" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <h1 className="text-2xl font-extrabold text-charcoal">Admin Login</h1>
          <p className="text-sm text-muted mt-1">Manage orders and inventory.</p>
        </div>

        {(denied || error) && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl p-3 mb-4">
            {error || 'Admin access is required. Please sign in with an admin account.'}
          </div>
        )}

        <form className="space-y-4" onSubmit={handleLogin}>
          <div>
            <label className="block text-sm font-medium text-charcoal mb-1" htmlFor="admin-email">
              Email
            </label>
            <input
              id="admin-email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              type="email"
              required
              autoComplete="username"
              className="w-full border border-border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-charcoal mb-1" htmlFor="admin-password">
              Password
            </label>
            <input
              id="admin-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              type="password"
              required
              autoComplete="current-password"
              className="w-full border border-border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 bg-primary text-white font-semibold py-2.5 rounded-full hover:bg-primary/90 transition-colors disabled:opacity-60"
          >
            <LogIn className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between text-sm">
          <Link to="/" className="text-muted hover:text-primary">
            Customer site
          </Link>
          <Link to="/login" className="text-primary font-medium hover:underline">
            Customer login
          </Link>
        </div>
      </div>
    </div>
  );
};

export default AdminLoginPage;
