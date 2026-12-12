import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { authApi } from '../../api/auth';
import { authErrorKey } from './authErrors';

// Confirming takes a click: the link works once, and some mail scanners open
// links automatically, which would use it up before the user gets there.
export default function VerifyEmailPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [errorKey, setErrorKey] = useState(token ? '' : 'auth.invalidLink');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const handleVerify = async () => {
    setErrorKey('');
    setLoading(true);
    try {
      await authApi.verifyEmail(token);
      setDone(true);
    } catch (err) {
      setErrorKey(authErrorKey(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold mb-8 text-center">{t('auth.verifyTitle')}</h1>

      {errorKey && (
        <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-md mb-4 text-sm">
          {t(errorKey)}
        </div>
      )}

      {done && (
        <div role="status" className="bg-green-50 text-green-700 p-4 rounded-md text-sm">
          {t('auth.emailVerified')}
        </div>
      )}

      {!done && errorKey !== 'auth.invalidLink' && (
        <div className="bg-white border rounded-lg p-6 text-center">
          <p className="text-sm text-gray-600 mb-6">{t('auth.verifyIntro')}</p>
          <button
            onClick={handleVerify}
            disabled={loading}
            className="w-full px-6 py-3 bg-orange-600 text-white rounded-md hover:bg-orange-700 disabled:opacity-50"
          >
            {loading ? t('auth.pleaseWait') : t('auth.verifyButton')}
          </button>
        </div>
      )}

      <p className="text-center mt-4 text-sm">
        <Link to="/" className="text-orange-600 hover:underline">
          {t('app.name')}
        </Link>
      </p>
    </div>
  );
}
