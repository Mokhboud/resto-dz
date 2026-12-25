import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import apiClient from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import { actionErrorKey } from '../../utils/actionErrors';

const REASONS = ['FAKE', 'OFFENSIVE', 'SPAM', 'PRIVATE_INFO', 'OTHER'];

interface Props {
  reviewId: string;
  /** Where to come back after signing in */
  returnTo: string;
}

/** "Report" under a review, with a short form. An admin then decides to hide the review or keep it. */
export default function ReviewReport({ reviewId, returnTo }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuthStore();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      apiClient.post(`/reviews/${reviewId}/report`, { reason, description: details.trim() || undefined }),
    onSuccess: () => setOpen(false),
  });

  if (mutation.isSuccess) {
    return <p role="status" className="mt-2 text-sm text-green-700">{t('reviewReport.sent')}</p>;
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => (isAuthenticated ? setOpen(true) : navigate('/login', { state: { from: returnTo } }))}
        className="mt-2 text-xs text-gray-500 hover:text-red-600 hover:underline"
      >
        🚩 {t('reviewReport.button')}
      </button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        mutation.mutate();
      }}
      className="mt-3 bg-gray-50 border rounded-md p-3 space-y-2"
    >
      <label className="block text-sm font-medium">
        {t('reviewReport.title')}
        <select
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="mt-1 w-full px-3 py-2 border rounded-md text-sm font-normal bg-white"
        >
          {REASONS.map((value) => (
            <option key={value} value={value}>{t(`reviewReport.reasons.${value}`)}</option>
          ))}
        </select>
      </label>
      <textarea
        value={details}
        onChange={(e) => setDetails(e.target.value)}
        placeholder={t('report.details')}
        maxLength={500}
        rows={2}
        className="w-full px-3 py-2 border rounded-md text-sm"
      />
      {mutation.isError && (
        <p role="alert" className="text-sm text-red-600">{t(actionErrorKey(mutation.error))}</p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={mutation.isPending}
          className="px-4 py-2 bg-red-600 text-white rounded-md text-sm hover:bg-red-700 disabled:opacity-50"
        >
          {mutation.isPending ? t('auth.pleaseWait') : t('report.submit')}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            mutation.reset();
          }}
          className="px-4 py-2 bg-gray-200 text-gray-700 rounded-md text-sm hover:bg-gray-300"
        >
          {t('reviewReport.cancel')}
        </button>
      </div>
    </form>
  );
}
