import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { authApi } from '../../api/auth';
import { authErrorKey } from './authErrors';

export default function ResetPasswordPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errorKey, setErrorKey] = useState(token ? '' : 'auth.invalidLink');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setErrorKey('auth.passwordMismatch');
      return;
    }
    setErrorKey('');
    setLoading(true);
    try {
      await authApi.resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setErrorKey(authErrorKey(err));
    } finally {
      setLoading(false);
    }
  };

  const linkIsInvalid = errorKey === 'auth.invalidLink';
  const inputClass = 'w-full px-3 py-2 border rounded-md disabled:bg-gray-50';

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold mb-8 text-center">{t('auth.resetTitle')}</h1>

      {errorKey && (
        <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-md mb-4 text-sm">
          {t(errorKey)}
        </div>
      )}

      {done && (
        <div role="status" className="bg-green-50 text-green-700 p-4 rounded-md text-sm">
          {t('auth.passwordChanged')}
        </div>
      )}

      {!done && !linkIsInvalid && (
        <form onSubmit={handleSubmit} className="bg-white border rounded-lg p-6 space-y-4">
          <div>
            <label htmlFor="new-password" className="block text-sm font-medium mb-2">
              {t('auth.newPassword')}
            </label>
            <input
              id="new-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              maxLength={100}
              autoComplete="new-password"
              disabled={loading}
              className={inputClass}
            />
            <p className="mt-1 text-xs text-gray-500">{t('auth.passwordRules')}</p>
          </div>
          <div>
            <label htmlFor="confirm-password" className="block text-sm font-medium mb-2">
              {t('auth.confirmPassword')}
            </label>
            <input
              id="confirm-password"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              autoComplete="new-password"
              disabled={loading}
              className={inputClass}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full px-6 py-3 bg-orange-600 text-white rounded-md hover:bg-orange-700 disabled:opacity-50"
          >
            {loading ? t('auth.pleaseWait') : t('auth.savePassword')}
          </button>
        </form>
      )}

      <p className="text-center mt-4 text-sm">
        <Link
          to={linkIsInvalid ? '/forgot-password' : '/login'}
          className="text-orange-600 hover:underline"
        >
          {t(linkIsInvalid ? 'auth.requestNewLink' : 'auth.backToLogin')}
        </Link>
      </p>
    </div>
  );
}
