import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import apiClient from '../../api/client';
import { sizedPhoto } from '../../utils/photoSizes';

interface PhotoGalleryProps {
  restaurantId: string;
  isOwner?: boolean;
}

export default function PhotoGallery({ restaurantId, isOwner = false }: PhotoGalleryProps) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const [broken, setBroken] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['restaurant-photos', restaurantId],
    queryFn: async () => {
      const response = await apiClient.get(`/restaurants/${restaurantId}/photos`);
      return response.data;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (photoId: string) => {
      const response = await apiClient.delete(`/restaurant-photos/${photoId}`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['restaurant-photos', restaurantId] });
      // The cover is shown at the top of the page
      queryClient.invalidateQueries({ queryKey: ['restaurant', restaurantId] });
    },
  });

  const setCoverMutation = useMutation({
    mutationFn: async (photoId: string) => {
      const response = await apiClient.put(`/restaurants/${restaurantId}/photos/${photoId}/cover`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['restaurant-photos', restaurantId] });
      // The cover is shown at the top of the page
      queryClient.invalidateQueries({ queryKey: ['restaurant', restaurantId] });
    },
  });

  // A photo that does not load is hidden, except for the owner, who can delete it
  const photos = (data?.data || []).filter((photo: any) => isOwner || !broken.includes(photo.id));
  const viewable = photos.filter((photo: any) => !broken.includes(photo.id));

  if (isLoading) {
    return <div className="text-center py-6 text-gray-500">{t('common.loading')}</div>;
  }

  if (photos.length === 0) {
    return (
      <div className="text-center py-6 text-gray-400">
        📷 {t('photos.empty')}
      </div>
    );
  }

  return (
    <>
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      {photos.map((photo: any) => (
        <div key={photo.id} className="relative bg-gray-100 rounded-lg overflow-hidden aspect-square">
          {broken.includes(photo.id) ? (
            <div className="w-full h-full flex items-center justify-center p-4 text-center text-sm text-gray-500">
              {t('photos.broken')}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setOpenId(photo.id)}
              aria-label={`${t('photos.enlarge')} ${photo.caption || ''}`.trim()}
              className="block w-full h-full cursor-zoom-in"
            >
              <img
                src={photo.thumbnail_url || photo.url}
                alt={photo.caption || t('photos.alt')}
                loading="lazy"
                decoding="async"
                onError={() => setBroken((current) => [...current, photo.id])}
                className="w-full h-full object-cover"
              />
            </button>
          )}

          {photo.is_cover && (
            <div className="absolute top-2 start-2 bg-orange-600 text-white text-xs px-2 py-1 rounded-full">
              ★ {t('photos.cover')}
            </div>
          )}

          {photo.caption && (
            <div className="pointer-events-none absolute bottom-2 left-2 right-2 bg-black/60 text-white text-xs px-2 py-1 rounded">
              {photo.caption}
            </div>
          )}

          {isOwner && (
            <div className="absolute top-2 end-2 flex gap-1">
              {!photo.is_cover && (
                <button
                  onClick={() => setCoverMutation.mutate(photo.id)}
                  className="bg-white text-orange-600 text-sm px-2.5 py-1.5 rounded-full shadow hover:bg-orange-50"
                  title={t('photos.setCover')}
                  aria-label={t('photos.setCover')}
                >
                  ⭐
                </button>
              )}
              <button
                onClick={() => {
                  if (confirm(t('photos.confirmDelete'))) {
                    deleteMutation.mutate(photo.id);
                  }
                }}
                className="bg-red-600 text-white text-sm px-2.5 py-1.5 rounded-full shadow hover:bg-red-700"
                title={t('photos.delete')}
                aria-label={t('photos.delete')}
              >
                🗑️
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
    {openId && <PhotoViewer photos={viewable} openId={openId} onChange={setOpenId} />}
    </>
  );
}

interface PhotoViewerProps {
  photos: any[];
  openId: string;
  /** Called with the next photo to show, or null to close */
  onChange: (id: string | null) => void;
}

/** One photo on the whole screen. <dialog> keeps the focus inside and closes with Escape. */
function PhotoViewer({ photos, openId, onChange }: PhotoViewerProps) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const index = Math.max(0, photos.findIndex((photo) => photo.id === openId));
  const photo = photos[index];
  const go = (step: number) => onChange(photos[(index + step + photos.length) % photos.length].id);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  if (!photo) return null;

  const arrow = 'absolute top-1/2 -translate-y-1/2 bg-black/60 text-white text-3xl w-12 h-12 rounded-full hover:bg-black';

  return (
    <dialog
      ref={dialog}
      aria-label={t('restaurant.photos')}
      onClose={() => onChange(null)}
      onClick={(e) => {
        // Anywhere beside the photo and the buttons
        if (e.target === e.currentTarget) onChange(null);
      }}
      onKeyDown={(e) => {
        if (photos.length < 2) return;
        if (e.key === 'ArrowRight') go(1);
        if (e.key === 'ArrowLeft') go(-1);
      }}
      className="fixed inset-0 m-0 w-screen h-dvh max-w-none max-h-none bg-black/90 open:flex flex-col items-center justify-center p-4"
    >
      <img
        src={sizedPhoto(photo.url, 1600)}
        alt={photo.caption || t('photos.alt')}
        className="max-w-full max-h-[80dvh] object-contain"
      />
      {photo.caption && <p className="text-white mt-3 text-center" dir="auto">{photo.caption}</p>}
      <button
        type="button"
        onClick={() => onChange(null)}
        aria-label={t('photos.close')}
        className="absolute top-3 right-3 bg-black/60 text-white text-2xl w-12 h-12 rounded-full hover:bg-black"
      >
        ✕
      </button>
      {photos.length > 1 && (
        // Left is always the previous photo, also in Arabic, like the arrow keys
        <>
          <button type="button" onClick={() => go(-1)} aria-label={t('photos.previous')} className={`${arrow} left-3`}>
            ‹
          </button>
          <button type="button" onClick={() => go(1)} aria-label={t('photos.next')} className={`${arrow} right-3`}>
            ›
          </button>
          <p className="text-white/80 text-sm mt-2" dir="ltr">
            {index + 1} / {photos.length}
          </p>
        </>
      )}
    </dialog>
  );
}