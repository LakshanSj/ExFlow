import { lazy, Suspense, useLayoutEffect, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { LiveBroadcastProvider } from './contexts/LiveBroadcastContext';
import { NetworkProvider } from './contexts/NetworkContext';
import { VisitorExhibitionProvider } from './contexts/VisitorExhibitionContext';
import { ExhibitionVisitorLayout } from './components/layout/ExhibitionVisitorLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { RealtimeAnnouncements } from './components/RealtimeAnnouncements';
import { OfflineStatusBanner } from './components/OfflineStatusBanner';
import { SplashScreen } from './components/SplashScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useTrackVisitorPresence } from './services/presenceService';
import { recordClientVisit } from './services/visitorStatsService';
import './index.css';
import './styles/design-tokens.css';

// Automatically scrolls window to top on route change so pages always open from the top
function ScrollToTop() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    const resetScroll = () => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };

    resetScroll();
    const raf = requestAnimationFrame(resetScroll);
    const t1 = setTimeout(resetScroll, 50);
    const t2 = setTimeout(resetScroll, 150);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [pathname]);

  return null;
}

// Lazy load page components to improve initial loading performance
const LoginPage = lazy(() => import('./pages/LoginPage').then(m => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/RegisterPage').then(m => ({ default: m.RegisterPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage').then(m => ({ default: m.ProfilePage })));
const HomePage = lazy(() => import('./pages/HomePage').then(m => ({ default: m.HomePage })));
const StoreDirectoryPage = lazy(() => import('./pages/StoreDirectoryPage').then(m => ({ default: m.StoreDirectoryPage })));
const StoreDetailPage = lazy(() => import('./pages/StoreDetailPage').then(m => ({ default: m.StoreDetailPage })));
const ExhibitionDirectoryPage = lazy(() => import('./pages/ExhibitionDirectoryPage').then(m => ({ default: m.ExhibitionDirectoryPage })));
const ExhibitionHomePage = lazy(() => import('./pages/exhibition/ExhibitionHomePage').then(m => ({ default: m.ExhibitionHomePage })));
const ExhibitionEventsPage = lazy(() => import('./pages/exhibition/ExhibitionEventsPage').then(m => ({ default: m.ExhibitionEventsPage })));
const ExhibitionExhibitorsPage = lazy(() => import('./pages/exhibition/ExhibitionExhibitorsPage').then(m => ({ default: m.ExhibitionExhibitorsPage })));
const ExhibitionBoothsPage = lazy(() => import('./pages/exhibition/ExhibitionBoothsPage').then(m => ({ default: m.ExhibitionBoothsPage })));
const ExhibitionMapPage = lazy(() => import('./pages/exhibition/ExhibitionMapPage').then(m => ({ default: m.ExhibitionMapPage })));
const ExhibitionFacilitiesPage = lazy(() => import('./pages/exhibition/ExhibitionFacilitiesPage').then(m => ({ default: m.ExhibitionFacilitiesPage })));
const ExhibitionAnnouncementsPage = lazy(() => import('./pages/exhibition/ExhibitionAnnouncementsPage').then(m => ({ default: m.ExhibitionAnnouncementsPage })));
const MapPage = lazy(() => import('./pages/MapPage').then(m => ({ default: m.MapPage })));
const SearchPage = lazy(() => import('./pages/SearchPage').then(m => ({ default: m.SearchPage })));
const ExhibitorPortalPage = lazy(() => import('./pages/exhibitor/ExhibitorPortalPage').then(m => ({ default: m.ExhibitorPortalPage })));

// Centered loading fallback component
function PageLoader() {
  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--color-bg)',
      flexDirection: 'column',
      gap: '1rem'
    }}>
      <div className="spinner" style={{ width: 36, height: 36, borderTopColor: 'var(--color-primary)' }} />
      <span style={{ fontSize: '0.85rem', color: 'var(--color-muted)', letterSpacing: '0.05em' }}>
        LOADING RESOURCES...
      </span>
    </div>
  );
}

function PresenceTracker() {
  useTrackVisitorPresence();
  useEffect(() => {
    recordClientVisit();
  }, []);
  return null;
}

function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthProvider>
        <NetworkProvider>
          <LiveBroadcastProvider>
            <PresenceTracker />
            {/* ── Opening Intro Splash Screen ── */}
            <SplashScreen durationSeconds={3.5} />
            <RealtimeAnnouncements />
            <OfflineStatusBanner />
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <Routes>
              {/* Public routes */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Public routes (no login required) */}
              <Route path="/" element={<HomePage />} />
              <Route path="/map" element={<MapPage />} />
              <Route path="/map3d" element={<Navigate to="/map" replace />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/exhibitions" element={<ExhibitionDirectoryPage />} />
              <Route
                path="/exhibitions/:slug"
                element={
                  <VisitorExhibitionProvider>
                    <ExhibitionVisitorLayout />
                  </VisitorExhibitionProvider>
                }
              >
                <Route index element={<ExhibitionHomePage />} />
                <Route path="events" element={<ExhibitionEventsPage />} />
                <Route path="exhibitors" element={<ExhibitionExhibitorsPage />} />
                <Route path="booths" element={<ExhibitionBoothsPage />} />
                <Route path="map" element={<ExhibitionMapPage />} />
                <Route path="facilities" element={<ExhibitionFacilitiesPage />} />
                <Route path="announcements" element={<ExhibitionAnnouncementsPage />} />
              </Route>
              <Route
                path="/e/:slug"
                element={
                  <VisitorExhibitionProvider>
                    <ExhibitionVisitorLayout />
                  </VisitorExhibitionProvider>
                }
              >
                <Route index element={<ExhibitionHomePage />} />
                <Route path="events" element={<ExhibitionEventsPage />} />
                <Route path="exhibitors" element={<ExhibitionExhibitorsPage />} />
                <Route path="booths" element={<ExhibitionBoothsPage />} />
                <Route path="map" element={<ExhibitionMapPage />} />
                <Route path="facilities" element={<ExhibitionFacilitiesPage />} />
                <Route path="announcements" element={<ExhibitionAnnouncementsPage />} />
              </Route>
              <Route path="/stores" element={<StoreDirectoryPage />} />
              <Route path="/stores/:id" element={<StoreDetailPage />} />

              {/* Protected Exhibitor Self-Service Portal */}
              <Route
                path="/exhibitor"
                element={
                  <ProtectedRoute allowedRoles={['store_admin', 'admin']}>
                    <ExhibitorPortalPage />
                  </ProtectedRoute>
                }
              />

              {/* Protected user routes */}
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </Suspense>
          </ErrorBoundary>
          </LiveBroadcastProvider>
        </NetworkProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
