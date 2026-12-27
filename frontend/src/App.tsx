import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, useEffect } from 'react';
import { useAuthStore } from './stores/authStore';
import Layout from './components/layout/Layout';
import RequireAuth from './components/layout/RequireAuth';
import HomePage from './pages/public/HomePage';

// Other pages load on demand, so visitors don't download the admin pages
// and the map library just to see the home page
const RestaurantsPage = lazy(() => import('./pages/public/RestaurantsPage'));
const RestaurantDetailsPage = lazy(() => import('./pages/public/RestaurantDetailsPage'));
const RankingPage = lazy(() => import('./pages/public/RankingPage'));
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('./pages/auth/VerifyEmailPage'));
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'));
const ProfilePage = lazy(() => import('./pages/user/ProfilePage'));
const FavoritesPage = lazy(() => import('./pages/user/FavoritesPage'));
const OwnerDashboardPage = lazy(() => import('./pages/owner/OwnerDashboardPage'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminAnalyticsPage = lazy(() => import('./pages/admin/AdminAnalyticsPage'));
const AddRestaurantPage = lazy(() => import('./pages/restaurant/AddRestaurantPage'));
const AdminVerificationPage = lazy(() => import('./pages/admin/AdminVerificationPage'));
const EditRestaurantPage = lazy(() => import('./pages/restaurant/EditRestaurantPage'));

const OpeningHoursPage = lazy(() => import('./pages/restaurant/OpeningHoursPage'));

const EditMenuPage = lazy(() => import('./pages/restaurant/EditMenuPage'));
const PosterPage = lazy(() => import('./pages/restaurant/PosterPage'));

const STAFF = ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'];
const ADMINS = ['ADMIN', 'SUPER_ADMIN'];
const OWNERS = ['RESTAURANT_OWNER', 'RESTAURANT_MANAGER', 'ADMIN', 'SUPER_ADMIN'];

const queryClient = new QueryClient();

function App() {
  const { loadUser } = useAuthStore();

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="restaurants" element={<RestaurantsPage />} />
            <Route path="add-restaurant" element={<RequireAuth><AddRestaurantPage /></RequireAuth>} />
            <Route path="restaurants/:id/edit" element={<RequireAuth><EditRestaurantPage /></RequireAuth>} />
            <Route path="restaurants/:id/menu" element={<RequireAuth><EditMenuPage /></RequireAuth>} />
            <Route path="restaurants/:id/hours" element={<RequireAuth><OpeningHoursPage /></RequireAuth>} />
            <Route path="restaurants/:id/poster" element={<RequireAuth><PosterPage /></RequireAuth>} />
            <Route path="restaurants/:id" element={<RestaurantDetailsPage />} />
            <Route path="wilaya/:slug" element={<RestaurantsPage />} />
            <Route path="ranking" element={<RankingPage />} />
            <Route path="login" element={<LoginPage />} />
            <Route path="register" element={<RegisterPage />} />
            <Route path="forgot-password" element={<ForgotPasswordPage />} />
            <Route path="reset-password" element={<ResetPasswordPage />} />
            <Route path="verify-email" element={<VerifyEmailPage />} />
            <Route path="profile" element={<RequireAuth><ProfilePage /></RequireAuth>} />
            <Route path="favorites" element={<RequireAuth><FavoritesPage /></RequireAuth>} />
            <Route path="owner" element={<RequireAuth roles={OWNERS}><OwnerDashboardPage /></RequireAuth>} />
            <Route path="admin" element={<RequireAuth roles={STAFF}><AdminDashboardPage /></RequireAuth>} />
            <Route path="admin/analytics" element={<RequireAuth roles={ADMINS}><AdminAnalyticsPage /></RequireAuth>} />
            <Route path="admin/verification" element={<RequireAuth roles={STAFF}><AdminVerificationPage /></RequireAuth>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;