import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const getApiError = (err) => {
  if (!err?.response) {
    return {
      message:
        err?.code === 'ECONNABORTED'
          ? 'The request timed out. Please check your connection and try again.'
          : 'Unable to connect to the server. Please check your internet connection and try again.',
      fields: {},
    };
  }

  const data = err.response.data;
  if (data && typeof data.error === 'object' && data.error) {
    return {
      message: data.error.message || 'Registration failed. Please try again.',
      fields: data.error.fields || data.fields || {},
    };
  }
  if (typeof data?.error === 'string') {
    return { message: data.error, fields: data?.fields || {} };
  }
  if (typeof data?.message === 'string') {
    return { message: data.message, fields: data?.fields || {} };
  }
  if (err.response.status >= 500) {
    return {
      message: 'The server could not complete your registration. Please try again in a moment.',
      fields: {},
    };
  }
  return { message: 'Registration failed. Please try again.', fields: {} };
};

export default function RegisterPage() {
  const { user, register, resendVerification } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const redirect = params.get('redirect') || '/';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [notice, setNotice] = useState(null);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [resendError, setResendError] = useState('');

  useEffect(() => {
    if (user && !notice && !loading) {
      navigate(redirect, { replace: true });
    }
  }, [user, notice, loading, redirect, navigate]);

  const clearFieldError = (field) => {
    setFormError('');
    if (!field) {
      setFieldErrors({});
      return;
    }
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const validate = () => {
    const errors = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) errors.name = 'Full name is required.';
    else if (trimmedName.length > 50) errors.name = 'Full name must be 50 characters or fewer.';

    if (!trimmedEmail) errors.email = 'Email is required.';
    else if (!EMAIL_PATTERN.test(trimmedEmail)) errors.email = 'Enter a valid email address.';

    if (!password) errors.password = 'Password is required.';
    else if (password.length < 6) errors.password = 'Password must be at least 6 characters.';
    else if (password.length > 128) errors.password = 'Password must be 128 characters or fewer.';

    if (!confirm) errors.confirm = 'Please confirm your password.';
    else if (password !== confirm) errors.confirm = 'Passwords do not match.';

    return errors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    setFormError('');
    setResendMessage('');
    setResendError('');

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setNotice(null);
    setLoading(true);
    try {
      const result = await register(name.trim(), email.trim().toLowerCase(), password);

      if (result.loginError) {
        setNotice({
          type: 'warning',
          title: 'Account created',
          message:
            'Your account was created, but we could not sign you in automatically. Please log in with your new password.',
          action: 'login',
        });
        return;
      }

      if (
        result.registration?.code === 'VERIFICATION_RESENT' ||
        result.registration?.code === 'VERIFICATION_COOLDOWN'
      ) {
        setNotice({
          type: 'info',
          title: 'Verification email',
          message: result.registration.message,
          action: 'login',
          canResend: result.registration.code === 'VERIFICATION_RESENT',
          email: email.trim().toLowerCase(),
        });
        return;
      }

      if (result.registration?.emailSent === false) {
        setNotice({
          type: 'warning',
          title: 'Account created',
          message:
            result.registration.message ||
            'Your account was created, but we could not send the verification email.',
          action: result.user ? 'continue' : 'login',
          canResend: true,
          email: email.trim().toLowerCase(),
        });
        return;
      }

      navigate(redirect, { replace: true });
    } catch (err) {
      const info = getApiError(err);
      setFormError(info.message);
      setFieldErrors(info.fields || {});
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resending) return;
    setResending(true);
    setResendMessage('');
    setResendError('');
    try {
      const targetEmail = notice?.email || email.trim().toLowerCase();
      const data = await resendVerification(targetEmail);
      setResendMessage(data?.message || 'Verification email sent.');
    } catch (err) {
      setResendError(getApiError(err).message);
    } finally {
      setResending(false);
    }
  };

  const inputClass = (field) =>
    `w-full rounded-lg border px-3 py-2 text-charcoal focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary ${
      fieldErrors[field] ? 'border-red-400' : 'border-border'
    }`;

  return (
    <div className="bg-cream min-h-[70vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white rounded-2xl border border-border shadow-sm p-8">
        <h1 className="text-2xl font-extrabold text-charcoal mb-1">Create your account</h1>
        <p className="text-muted text-sm mb-6">Sign up to order your favourite pizzas.</p>

        {formError && (
          <div className="bg-red-50 text-red-700 border border-red-200 rounded-lg px-4 py-3 text-sm mb-4">
            {formError}
          </div>
        )}

        {notice && (
          <div
            className={`rounded-xl border p-4 text-sm mb-4 ${
              notice.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}
          >
            <p className="font-semibold mb-1">{notice.title}</p>
            <p>{notice.message}</p>

            {notice.canResend && (
              <button
                type="button"
                onClick={handleResend}
                disabled={resending}
                className="mt-3 bg-white border border-current rounded-full px-4 py-1.5 font-semibold disabled:opacity-60"
              >
                {resending ? 'Sending...' : 'Resend verification email'}
              </button>
            )}

            {resendMessage && <p className="mt-2 text-green-700">{resendMessage}</p>}
            {resendError && <p className="mt-2 text-red-700">{resendError}</p>}

            <div className="mt-3">
              {notice.action === 'continue' && (
                <button
                  type="button"
                  onClick={() => navigate(redirect, { replace: true })}
                  className="text-primary font-semibold hover:underline"
                >
                  Continue
                </button>
              )}
              {notice.action === 'login' && (
                <Link to="/login" className="text-primary font-semibold hover:underline">
                  Go to login
                </Link>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-charcoal mb-1">
              Full name
            </label>
            <input
              id="name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clearFieldError('name');
              }}
              aria-invalid={Boolean(fieldErrors.name)}
              className={inputClass('name')}
              placeholder="Your name"
            />
            {fieldErrors.name && <p className="text-red-600 text-xs mt-1">{fieldErrors.name}</p>}
          </div>
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-charcoal mb-1">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError('email');
                setResendMessage('');
                setResendError('');
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              className={inputClass('email')}
              placeholder="you@example.com"
            />
            {fieldErrors.email && <p className="text-red-600 text-xs mt-1">{fieldErrors.email}</p>}
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-charcoal mb-1">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError('password');
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              className={inputClass('password')}
              placeholder="At least 6 characters"
            />
            {fieldErrors.password && (
              <p className="text-red-600 text-xs mt-1">{fieldErrors.password}</p>
            )}
          </div>
          <div>
            <label htmlFor="confirm" className="block text-sm font-medium text-charcoal mb-1">
              Confirm password
            </label>
            <input
              id="confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                clearFieldError('confirm');
              }}
              aria-invalid={Boolean(fieldErrors.confirm)}
              className={inputClass('confirm')}
              placeholder="Re-enter password"
            />
            {fieldErrors.confirm && (
              <p className="text-red-600 text-xs mt-1">{fieldErrors.confirm}</p>
            )}
          </div>
          <button
            type="submit"
            disabled={loading}
          className="inline-flex w-full items-center justify-center gap-2 bg-primary text-white font-semibold py-2.5 rounded-lg hover:bg-primary/90 disabled:opacity-60 transition-colors"
        >
          <UserPlus className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          {loading ? 'Creating account...' : 'Create account'}
        </button>
        </form>

        <p className="text-sm text-muted mt-6 text-center">
          Already have an account?{' '}
          <Link to="/login" className="text-primary font-medium hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
