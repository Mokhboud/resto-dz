import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { apiClient } from '../../api/client';
import { actionErrorKey } from '../../utils/actionErrors';
import { menuName, pageAfterEdit, restaurantName } from '../../utils/localize';

type Save = { method: 'post' | 'put' | 'delete'; url: string; data?: object };

const INPUT = 'block w-full mt-1 px-3 py-2 border rounded-md font-normal';
const LINK = 'text-sm text-orange-600 hover:underline';
const DELETE_LINK = 'text-sm text-red-600 hover:underline disabled:opacity-50';
const FLAGS = ['is_popular', 'is_spicy', 'is_vegetarian'] as const;

/** "1 200" and "350,50" are accepted. Returns undefined when the text is not a price. */
const toPrice = (value: string): number | null | undefined => {
  const text = value.replace(/\s/g, '').replace(',', '.');
  if (!text) return null;
  return /^\d{1,7}(\.\d{1,2})?$/.test(text) ? Number(text) : undefined;
};

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

function ErrorBox({ text }: { text: string }) {
  return text ? (
    <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-md text-sm">{text}</div>
  ) : null;
}

function FormButtons({ pending, onCancel }: { pending: boolean; onCancel: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-3">
      <button
        type="submit"
        disabled={pending}
        className="px-5 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 disabled:opacity-50 font-semibold"
      >
        {pending ? t('form.saving') : t('menu.save')}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="px-5 py-2 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
      >
        {t('form.cancel')}
      </button>
    </div>
  );
}

interface FormProps {
  initial?: any;
  pending: boolean;
  error: string;
  onSave: (data: object) => void;
  onCancel: () => void;
}

function SectionForm({ initial, pending, error, onSave, onCancel }: FormProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial?.name ?? '');
  const [nameAr, setNameAr] = useState(initial?.name_ar ?? '');
  const [invalid, setInvalid] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const tooShort = name.trim().length < 2;
    setInvalid(tooShort);
    if (!tooShort) onSave({ name: name.trim(), name_ar: nameAr.trim() || null });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="bg-orange-50 rounded-lg p-4 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label={`${t('menu.sectionName')} *`}>
          <input
            autoFocus
            name="name"
            dir="auto"
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={INPUT}
          />
        </Field>
        <Field label={t('menu.nameAr')}>
          <input
            name="name_ar"
            dir="rtl"
            maxLength={100}
            value={nameAr}
            onChange={(e) => setNameAr(e.target.value)}
            className={INPUT}
          />
        </Field>
      </div>
      <ErrorBox text={invalid ? t('menu.sectionNameRequired') : error} />
      <FormButtons pending={pending} onCancel={onCancel} />
    </form>
  );
}

function DishForm({ initial, pending, error, onSave, onCancel }: FormProps) {
  const { t } = useTranslation();
  const [form, setForm] = useState({
    name: initial?.name ?? '',
    name_ar: initial?.name_ar ?? '',
    description: initial?.description ?? '',
    price: initial?.price == null ? '' : String(parseFloat(initial.price)),
    is_popular: !!initial?.is_popular,
    is_spicy: !!initial?.is_spicy,
    is_vegetarian: !!initial?.is_vegetarian,
    is_available: initial?.is_available ?? true,
  });
  const [formError, setFormError] = useState('');
  const set = (values: Partial<typeof form>) => setForm((current) => ({ ...current, ...values }));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const price = toPrice(form.price);
    const problem = !form.name.trim()
      ? 'menu.dishNameRequired'
      : price === undefined
        ? 'menu.invalidPrice'
        : '';
    setFormError(problem);
    if (problem) return;
    onSave({
      ...form,
      name: form.name.trim(),
      name_ar: form.name_ar.trim() || null,
      description: form.description.trim() || null,
      price,
    });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="bg-orange-50 rounded-lg p-4 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label={`${t('menu.dishName')} *`}>
          <input
            autoFocus
            name="name"
            dir="auto"
            maxLength={200}
            value={form.name}
            onChange={(e) => set({ name: e.target.value })}
            className={INPUT}
          />
        </Field>
        <Field label={t('menu.nameAr')}>
          <input
            name="name_ar"
            dir="rtl"
            maxLength={200}
            value={form.name_ar}
            onChange={(e) => set({ name_ar: e.target.value })}
            className={INPUT}
          />
        </Field>
      </div>
      <Field label={t('menu.description')}>
        <input
          name="description"
          dir="auto"
          maxLength={1000}
          value={form.description}
          onChange={(e) => set({ description: e.target.value })}
          className={INPUT}
        />
      </Field>
      <Field label={t('menu.price')}>
        <input
          name="price"
          dir="ltr"
          inputMode="decimal"
          value={form.price}
          onChange={(e) => set({ price: e.target.value })}
          placeholder="800"
          className={`${INPUT} sm:w-40`}
        />
      </Field>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        {FLAGS.map((flag) => (
          <label key={flag} className="flex items-center gap-2">
            <input type="checkbox" checked={form[flag]} onChange={(e) => set({ [flag]: e.target.checked })} />
            {t(`menu.${flag}`)}
          </label>
        ))}
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={!form.is_available}
            onChange={(e) => set({ is_available: !e.target.checked })}
          />
          {t('menu.hide')}
        </label>
      </div>
      <ErrorBox text={formError ? t(formError) : error} />
      <FormButtons pending={pending} onCancel={onCancel} />
    </form>
  );
}

export default function EditMenuPage() {
  const { id } = useParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  // The form that is open: "section:new", "section:<id>", "dish:new:<section id>" or "dish:<id>"
  const [openForm, setOpenForm] = useState('');

  const { data: restaurant, isLoading } = useQuery({
    queryKey: ['restaurant-menu-owner', id],
    queryFn: async () => (await apiClient.get(`/owner/restaurants/${id}`)).data.data,
    enabled: !!id,
  });
  const { data: menu, error: menuError } = useQuery<any[]>({
    queryKey: ['restaurant-menu-edit', id],
    queryFn: async () => (await apiClient.get(`/owner/restaurants/${id}/menu`)).data.data,
    enabled: !!id,
  });

  // The same scope runs changes one after the other, so quick clicks are saved in the right order
  const scope = { id: `menu-${id}` };
  const moveMutation = useMutation({
    scope,
    mutationFn: (order: { ids: string[]; category_id?: string }) =>
      apiClient.put(`/owner/restaurants/${id}/menu/order`, order),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['restaurant-menu', id] }),
    // Show the saved order again
    onError: () => queryClient.invalidateQueries({ queryKey: ['restaurant-menu-edit', id] }),
  });

  const saveMutation = useMutation({
    scope,
    mutationFn: ({ method, url, data }: Save) => apiClient.request({ method, url, data }),
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ['restaurant-menu', id] });
      // Wait for the new list, so the form does not close on the old one
      await queryClient.invalidateQueries({ queryKey: ['restaurant-menu-edit', id] });
      setOpenForm('');
    },
  });

  const open = (form: string) => {
    saveMutation.reset();
    moveMutation.reset();
    setOpenForm(form);
  };
  const remove = (url: string, question: string) => {
    if (!window.confirm(question)) return;
    setOpenForm('');
    moveMutation.reset();
    saveMutation.mutate({ method: 'delete', url });
  };

  /** Moves a section, or a dish inside its section, one place up (-1) or down (1) */
  const move = (list: any[], index: number, step: -1 | 1, section?: any) => {
    const moved = [...list];
    [moved[index], moved[index + step]] = [moved[index + step], moved[index]];
    if (!openForm) saveMutation.reset();
    // Show the new order at once, without loading the menu again
    queryClient.setQueryData<any[]>(['restaurant-menu-edit', id], (current) =>
      section ? current?.map((s) => (s.id === section.id ? { ...s, items: moved } : s)) : moved
    );
    moveMutation.mutate({ ids: moved.map((x) => x.id), category_id: section?.id });
  };
  const renderArrows = (list: any[], index: number, name: string, section?: any) =>
    list.length > 1 && (
      <span className="flex gap-1">
        {([-1, 1] as const).map((step) => {
          const label = t(step < 0 ? 'menu.moveUp' : 'menu.moveDown', { name });
          return (
            <button
              key={step}
              type="button"
              aria-label={label}
              title={label}
              disabled={!list[index + step] || saveMutation.isPending}
              onClick={() => move(list, index, step, section)}
              className="w-9 h-9 rounded-md bg-gray-100 text-gray-700 hover:bg-gray-200 disabled:opacity-30"
            >
              {step < 0 ? '↑' : '↓'}
            </button>
          );
        })}
      </span>
    );

  const error = saveMutation.isError ? t(actionErrorKey(saveMutation.error)) : '';
  const formProps = (method: 'post' | 'put', url: string, extra?: object): FormProps => ({
    pending: saveMutation.isPending,
    error,
    onSave: (data) => saveMutation.mutate({ method, url, data: { ...data, ...extra } }),
    onCancel: () => open(''),
  });

  if (isLoading) {
    return <div className="text-center py-12">{t('common.loading')}</div>;
  }
  if (!restaurant) {
    return <div className="text-center py-12">{t('details.unavailable')}</div>;
  }

  const renderSectionTitle = (section: any, index: number) => {
    if (openForm === `section:${section.id}`) {
      return <SectionForm initial={section} {...formProps('put', `/menu/categories/${section.id}`)} />;
    }
    const name = menuName(section, i18n.language);
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        <h2 className="font-bold text-lg text-orange-700 break-words min-w-0" dir="auto">{name}</h2>
        <div className="flex items-center gap-4">
          {renderArrows(menu!, index, name)}
          <button type="button" className={LINK} onClick={() => open(`section:${section.id}`)}>
            {t('menu.edit')}
          </button>
          <button
            type="button"
            className={DELETE_LINK}
            disabled={saveMutation.isPending}
            onClick={() =>
              remove(`/menu/categories/${section.id}`, t('menu.deleteSection', { name, n: section.items.length }))
            }
          >
            {t('menu.delete')}
          </button>
        </div>
      </div>
    );
  };

  const renderDish = (dish: any, index: number, section: any) => {
    if (openForm === `dish:${dish.id}`) {
      return <DishForm initial={dish} {...formProps('put', `/menu/items/${dish.id}`)} />;
    }
    const name = menuName(dish, i18n.language);
    return (
      <>
        <div className={`flex items-start justify-between gap-4 ${dish.is_available ? '' : 'opacity-50'}`}>
          <div className="min-w-0 break-words">
            <bdi className="font-medium">{name}</bdi>{' '}
            {dish.is_popular && '⭐'} {dish.is_spicy && '🌶️'} {dish.is_vegetarian && '🌱'}
            {!dish.is_available && <span className="text-xs ms-2">({t('menu.hidden')})</span>}
            {dish.description && (
              <p className="text-sm text-gray-500" dir="auto">{dish.description}</p>
            )}
          </div>
          {dish.price != null && (
            <span className="font-bold text-green-700 whitespace-nowrap">
              {parseFloat(dish.price)} {t('menu.currency')}
            </span>
          )}
        </div>
        <div className="flex items-center gap-4 mt-1">
          {renderArrows(section.items, index, name, section)}
          <button type="button" className={LINK} onClick={() => open(`dish:${dish.id}`)}>
            {t('menu.edit')}
          </button>
          <button
            type="button"
            className={DELETE_LINK}
            disabled={saveMutation.isPending}
            onClick={() => remove(`/menu/items/${dish.id}`, t('menu.deleteDish', { name }))}
          >
            {t('menu.delete')}
          </button>
        </div>
      </>
    );
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-2">🍽️ {t('menu.title')}</h1>
      <p className="text-gray-500 mb-2" dir="auto">{restaurantName(restaurant, i18n.language)}</p>
      <p className="text-sm text-gray-500 mb-6">{t('menu.editIntro')}</p>

      <div className="space-y-6">
        {menuError && <ErrorBox text={t(actionErrorKey(menuError))} />}
        {!openForm && error && <ErrorBox text={error} />}
        {moveMutation.isError && <ErrorBox text={t(actionErrorKey(moveMutation.error))} />}

        {menu?.map((section, index) => (
          <section key={section.id} className="bg-white border rounded-lg p-4 sm:p-6">
            {renderSectionTitle(section, index)}
            <div className="divide-y">
              {section.items.map((dish: any, i: number) => (
                <div key={dish.id} className="py-3">{renderDish(dish, i, section)}</div>
              ))}
            </div>
            <div className="pt-3">
              {openForm === `dish:new:${section.id}` ? (
                <DishForm {...formProps('post', `/restaurants/${id}/menu/items`, { category_id: section.id })} />
              ) : (
                <button
                  type="button"
                  onClick={() => open(`dish:new:${section.id}`)}
                  className="px-4 py-2 bg-blue-50 text-blue-600 rounded-md hover:bg-blue-100 text-sm"
                >
                  + {t('menu.addDish')}
                </button>
              )}
            </div>
          </section>
        ))}

        {openForm === 'section:new' && (
          <SectionForm {...formProps('post', `/restaurants/${id}/menu/categories`)} />
        )}
        {menu && openForm !== 'section:new' && (
          <button
            type="button"
            onClick={() => open('section:new')}
            className="w-full px-4 py-3 bg-white border rounded-lg text-orange-600 hover:bg-orange-50 font-semibold"
          >
            + {t('menu.addSection')}
          </button>
        )}

        <Link
          to={pageAfterEdit(restaurant)}
          className="inline-block px-6 py-3 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
        >
          {t(restaurant.status === 'ACTIVE' ? 'hours.back' : 'nav.ownerDashboard')}
        </Link>
      </div>
    </div>
  );
}
