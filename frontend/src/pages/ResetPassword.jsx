import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthShell from '../components/AuthShell';
import Button from '../components/ui/Button';
import { authApi } from '../lib/api';

const inputClass =
  'w-full rounded-lg border border-dust/25 bg-stone-deep px-4 py-3 text-sm text-ivory placeholder:text-dust/55 transition-colors focus:border-beeswax focus:outline-none';
const labelClass = 'mb-2 block text-sm font-medium text-ivory';

export default function ResetPassword() {
  const location = useLocation();
  const navigate = useNavigate();
  const token =
    new URLSearchParams(location.hash.slice(1)).get('token')?.trim() || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    document.title = 'Choose a new password — NectarTrace';
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const response = await authApi.resetPassword({ token, password });
      navigate('/login', {
        replace: true,
        state: {
          authNotice:
            response.data.message ||
            'Password reset successfully. Please sign in.',
        },
      });
    } catch (requestError) {
      setError(requestError.message || 'Unable to reset your password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Account recovery"
      title="Choose a new password"
      description="Use a new password that is at least eight characters long."
      quote="Every trusted batch begins with a person who can stand behind its story."
      quoteMeta="Verified origin · Baringo County"
      imageAlt="Golden honey, honeycomb, and wooden honey dippers"
      steps={['Identify account', 'Email link', 'New password']}
      currentStep={3}
    >
      <div className="space-y-5">
        {!token ? (
          <div
            className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm leading-6 text-red-300"
            role="alert"
          >
            This password reset link is invalid or incomplete. Request a new
            link to continue.
          </div>
        ) : (
          <>
            {error && (
              <div
                className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm leading-6 text-red-300"
                role="alert"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="new-password" className={labelClass}>
                  New password
                </label>
                <input
                  id="new-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className={inputClass}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </div>

              <div>
                <label htmlFor="confirm-password" className={labelClass}>
                  Confirm new password
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className={inputClass}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </div>

              <Button
                type="submit"
                className="w-full py-3.5"
                disabled={loading}
              >
                {loading ? 'Updating...' : 'Reset password'}
              </Button>
            </form>
          </>
        )}

        <p className="text-center text-sm text-dust">
          <Link
            to={token ? '/login' : '/forgot-password'}
            className="font-medium text-beeswax hover:underline"
          >
            {token ? 'Back to sign in' : 'Request a new reset link'}
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
