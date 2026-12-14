import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import apiClient from '../../api/client';
import RestaurantForm, { toFormValues } from '../../components/restaurants/RestaurantForm';
import { actionErrorKey } from '../../utils/actionErrors';
import { pageAfterEdit } from '../../utils/localize';

export default function EditRestaurantPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  const { data: restaurantData, isLoading } = useQuery({
    queryKey: ['restaurant-edit', id],
    // Owner endpoint: also returns restaurants still PENDING approval, which
    // the public /restaurants/:id hides (so owners couldn't edit them)
    queryFn: async () => {
      const response = await apiClient.get(`/owner/restaurants/${id}`);
      return response.data;
    },
    enabled: !!id,
    // The form keeps what is typed, so always start from the saved values
    gcTime: 0,
  });
  const restaurant = restaurantData?.data;

  const updateMutation = useMutation({
    mutationFn: async (data: Record<string, string | number | null>) => {
      // An emptied field is sent as null so the server clears it
      // (leaving it out would keep the old value)
      const response = await apiClient.put(`/restaurants/${id}`, data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== 'restaurant-edit' });
      setTimeout(() => navigate(pageAfterEdit(restaurant)), 1500);
    },
  });

  if (isLoading) {
    return <div className="text-center py-12">{t('common.loading')}</div>;
  }

  if (!restaurant) {
    return <div className="text-center py-12">{t('details.unavailable')}</div>;
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-2">✏️ {t('details.edit')}</h1>
      <p className="text-gray-500 mb-8" dir="auto">{restaurant.name}</p>

      <RestaurantForm
        key={restaurant.id}
        initialValues={toFormValues(restaurant)}
        error={updateMutation.isError ? t(actionErrorKey(updateMutation.error)) : ''}
        success={updateMutation.isSuccess ? t('form.saved') : ''}
        pending={updateMutation.isPending}
        submitLabel={t('form.save')}
        pendingLabel={t('form.saving')}
        onSubmit={(data) => updateMutation.mutate(data)}
      >
        <button
          type="button"
          onClick={() => navigate(pageAfterEdit(restaurant))}
          className="px-6 py-3 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
        >
          {t('form.cancel')}
        </button>
      </RestaurantForm>
    </div>
  );
}
