import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { authApi } from '../../api/auth';

export default function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [errorKey, setErrorKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorKey('');
    setLoading(true);
    try {
      await authApi.forgotPassword(email.trim());
      setSent(true);
    } catch (err: any) {
      setErrorKey(err.response?.status === 429 ? 'auth.tooManyRequests' : 'auth.genericError');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold mb-8 text-center">{t('auth.forgotTitle')}</h1>

      {errorKey && (
        <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-md mb-4 text-sm">
          {t(errorKey)}
        </div>
      )}

      {sent ? (
        <div role="status" className="bg-green-50 text-green-700 p-4 rounded-md text-sm">
          {t('auth.linkSent')}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-white border rounded-lg p-6">
          <p className="text-sm text-gray-600 mb-4">{t('auth.forgotIntro')}</p>
          <label htmlFor="email" className="block text-sm font-medium mb-2">
            {t('auth.email')}
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            disabled={loading}
            dir="ltr"
            className="w-full px-3 py-2 border rounded-md mb-6 disabled:bg-gray-50"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full px-6 py-3 bg-orange-600 text-white rounded-md hover:bg-orange-700 disabled:opacity-50"
          >
            {loading ? t('auth.pleaseWait') : t('auth.sendLink')}
          </button>
        </form>
      )}

      <p className="text-center mt-4 text-sm">
        <Link to="/login" className="text-orange-600 hover:underline">
          {t('auth.backToLogin')}
        </Link>
      </p>
    </div>
  );
}
