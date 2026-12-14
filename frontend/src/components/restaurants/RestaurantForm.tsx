import { useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { restaurantsApi } from '../../api/restaurants';
import { localName } from '../../utils/localize';

const EMPTY = {
  name: '',
  description: '',
  phone: '',
  secondary_phone: '',
  email: '',
  website: '',
  address: '',
  wilaya_id: '',
  latitude: '',
  longitude: '',
  price_level: '',
};

export type RestaurantFormValues = typeof EMPTY;

/** Form values from a restaurant returned by the API */
export const toFormValues = (restaurant: any): RestaurantFormValues =>
  Object.fromEntries(
    Object.keys(EMPTY).map((key) => [key, restaurant[key] == null ? '' : String(restaurant[key])])
  ) as RestaurantFormValues;

/** "36,75" and "36.75" are both accepted. Returns null when the value is not a number in range. */
const toCoordinate = (value: string, max: number): number | null => {
  const text = value.trim().replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const number = Number(text);
  return Math.abs(number) <= max ? number : null;
};

interface Props {
  initialValues?: RestaurantFormValues;
  /** Error or confirmation from the page that saves the form */
  error: string;
  success: string;
  pending: boolean;
  submitLabel: string;
  pendingLabel: string;
  /** Receives the filled fields; emptied fields are null */
  onSubmit: (data: Record<string, string | number | null>) => void;
  children?: ReactNode;
}

export default function RestaurantForm({
  initialValues = EMPTY,
  error,
  success,
  pending,
  submitLabel,
  pendingLabel,
  onSubmit,
  children,
}: Props) {
  const { t, i18n } = useTranslation();
  const [form, setForm] = useState(initialValues);
  const [formError, setFormError] = useState('');

  const { data: wilayasData } = useQuery({
    queryKey: ['wilayas'],
    queryFn: restaurantsApi.getWilayas,
  });
  const wilayas = wilayasData?.data || [];

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      setFormError('location.unsupported');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setFormError('');
        setForm((current) => ({
          ...current,
          latitude: coords.latitude.toFixed(6),
          longitude: coords.longitude.toFixed(6),
        }));
      },
      () => setFormError('form.locationFailed'),
      { timeout: 10000 }
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (form.name.trim().length < 2 || !form.wilaya_id) {
      setFormError('form.required');
      return;
    }

    const orNull = (value: string) => value.trim() || null;
    const data: Record<string, string | number | null> = {
      name: form.name.trim(),
      description: orNull(form.description),
      phone: orNull(form.phone),
      secondary_phone: orNull(form.secondary_phone),
      email: orNull(form.email),
      website: orNull(form.website),
      address: orNull(form.address),
      wilaya_id: Number(form.wilaya_id),
      price_level: form.price_level ? Number(form.price_level) : null,
    };

    if (form.latitude.trim() || form.longitude.trim()) {
      const latitude = toCoordinate(form.latitude, 90);
      const longitude = toCoordinate(form.longitude, 180);
      if (latitude === null || longitude === null) {
        setFormError('form.invalidPosition');
        return;
      }
      data.latitude = latitude;
      data.longitude = longitude;
    }

    onSubmit(data);
  };

  const field = (
    name: keyof RestaurantFormValues,
    label: string,
    options: { type?: string; placeholder?: string; ltr?: boolean; required?: boolean } = {}
  ) => (
    <div>
      <label htmlFor={`restaurant-${name}`} className="block text-sm font-medium mb-1">
        {label}
        {options.required && ' *'}
      </label>
      <input
        id={`restaurant-${name}`}
        type={options.type ?? 'text'}
        name={name}
        value={form[name]}
        onChange={handleChange}
        required={options.required}
        placeholder={options.placeholder}
        dir={options.ltr ? 'ltr' : 'auto'}
        className="w-full px-3 py-2 border rounded-md"
      />
    </div>
  );

  const message = formError ? t(formError) : error;

  return (
    <form onSubmit={handleSubmit} className="bg-white border rounded-lg p-4 sm:p-6 space-y-4">
      <h2 className="text-lg font-bold border-b pb-2">{t('form.basic')}</h2>

      {field('name', t('form.name'), { required: true, placeholder: t('form.nameExample') })}

      <div>
        <label htmlFor="restaurant-description" className="block text-sm font-medium mb-1">
          {t('form.description')}
        </label>
        <textarea
          id="restaurant-description"
          name="description"
          value={form.description}
          onChange={handleChange}
          rows={3}
          dir="auto"
          placeholder={t('form.descriptionHint')}
          className="w-full px-3 py-2 border rounded-md"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {field('phone', t('profile.phone'), { type: 'tel', placeholder: '021XXXXXX', ltr: true })}
        {field('secondary_phone', t('form.secondaryPhone'), { type: 'tel', placeholder: '05XXXXXXXX', ltr: true })}
        {field('email', t('auth.email'), { type: 'email', placeholder: 'contact@restaurant.dz', ltr: true })}
        {field('website', t('details.website'), { placeholder: 'www.restaurant.dz', ltr: true })}
      </div>

      <h2 className="text-lg font-bold border-b pb-2 pt-4">{t('form.location')}</h2>

      {field('address', t('form.address'), { placeholder: t('form.addressHint') })}

      <div>
        <label htmlFor="restaurant-wilaya" className="block text-sm font-medium mb-1">
          {t('list.wilaya')} *
        </label>
        <select
          id="restaurant-wilaya"
          name="wilaya_id"
          value={form.wilaya_id}
          onChange={handleChange}
          required
          className="w-full px-3 py-2 border rounded-md bg-white"
        >
          <option value="">{t('form.chooseWilaya')}</option>
          {wilayas.map((w: any) => (
            <option key={w.id} value={w.id}>
              {w.code} - {localName(w, i18n.language)}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {field('latitude', t('form.latitude'), { placeholder: '36.7538', ltr: true })}
        {field('longitude', t('form.longitude'), { placeholder: '3.0588', ltr: true })}
      </div>

      <div>
        <button
          type="button"
          onClick={handleUseLocation}
          className="px-4 py-2 bg-blue-50 text-blue-600 rounded-md hover:bg-blue-100 text-sm"
        >
          📍 {t('form.useLocation')}
        </button>
        <p className="text-xs text-gray-500 mt-1">{t('form.useLocationHint')}</p>
      </div>

      <h2 className="text-lg font-bold border-b pb-2 pt-4">{t('form.details')}</h2>

      <div>
        <label htmlFor="restaurant-price" className="block text-sm font-medium mb-1">
          {t('form.price')}
        </label>
        <select
          id="restaurant-price"
          name="price_level"
          value={form.price_level}
          onChange={handleChange}
          className="w-full px-3 py-2 border rounded-md bg-white"
        >
          <option value="">{t('form.priceUnknown')}</option>
          {[1, 2, 3, 4].map((level) => (
            <option key={level} value={level}>
              {t(`form.price${level}`)} ({'$'.repeat(level)})
            </option>
          ))}
        </select>
      </div>

      {message && (
        <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-md text-sm">{message}</div>
      )}
      {success && !message && (
        <div role="status" className="bg-green-50 text-green-600 p-3 rounded-md text-sm">{success}</div>
      )}

      <div className="pt-4 flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={pending || !!success}
          className="flex-1 px-6 py-3 bg-orange-600 text-white rounded-md hover:bg-orange-700 disabled:opacity-50 font-semibold"
        >
          {pending ? pendingLabel : submitLabel}
        </button>
        {children}
      </div>
    </form>
  );
}
