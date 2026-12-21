import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import apiClient from '../../api/client';
import { actionErrorKey } from '../../utils/actionErrors';
import { shrinkPhoto } from '../../utils/shrinkPhoto';

/** For a button elsewhere on the page that opens the choice of a photo */
export const PHOTO_INPUT_ID = 'photo-file';

interface PhotoUploadProps {
  restaurantId: string;
  /** Photos from the owner or an admin are shown at once, others are checked first */
  isOwner: boolean;
  onUploaded?: () => void;
}

export default function PhotoUpload({ restaurantId, isOwner, onUploaded }: PhotoUploadProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  // A new key empties the file input
  const [inputKey, setInputKey] = useState(0);
  const [preparing, setPreparing] = useState(false);
  const [caption, setCaption] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  const uploadMutation = useMutation({
    mutationFn: async (formData: FormData) => {
      const response = await apiClient.post(`/restaurants/${restaurantId}/photos`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return response.data;
    },
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ['restaurant', restaurantId] });
      queryClient.invalidateQueries({ queryKey: ['restaurant-photos', restaurantId] });
      setSelectedFile(null);
      setPreview(null);
      setCaption('');
      setInputKey((key) => key + 1);
      setSuccess(response.data.status === 'ACTIVE' ? 'photos.uploaded' : 'photos.sent');
      onUploaded?.();
    },
    onError: (err: any) => {
      setError(actionErrorKey(err));
    },
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const original = e.target.files?.[0];
    if (!original) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(original.type)) {
      setError('photos.invalidType');
      setSelectedFile(null);
      setPreview(null);
      return;
    }
    setPreparing(true);
    const file = await shrinkPhoto(original);
    setPreparing(false);
    if (file.size > 5 * 1024 * 1024) {
      setError('photos.tooLarge');
      setSelectedFile(null);
      setPreview(null);
      return;
    }

    setError('');
    setSuccess('');
    setSelectedFile(file);

    // Create preview
    const reader = new FileReader();
    reader.onloadend = () => setPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const handleUpload = () => {
    if (!selectedFile) return;
    setError('');
    const formData = new FormData();
    formData.append('photo', selectedFile);
    if (caption) formData.append('caption', caption);
    uploadMutation.mutate(formData);
  };

  return (
    <div className="bg-white border rounded-lg p-6">
      <h3 className="font-bold text-lg mb-2">📸 {t('photos.add')}</h3>
      <p className="text-xs text-gray-500 mb-4">
        {t(isOwner ? 'photos.addIntro' : 'photos.visitorIntro')}
      </p>

      {error && (
        <div className="bg-red-50 text-red-600 p-3 rounded-md mb-4 text-sm">{t(error)}</div>
      )}
      {success && (
        <div className="bg-green-50 text-green-600 p-3 rounded-md mb-4 text-sm">{t(success)}</div>
      )}

      <div className="space-y-4">
        {/* Preview */}
        {preview && (
          <div className="relative">
            <img
              src={preview}
              alt={t('photos.preview')}
              className="w-full max-h-64 object-cover rounded-md border"
            />
            <button
              type="button"
              onClick={() => {
                setSelectedFile(null);
                setPreview(null);
                setInputKey((key) => key + 1);
              }}
              className="absolute top-2 end-2 bg-red-600 text-white rounded-full w-8 h-8 flex items-center justify-center hover:bg-red-700"
            >
              ×
            </button>
          </div>
        )}

        {/* Without "capture", phones offer both the camera and the gallery */}
        <div>
          <label htmlFor={PHOTO_INPUT_ID} className="block text-sm font-medium mb-2">
            {preview ? t('photos.change') : t('photos.choose')}
          </label>
          <input
            key={inputKey}
            id={PHOTO_INPUT_ID}
            type="file"
            disabled={preparing || uploadMutation.isPending}
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleFileChange}
            className="w-full text-sm border rounded-md p-2 file:me-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:bg-orange-50 file:text-orange-700 hover:file:bg-orange-100"
          />
          <p className="text-xs text-gray-400 mt-1">
            📱 {t('photos.hint')}
          </p>
        </div>

        {/* Caption */}
        <div>
          <label className="block text-sm font-medium mb-2">{t('photos.caption')}</label>
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder={t('photos.captionExample')}
            className="w-full px-3 py-2 border rounded-md text-sm"
          />
        </div>

        <button
          onClick={handleUpload}
          disabled={!selectedFile || preparing || uploadMutation.isPending}
          className="w-full px-4 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold"
        >
          {preparing ? t('common.loading') : uploadMutation.isPending ? t('photos.uploading') : t('photos.upload')}
        </button>
      </div>
    </div>
  );
}