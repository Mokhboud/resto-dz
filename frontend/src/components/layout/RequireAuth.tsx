import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../stores/authStore';

interface RequireAuthProps {
  children: ReactNode;
  /** If given, the user needs at least one of these roles */
  roles?: string[];
}

/**
 * Route guard: sends signed-out users to /login and users without the
 * required role to the home page. The API enforces permissions anyway;
 * this just avoids showing pages that can only fail.
 */
export default function RequireAuth({ children, roles }: RequireAuthProps) {
  const { isAuthenticated, user } = useAuthStore();
  const location = useLocation();
  const { t } = useTranslation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  // Token present but profile still loading: don't redirect yet
  if (!user) {
    return <div className="text-center py-12">{t('common.loading')}</div>;
  }

  if (roles && !user.roles?.some((role) => roles.includes(role))) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
