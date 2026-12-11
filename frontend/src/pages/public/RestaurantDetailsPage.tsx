import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { restaurantsApi } from '../../api/restaurants';
import { useAuthStore } from '../../stores/authStore';
import PhotoGallery from '../../components/restaurants/PhotoGallery';
import PhotoUpload from '../../components/restaurants/PhotoUpload';
import { apiClient } from '../../api/client';
import MenuDisplay from '../../components/menu/MenuDisplay';

export default function RestaurantDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { isAuthenticated, user } = useAuthStore();
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [showClaimForm, setShowClaimForm] = useState(false);
  const [claimPhone, setClaimPhone] = useState('');
  const [claimNotes, setClaimNotes] = useState('');
  const [claimError, setClaimError] = useState('');
  const [claimSuccess, setClaimSuccess] = useState('');

  const [showReportForm, setShowReportForm] = useState(false);
  const [reportReason, setReportReason] = useState('WRONG_INFO');
  const [reportNotes, setReportNotes] = useState('');
  const [reportSuccess, setReportSuccess] = useState('');

  const reportMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiClient.post(`/restaurants/${id}/report`, data);
      return response.data;
    },
    onSuccess: () => {
      setReportSuccess('Thank you! Your report has been submitted.');
      setShowReportForm(false);
      setReportNotes('');
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Could not submit your report. Please try again.');
    },
  });

  const claimMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await apiClient.post(`/restaurants/${id}/claim`, data);
      return response.data;
    },
    onSuccess: () => {
      setClaimSuccess('Your claim request has been submitted. We will review it shortly.');
      setShowClaimForm(false);
      setClaimPhone('');
      setClaimNotes('');
      setClaimError('');
    },
    onError: (err: any) => {
      setClaimError(err.response?.data?.message || 'Claim submission failed');
    },
  });

  const { data: restaurantData, isLoading } = useQuery({
    queryKey: ['restaurant', id],
    queryFn: () => restaurantsApi.getRestaurantById(id!),
    enabled: !!id,
  });

  const { data: reviewsData } = useQuery({
    queryKey: ['restaurant-reviews', id],
    queryFn: () => restaurantsApi.getRestaurantReviews(id!),
    enabled: !!id,
  });

  const favoriteMutation = useMutation({
    mutationFn: () => restaurantsApi.addFavorite(id!),
    onSuccess: () => {
      alert('Added to favorites!');
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Could not add to favorites. Please try again.');
    },
  });

  const reviewMutation = useMutation({
    mutationFn: (data: any) => restaurantsApi.createReview(id!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['restaurant-reviews', id] });
      queryClient.invalidateQueries({ queryKey: ['restaurant', id] });
      setShowReviewForm(false);
      setReviewComment('');
      alert('Review submitted!');
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Could not submit your review. Please try again.');
    },
  });

  const restaurant = restaurantData?.data;
  const reviews = reviewsData?.data || [];

  // Owner of *this* restaurant (or an admin), not just anyone with the owner role
  const isAdmin = user?.roles?.some((r) => ['ADMIN', 'SUPER_ADMIN'].includes(r)) ?? false;
  const isOwner = isAdmin || (!!user && restaurant?.owner_id === user.id);

  if (isLoading) {
    return <div className="text-center py-12">Loading...</div>;
  }

  if (!restaurant) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="text-6xl mb-4">🍽️</div>
        <h1 className="text-2xl font-bold mb-2">Restaurant Not Available</h1>
        <p className="text-gray-500 mb-6">
          This restaurant may have been removed or is no longer available.
        </p>
        <a
          href="/restaurants"
          className="inline-block px-6 py-3 bg-orange-600 text-white rounded-md hover:bg-orange-700"
        >
          Browse Other Restaurants
        </a>
      </div>
    );
  }

  const handleSubmitReview = (e: React.FormEvent) => {
    e.preventDefault();
    reviewMutation.mutate({ rating: reviewRating, comment: reviewComment });
  };

  const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="bg-white border rounded-lg p-6 mb-6">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold">{restaurant.name}</h1>
            <p className="text-gray-500 mt-1">
              {restaurant.wilaya_name}
              {restaurant.address ? ` • ${restaurant.address}` : ' • 📍 Location available on map'}
            </p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold text-yellow-500">
              ⭐ {parseFloat(restaurant.avg_rating || '0').toFixed(1)}
            </div>
            <div className="text-sm text-gray-500">
              ({restaurant.review_count} reviews)
            </div>
          </div>
        </div>

        {/* Verification Badge */}
        <div className="mt-3 flex gap-2 flex-wrap">
          {restaurant.verification_status === 'VERIFIED' && (
            <span className="inline-block bg-green-100 text-green-700 px-3 py-1 rounded-full text-sm">
              🟢 Vérifié
            </span>
          )}
          {restaurant.verification_status === 'CLAIMED' && (
            <span className="inline-block bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-sm">
              🔵 Revendiqué
            </span>
          )}
          {(!restaurant.verification_status || restaurant.verification_status === 'UNVERIFIED') && (
            <span className="inline-block bg-yellow-100 text-yellow-700 px-3 py-1 rounded-full text-sm">
              🟡 Non vérifié
            </span>
          )}
          {restaurant.verified && (
            <span className="inline-block bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-sm">
              ✓ Verified Restaurant
            </span>
          )}
        </div>

        {/* Google Maps Buttons */}
        {restaurant.latitude && restaurant.longitude && (
          <div className="flex flex-wrap gap-2 mt-4">
            <a
              href={`https://www.google.com/maps?q=${restaurant.latitude},${restaurant.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 transition"
            >
              🗺️ View on Google Maps
            </a>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${restaurant.latitude},${restaurant.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 bg-green-600 text-white rounded-md text-sm hover:bg-green-700 transition"
            >
              🚗 Get Directions
            </a>
          </div>
        )}

        {/* Description */}
        <div className="mt-4">
          {restaurant.description ? (
            <p className="text-gray-700">{restaurant.description}</p>
          ) : (
            <p className="text-gray-400 italic">
              No description available yet. The owner can add one after claiming this restaurant.
            </p>
          )}
        </div>

        {/* Categories & Cuisines */}
        <div className="flex flex-wrap gap-2 mt-4">
          {restaurant.categories?.map((cat: any) => (
            <span key={cat.id} className="bg-gray-100 px-3 py-1 rounded-full text-sm">
              {cat.icon} {cat.name_en}
            </span>
          ))}
          {restaurant.cuisines?.map((cui: any) => (
            <span key={cui.id} className="bg-orange-50 text-orange-700 px-3 py-1 rounded-full text-sm">
              {cui.icon} {cui.name_en}
            </span>
          ))}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-4 mt-4">
          <button
            onClick={() => favoriteMutation.mutate()}
            disabled={!isAuthenticated}
            className="px-4 py-2 bg-red-50 text-red-600 rounded-md hover:bg-red-100 disabled:opacity-50"
          >
            ❤️ Favorite
          </button>
          <button
            onClick={() => setShowReviewForm(!showReviewForm)}
            disabled={!isAuthenticated}
            className="px-4 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 disabled:opacity-50"
          >
            ✍️ Write Review
          </button>
          {isOwner && (
            <a
              href={`/restaurants/${restaurant.id}/edit`}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
            >
              ✏️ Edit Restaurant
            </a>
          )}
        </div>
      </div>

      {/* Menu Section */}
      <MenuDisplay restaurantId={restaurant.id} />

      {/* Claim Restaurant Section */}
      <div className="bg-gradient-to-r from-yellow-50 to-orange-50 border border-yellow-300 rounded-lg p-6 mb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-yellow-800">🏪 Are you the owner of {restaurant.name}?</h2>
            <p className="text-sm text-yellow-700 mt-1">
              Claim your restaurant for free to:
            </p>
            <ul className="text-sm text-yellow-700 mt-2 space-y-1">
              <li>✅ Update your information</li>
              <li>✅ Add photos and menu</li>
              <li>✅ Respond to reviews</li>
              <li>✅ Get more customers</li>
            </ul>
          </div>
          <button
            onClick={() => setShowClaimForm(!showClaimForm)}
            className="px-6 py-3 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 whitespace-nowrap font-semibold shadow-md"
          >
            Claim This Restaurant
          </button>
        </div>

        {showClaimForm && (
          <div className="mt-4 border-t border-yellow-200 pt-4">
            {claimError && (
              <div className="bg-red-50 text-red-600 p-3 rounded-md mb-3 text-sm">{claimError}</div>
            )}
            {claimSuccess && (
              <div className="bg-green-50 text-green-600 p-3 rounded-md mb-3 text-sm">{claimSuccess}</div>
            )}
            <div className="space-y-3">
              <input
                type="text"
                value={claimPhone}
                onChange={(e) => setClaimPhone(e.target.value)}
                placeholder="Your phone number *"
                required
                className="w-full px-3 py-2 border rounded-md text-sm"
              />
              <textarea
                value={claimNotes}
                onChange={(e) => setClaimNotes(e.target.value)}
                placeholder="Tell us about your relationship to this restaurant (owner, manager, etc.)"
                rows={3}
                className="w-full px-3 py-2 border rounded-md text-sm"
              />
              <button
                onClick={() => {
                  if (!isAuthenticated) {
                    alert('Please login or register to claim this restaurant.');
                    return;
                  }
                  if (!claimPhone) {
                    alert('Please enter your phone number.');
                    return;
                  }
                  claimMutation.mutate({ phone: claimPhone, notes: claimNotes });
                }}
                disabled={claimMutation.isPending}
                className="w-full px-4 py-2 bg-yellow-600 text-white rounded-md hover:bg-yellow-700 disabled:opacity-50 text-sm font-semibold"
              >
                {claimMutation.isPending ? 'Submitting...' : 'Submit Claim Request'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Photo Gallery */}
      <div className="bg-white border rounded-lg p-6 mb-6">
        <h2 className="text-xl font-bold mb-4">📸 Photos</h2>
        <PhotoGallery restaurantId={restaurant.id} isOwner={isOwner} />
        
        {isAuthenticated && (
          <div className="mt-4">
            <PhotoUpload restaurantId={restaurant.id} />
          </div>
        )}
        {!isAuthenticated && (
          <div className="mt-4 text-sm text-gray-500 text-center py-4 bg-gray-50 rounded">
            <a href="/login" className="text-orange-600 hover:underline font-medium">
              Login
            </a>
            {' to add photos'}
          </div>
        )}

      </div>

      {/* Opening Hours */}
      <div className="bg-white border rounded-lg p-6 mb-6">
        <h2 className="text-xl font-bold mb-4">🕐 Opening Hours</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {(restaurant.opening_hours || []).map((hours: any) => (
            <div key={hours.day_of_week} className="flex justify-between text-sm">
              <span className="font-medium">{daysOfWeek[hours.day_of_week]}</span>
              <span className="text-gray-600">
                {hours.is_closed ? 'Closed' : `${hours.open_time?.slice(0, 5)} - ${hours.close_time?.slice(0, 5)}`}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Review Form */}
      {showReviewForm && isAuthenticated && (
        <div className="bg-white border rounded-lg p-6 mb-6">
          <h2 className="text-xl font-bold mb-4">Write a Review</h2>
          <form onSubmit={handleSubmitReview}>
            <div className="mb-4">
              <label className="block text-sm font-medium mb-2">Rating</label>
              <select
                value={reviewRating}
                onChange={(e) => setReviewRating(parseInt(e.target.value))}
                className="w-full px-3 py-2 border rounded-md"
              >
                {[5, 4, 3, 2, 1].map((num) => (
                  <option key={num} value={num}>
                    {num} ⭐
                  </option>
                ))}
              </select>
            </div>
            <div className="mb-4">
              <label className="block text-sm font-medium mb-2">Comment</label>
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                rows={4}
                className="w-full px-3 py-2 border rounded-md"
                placeholder="Share your experience..."
              />
            </div>
            <button
              type="submit"
              disabled={reviewMutation.isPending}
              className="px-6 py-2 bg-orange-600 text-white rounded-md hover:bg-orange-700 disabled:opacity-50"
            >
              {reviewMutation.isPending ? 'Submitting...' : 'Submit Review'}
            </button>
          </form>
        </div>
      )}

      {/* Reviews */}
      <div className="bg-white border rounded-lg p-6 mb-6">
        <h2 className="text-xl font-bold mb-4">💬 Reviews ({restaurant.review_count})</h2>
        {reviews.length === 0 ? (
          <div className="text-gray-500 text-center py-6">No reviews yet</div>
        ) : (
          <div className="space-y-4">
            {reviews.map((review: any) => (
              <div key={review.id} className="border-b pb-4">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="font-semibold">
                      {review.reviewer_first_name} {review.reviewer_last_name}
                    </span>
                    <span className="text-yellow-500 ml-2">
                      ⭐ {parseFloat(review.overall_rating || '0').toFixed(1)}
                    </span>
                  </div>
                  <span className="text-sm text-gray-500">
                    {new Date(review.created_at).toLocaleDateString()}
                  </span>
                </div>
                {review.comment && (
                  <p className="mt-2 text-gray-700">{review.comment}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Report Section */}
      <div className="bg-gray-50 border rounded-lg p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold">⚠️ Something wrong with this restaurant?</h3>
            <p className="text-xs text-gray-500 mt-1">
              Help us improve Resto DZ by reporting incorrect information.
            </p>
          </div>
          <button
            onClick={() => setShowReportForm(!showReportForm)}
            className="text-sm text-red-600 hover:text-red-700 underline whitespace-nowrap"
          >
            Signaler une information incorrecte
          </button>
        </div>

        {reportSuccess && (
          <div className="bg-green-50 text-green-600 p-3 rounded-md mt-3 text-sm">{reportSuccess}</div>
        )}

        {showReportForm && (
          <div className="mt-4 border-t pt-4 space-y-3">
            <div>
              <label className="block text-xs font-medium mb-1">Reason</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-2 border rounded-md text-sm"
              >
                <option value="CLOSED">Restaurant fermé</option>
                <option value="NOT_EXISTS">Restaurant n'existe pas</option>
                <option value="WRONG_ADDRESS">Mauvaise adresse</option>
                <option value="WRONG_PHONE">Mauvais téléphone</option>
                <option value="WRONG_INFO">Informations incorrectes</option>
                <option value="DUPLICATE">Doublon</option>
                <option value="OTHER">Autre</option>
              </select>
            </div>
            <textarea
              value={reportNotes}
              onChange={(e) => setReportNotes(e.target.value)}
              placeholder="Additional details (optional)"
              rows={2}
              className="w-full px-3 py-2 border rounded-md text-sm"
            />
            <button
              onClick={() => {
                reportMutation.mutate({ reason: reportReason, description: reportNotes });
              }}
              disabled={reportMutation.isPending}
              className="w-full px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50 text-sm"
            >
              {reportMutation.isPending ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}