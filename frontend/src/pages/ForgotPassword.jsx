import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AuthShell from '../components/AuthShell';
import Button from '../components/ui/Button';
import { authApi } from '../lib/api';

const inputClass =
  'w-full rounded-lg border border-dust/25 bg-stone-deep px-4 py-3 text-sm text-ivory placeholder:text-dust/55 transition-colors focus:border-beeswax focus:outline-none';
const labelClass = 'mb-2 block text-sm font-medium text-ivory';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    document.title = 'Forgot password — NectarTrace';
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      const response = await authApi.forgotPassword({ email: email.trim() });
      setMessage(
        response.data.message ||
          'If an eligible account exists, a password reset email has been sent.'
      );
    } catch (requestError) {
      setError(requestError.message || 'Unable to request a password reset.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Account recovery"
      title="Reset your password"
      description="Enter the verified email address associated with your account. We’ll send a link if it’s eligible for password recovery."
      quote="Every trusted batch begins with a person who can stand behind its story."
      quoteMeta="Verified origin · Baringo County"
      imageAlt="Golden honey, honeycomb, and wooden honey dippers"
      steps={['Identify account', 'Email link', 'New password']}
      currentStep={1}
    >
      <div className="space-y-5">
        {message && (
          <div
            className="rounded-lg border border-sage/50 bg-sage/15 px-4 py-3 text-sm leading-6 text-ivory"
            role="status"
          >
            {message}
          </div>
        )}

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
            <label htmlFor="reset-email" className={labelClass}>
              Email address
            </label>
            <input
              id="reset-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className={inputClass}
              autoComplete="email"
              required
            />
          </div>

          <Button type="submit" className="w-full py-3.5" disabled={loading}>
            {loading ? 'Sending...' : 'Send reset link'}
          </Button>
        </form>

        <p className="text-center text-sm text-dust">
          Remembered your password?{' '}
          <Link
            to="/login"
            className="font-medium text-beeswax hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
