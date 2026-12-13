import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import apiClient from '../../api/client';

export default function FeedbackForm() {
  const { t } = useTranslation();
  const [feedbackType, setFeedbackType] = useState('GENERAL');
  const [message, setMessage] = useState('');
  const [rating, setRating] = useState(5);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const submitMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiClient.post('/feedback', data);
      return response.data;
    },
    onSuccess: () => {
      setSuccess('feedback.success');
      setMessage('');
      setError('');
    },
    onError: (err: any) => {
      setError(err.response?.status === 429 ? 'auth.tooManyRequests' : 'auth.genericError');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!message.trim()) {
      setError('feedback.messageRequired');
      return;
    }
    submitMutation.mutate({ feedbackType, message, rating });
  };

  return (
    <div className="bg-white border rounded-lg p-6">
      <h3 className="font-bold text-lg mb-4">📝 {t('feedback.title')}</h3>
      <p className="text-sm text-gray-500 mb-4">
        {t('feedback.intro')}
      </p>

      {success && (
        <div className="bg-green-50 text-green-600 p-3 rounded-md mb-3 text-sm">{t(success)}</div>
      )}
      {error && (
        <div className="bg-red-50 text-red-600 p-3 rounded-md mb-3 text-sm">{t(error)}</div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-sm font-medium mb-1">{t('feedback.type')}</label>
          <select
            value={feedbackType}
            onChange={(e) => setFeedbackType(e.target.value)}
            className="w-full px-3 py-2 border rounded-md text-sm"
          >
            <option value="GENERAL">💬 {t('feedback.general')}</option>
            <option value="BUG">🐛 {t('feedback.bug')}</option>
            <option value="FEATURE_REQUEST">💡 {t('feedback.feature')}</option>
            <option value="PROBLEM">😕 {t('feedback.problem')}</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">{t('feedback.rating')}</label>
          <select
            value={rating}
            onChange={(e) => setRating(parseInt(e.target.value))}
            className="w-full px-3 py-2 border rounded-md text-sm"
          >
            <option value={5}>⭐⭐⭐⭐⭐ {t('feedback.r5')}</option>
            <option value={4}>⭐⭐⭐⭐ {t('feedback.r4')}</option>
            <option value={3}>⭐⭐⭐ {t('feedback.r3')}</option>
            <option value={2}>⭐⭐ {t('feedback.r2')}</option>
            <option value={1}>⭐ {t('feedback.r1')}</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">{t('feedback.message')}</label>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            placeholder={t('feedback.placeholder')}
            className="w-full px-3 py-2 border rounded-md text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={submitMutation.isPending}
          className="w-full px-4 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 disabled:opacity-50"
        >
          {submitMutation.isPending ? t('auth.pleaseWait') : t('feedback.submit')}
        </button>
      </form>
    </div>
  );
}