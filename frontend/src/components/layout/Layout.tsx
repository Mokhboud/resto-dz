import { Suspense, useEffect, useState } from 'react';
import { Outlet, Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import NotificationBell from '../notifications/NotificationBell';
import LanguageSwitcher from './LanguageSwitcher';
import InstallButton from './InstallButton';
import FeedbackForm from '../feedback/FeedbackForm';
import { useTranslation } from 'react-i18next';

const OWNER_ROLES = ['RESTAURANT_OWNER', 'RESTAURANT_MANAGER', 'ADMIN', 'SUPER_ADMIN'];
const STAFF_ROLES = ['ADMIN', 'SUPER_ADMIN', 'MODERATOR'];

export default function Layout() {
  const { isAuthenticated, user, logout } = useAuthStore();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const [menuOpen, setMenuOpen] = useState(false);

  // A new page starts at the top. Going back keeps where the visitor was, and #photos keeps its place.
  const { pathname, hash } = useLocation();
  const navigationType = useNavigationType();
  useEffect(() => {
    if (navigationType !== 'POP' && !hash) window.scrollTo(0, 0);
  }, [pathname]);
  const closeMenu = () => setMenuOpen(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const hasRole = (roles: string[]) =>
    isAuthenticated && Boolean(user?.roles?.some((role) => roles.includes(role)));

  // Shared by the desktop bar and the phone menu
  const navLinks = [
    { to: '/restaurants', label: t('nav.restaurants'), show: true },
    { to: '/add-restaurant', label: t('nav.addRestaurant'), show: isAuthenticated },
    { to: '/ranking', label: t('nav.topRanked'), show: true },
    { to: '/favorites', label: t('nav.favorites'), show: isAuthenticated },
    { to: '/owner', label: t('nav.ownerDashboard'), show: hasRole(OWNER_ROLES) },
    { to: '/admin', label: t('nav.admin'), show: hasRole(STAFF_ROLES) },
  ].filter((link) => link.show);

  const handleLogout = () => {
    closeMenu();
    logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-gray-50 print:bg-white">
      <header className="bg-white shadow-sm border-b print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <Link to="/" className="text-sm sm:text-xl leading-tight font-bold text-orange-600">
              {t('app.name')}
            </Link>

            <nav className="hidden lg:flex items-center gap-6">
              {navLinks.map((link) => (
                <Link key={link.to} to={link.to} className="text-gray-700 hover:text-orange-600 text-sm">
                  {link.label}
                </Link>
              ))}
            </nav>

            <div className="flex items-center gap-2 lg:gap-3">
              <LanguageSwitcher />
              {isAuthenticated && <NotificationBell />}

              <div className="hidden lg:flex items-center gap-3">
                {isAuthenticated ? (
                  <>
                    <Link to="/profile" className="text-sm text-gray-700 hover:text-orange-600">
                      {user?.first_name} {user?.last_name}
                    </Link>
                    <button onClick={handleLogout} className="text-sm text-red-600 hover:text-red-700">
                      {t('nav.logout')}
                    </button>
                  </>
                ) : (
                  <>
                    <Link to="/login" className="text-sm text-gray-700 hover:text-orange-600">
                      {t('nav.login')}
                    </Link>
                    <Link
                      to="/register"
                      className="px-4 py-2 bg-orange-600 text-white rounded-md text-sm hover:bg-orange-700"
                    >
                      {t('nav.register')}
                    </Link>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-controls="mobile-menu"
                aria-label={t('nav.menu')}
                className="lg:hidden p-2 -me-2 text-gray-700 hover:text-orange-600"
              >
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path strokeLinecap="round" d={menuOpen ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} />
                </svg>
              </button>
            </div>
          </div>
        </div>

        {menuOpen && (
          <nav id="mobile-menu" className="lg:hidden border-t px-4 py-2 flex flex-col">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                onClick={closeMenu}
                className="py-3 text-gray-700 hover:text-orange-600"
              >
                {link.label}
              </Link>
            ))}
            <div className="border-t mt-2 pt-2 flex flex-col">
              {isAuthenticated ? (
                <>
                  <Link to="/profile" onClick={closeMenu} className="py-3 text-gray-700 hover:text-orange-600">
                    👤 {user?.first_name} {user?.last_name}
                  </Link>
                  <button onClick={handleLogout} className="py-3 text-start text-red-600 hover:text-red-700">
                    {t('nav.logout')}
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" onClick={closeMenu} className="py-3 text-gray-700 hover:text-orange-600">
                    {t('nav.login')}
                  </Link>
                  <Link
                    to="/register"
                    onClick={closeMenu}
                    className="my-2 px-4 py-3 text-center bg-orange-600 text-white rounded-md hover:bg-orange-700"
                  >
                    {t('nav.register')}
                  </Link>
                </>
              )}
            </div>
          </nav>
        )}
      </header>

      {/* At least one screen high, so that the footer does not jump while a page loads */}
      <main className="min-h-screen print:min-h-0">
        {/* Pages are lazy-loaded; keep the header and footer while one loads */}
        <Suspense fallback={<div className="text-center py-12">{t('common.loading')}</div>}>
          <Outlet />
        </Suspense>
      </main>

      {/* Feedback section */}
      <div className="max-w-3xl mx-auto px-4 py-8 mb-8 print:hidden">
        <FeedbackForm />
      </div>

      <footer className="bg-white border-t print:hidden">
        <div className="max-w-7xl mx-auto px-4 py-8 text-center text-gray-500 text-sm">
          <InstallButton />
          {t('footer.text')}
          <p className="mt-2 text-xs">
            {t('footer.mapData')}{' '}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              © OpenStreetMap
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}