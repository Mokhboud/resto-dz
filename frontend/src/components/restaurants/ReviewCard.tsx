import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import apiClient from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import { actionErrorKey } from '../../utils/actionErrors';
import { dateLocale } from '../../utils/localize';
import ReviewReport from './ReviewReport';

interface Props {
  review: any;
  restaurantId: string;
  /** The restaurant's owner: the only one who can reply */
  ownerId?: string | null;
  /** Where to come back after signing in */
  returnTo: string;
}

const STAFF = ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'];

/** One review, with the owner's reply. The author can change or delete it, the owner can answer it. */
export default function ReviewCard({ review, restaurantId, ownerId, returnTo }: Props) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const isAuthor = !!user && user.id === review.reviewer_id;
  const isOwner = !!user && !!ownerId && user.id === ownerId;
  const isStaff = user?.roles?.some((role: string) => STAFF.includes(role)) ?? false;

  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState(Math.round(Number(review.overall_rating)) || 5);
  const [comment, setComment] = useState(review.comment || '');
  const [replying, setReplying] = useState(false);
  const [replyText, setReplyText] = useState(review.reply || '');

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['restaurant-reviews', restaurantId] });
    queryClient.invalidateQueries({ queryKey: ['restaurant', restaurantId] });
  };
  const onError = (err: any) => alert(t(actionErrorKey(err)));

  const saveReview = useMutation({
    mutationFn: () => apiClient.put(`/reviews/${review.id}`, { rating, comment: comment.trim() }),
    onSuccess: () => {
      setEditing(false);
      refresh();
    },
    onError,
  });
  const deleteReview = useMutation({
    mutationFn: () => apiClient.delete(`/reviews/${review.id}`),
    onSuccess: refresh,
    onError,
  });
  const saveReply = useMutation({
    mutationFn: () =>
      review.reply_id
        ? apiClient.put(`/review-responses/${review.reply_id}`, { response: replyText.trim() })
        : apiClient.post(`/reviews/${review.id}/response`, { response: replyText.trim() }),
    onSuccess: () => {
      setReplying(false);
      refresh();
    },
    onError,
  });
  const deleteReply = useMutation({
    mutationFn: () => apiClient.delete(`/review-responses/${review.reply_id}`),
    onSuccess: () => {
      setReplyText('');
      refresh();
    },
    onError,
  });

  const date = (value: string) => new Date(value).toLocaleDateString(dateLocale(i18n.language));
  const smallButton = 'text-xs text-gray-500 hover:text-orange-700 hover:underline disabled:opacity-50';

  return (
    <div className="border-b pb-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <bdi className="font-semibold">
            {review.reviewer_first_name} {review.reviewer_last_name}
          </bdi>
          {isAuthor && <span className="text-xs bg-orange-100 text-orange-800 rounded px-1.5 py-0.5">{t('reviews.yours')}</span>}
          {!editing && (
            <span dir="ltr" className="text-yellow-500">⭐ {parseFloat(review.overall_rating || '0').toFixed(1)}</span>
          )}
        </div>
        <span className="text-sm text-gray-500 whitespace-nowrap">{date(review.created_at)}</span>
      </div>

      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveReview.mutate();
          }}
          className="mt-3 space-y-2"
        >
          <select
            value={rating}
            onChange={(e) => setRating(parseInt(e.target.value))}
            aria-label={t('feedback.rating')}
            className="w-full sm:w-40 px-3 py-2 border rounded-md"
          >
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>{n} ⭐</option>
            ))}
          </select>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            maxLength={2000}
            dir="auto"
            aria-label={t('reviews.comment')}
            className="w-full px-3 py-2 border rounded-md"
          />
          <div className="flex gap-2">
            <button type="submit" disabled={saveReview.isPending} className="px-4 py-1.5 bg-orange-600 text-white rounded-md text-sm hover:bg-orange-700 disabled:opacity-50">
              {saveReview.isPending ? t('auth.pleaseWait') : t('reviews.save')}
            </button>
            <button type="button" onClick={() => setEditing(false)} className="px-4 py-1.5 border rounded-md text-sm">
              {t('reviewReport.cancel')}
            </button>
          </div>
        </form>
      ) : (
        review.comment && <p dir="auto" className="mt-2 text-gray-700 whitespace-pre-line break-words">{review.comment}</p>
      )}

      {/* The owner's answer */}
      {review.reply && !replying && (
        <div className="mt-3 ms-4 border-s-4 border-orange-300 bg-orange-50 rounded-e-md px-3 py-2">
          <p className="text-sm font-semibold text-orange-800">
            💬 {t('reply.title')}
            <span className="font-normal text-gray-500 ms-2">{date(review.reply_at)}</span>
          </p>
          <p dir="auto" className="mt-1 text-sm text-gray-700 whitespace-pre-line break-words">{review.reply}</p>
          {(isOwner || isStaff) && (
            <div className="mt-1 flex gap-3">
              {isOwner && (
                <button type="button" onClick={() => setReplying(true)} className={smallButton}>
                  ✏️ {t('reviews.edit')}
                </button>
              )}
              <button
                type="button"
                disabled={deleteReply.isPending}
                onClick={() => window.confirm(t('reply.confirmDelete')) && deleteReply.mutate()}
                className={smallButton}
              >
                🗑️ {t('reviews.delete')}
              </button>
            </div>
          )}
        </div>
      )}

      {replying && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveReply.mutate();
          }}
          className="mt-3 ms-4 space-y-2"
        >
          <label className="block text-sm font-medium">
            {t('reply.title')}
            <textarea
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              rows={3}
              maxLength={2000}
              required
              dir="auto"
              placeholder={t('reply.placeholder')}
              className="mt-1 w-full px-3 py-2 border rounded-md font-normal"
            />
          </label>
          <div className="flex gap-2">
            <button type="submit" disabled={saveReply.isPending || !replyText.trim()} className="px-4 py-1.5 bg-orange-600 text-white rounded-md text-sm hover:bg-orange-700 disabled:opacity-50">
              {saveReply.isPending ? t('auth.pleaseWait') : t('reply.publish')}
            </button>
            <button type="button" onClick={() => setReplying(false)} className="px-4 py-1.5 border rounded-md text-sm">
              {t('reviewReport.cancel')}
            </button>
          </div>
        </form>
      )}

      {/* Actions */}
      {!editing && !replying && (
        <div className="mt-2 flex flex-wrap items-center gap-4">
          {isAuthor && (
            <>
              <button type="button" onClick={() => setEditing(true)} className={smallButton}>
                ✏️ {t('reviews.edit')}
              </button>
              <button
                type="button"
                disabled={deleteReview.isPending}
                onClick={() => window.confirm(t('reviews.confirmDelete')) && deleteReview.mutate()}
                className={smallButton}
              >
                🗑️ {t('reviews.delete')}
              </button>
            </>
          )}
          {isOwner && !review.reply && (
            <button type="button" onClick={() => setReplying(true)} className="text-sm font-semibold text-orange-700 hover:underline">
              💬 {t('reply.button')}
            </button>
          )}
          {!isAuthor && <ReviewReport reviewId={review.id} returnTo={returnTo} />}
        </div>
      )}
    </div>
  );
}
