import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import apiClient from '../../api/client';

interface PhotoGalleryProps {
  restaurantId: string;
  isOwner?: boolean;
}

export default function PhotoGallery({ restaurantId, isOwner = false }: PhotoGalleryProps) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();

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

  const photos = data?.data || [];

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
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      {photos.map((photo: any) => (
        <div key={photo.id} className="relative bg-gray-100 rounded-lg overflow-hidden aspect-square">
          <img
            src={photo.url}
            alt={photo.caption || t('photos.alt')}
            className="w-full h-full object-cover"
          />
          
          {photo.is_cover && (
            <div className="absolute top-2 start-2 bg-orange-600 text-white text-xs px-2 py-1 rounded-full">
              ★ {t('photos.cover')}
            </div>
          )}

          {photo.caption && (
            <div className="absolute bottom-2 left-2 right-2 bg-black/60 text-white text-xs px-2 py-1 rounded">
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
  );
}