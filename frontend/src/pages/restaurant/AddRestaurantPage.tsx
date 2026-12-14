import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import apiClient from '../../api/client';
import RestaurantForm from '../../components/restaurants/RestaurantForm';
import { actionErrorKey } from '../../utils/actionErrors';

export default function AddRestaurantPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();

  const createMutation = useMutation({
    mutationFn: async (data: Record<string, string | number | null>) => {
      // The server expects empty fields to be left out
      const filled = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== null));
      const response = await apiClient.post('/restaurants', filled);
      return response.data;
    },
    onSuccess: () => {
      setTimeout(() => navigate('/'), 4000);
    },
  });

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-2">🍽️ {t('form.addTitle')}</h1>
      <p className="text-gray-500 mb-8">{t('form.addIntro')}</p>

      <RestaurantForm
        error={createMutation.isError ? t(actionErrorKey(createMutation.error)) : ''}
        success={createMutation.isSuccess ? t('form.added') : ''}
        pending={createMutation.isPending}
        submitLabel={t('form.add')}
        pendingLabel={t('photos.uploading')}
        onSubmit={(data) => createMutation.mutate(data)}
      />
    </div>
  );
}
