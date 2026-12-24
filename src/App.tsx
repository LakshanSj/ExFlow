import { lazy, Suspense, useLayoutEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { LiveBroadcastProvider } from './contexts/LiveBroadcastContext';
import { NetworkProvider } from './contexts/NetworkContext';
import { VisitorExhibitionProvider } from './contexts/VisitorExhibitionContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { RealtimeAnnouncements } from './components/RealtimeAnnouncements';
import { OfflineStatusBanner } from './components/OfflineStatusBanner';
import { SplashScreen } from './components/SplashScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useTrackVisitorPresence } from './services/presenceService';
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
const ProfilePage = lazy(() => import('./pages/ProfilePage').then(m => ({ default: m.ProfilePage })));
const StoreDirectoryPage = lazy(() => import('./pages/StoreDirectoryPage').then(m => ({ default: m.StoreDirectoryPage })));
const StoreDetailPage = lazy(() => import('./pages/StoreDetailPage').then(m => ({ default: m.StoreDetailPage })));
const ExhibitionAnnouncementsPage = lazy(() => import('./pages/exhibition/ExhibitionAnnouncementsPage').then(m => ({ default: m.ExhibitionAnnouncementsPage })));
const SearchPage = lazy(() => import('./pages/SearchPage').then(m => ({ default: m.SearchPage })));
const ExhibitorPortalPage = lazy(() => import('./pages/exhibitor/ExhibitorPortalPage').then(m => ({ default: m.ExhibitorPortalPage })));

// Direction C — Hybrid Venue Pass Visitor Portal
const PreviewDiscoverPage = lazy(() => import('./pages/preview/PreviewDiscoverPage').then(m => ({ default: m.PreviewDiscoverPage })));
const PreviewExhibitionsPage = lazy(() => import('./pages/preview/PreviewExhibitionsPage').then(m => ({ default: m.PreviewExhibitionsPage })));
const PreviewSavedPage = lazy(() => import('./pages/preview/PreviewSavedPage').then(m => ({ default: m.PreviewSavedPage })));
const PreviewExhibitionLayout = lazy(() => import('./pages/preview/PreviewExhibitionLayout').then(m => ({ default: m.PreviewExhibitionLayout })));
const PreviewExhibitionOverviewPage = lazy(() => import('./pages/preview/PreviewExhibitionOverviewPage').then(m => ({ default: m.PreviewExhibitionOverviewPage })));
const PreviewExplorePage = lazy(() => import('./pages/preview/PreviewExplorePage').then(m => ({ default: m.PreviewExplorePage })));
const PreviewSchedulePage = lazy(() => import('./pages/preview/PreviewSchedulePage').then(m => ({ default: m.PreviewSchedulePage })));
const PreviewExhibitionMapPage = lazy(() => import('./pages/preview/PreviewMapPage').then(m => ({ default: m.PreviewExhibitionMapPage })));
const PreviewGlobalMapPage = lazy(() => import('./pages/preview/PreviewMapPage').then(m => ({ default: m.PreviewGlobalMapPage })));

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
  return null;
}

function RedirectToAdminLogin() {
  useLayoutEffect(() => {
    window.location.replace('/admin/login');
  }, []);
  return <PageLoader />;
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
              {/* Redirect /login and /register directly to /admin/login */}
              <Route path="/login" element={<RedirectToAdminLogin />} />
              <Route path="/register" element={<RedirectToAdminLogin />} />

              {/* Public routes (no login required) */}
              <Route path="/" element={<PreviewDiscoverPage />} />
              <Route path="/map" element={<PreviewGlobalMapPage />} />
              <Route path="/map3d" element={<Navigate to="/map" replace />} />
              <Route path="/saved" element={<PreviewSavedPage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/exhibitions" element={<PreviewExhibitionsPage />} />
              <Route
                path="/exhibitions/:slug"
                element={
                  <VisitorExhibitionProvider>
                    <PreviewExhibitionLayout />
                  </VisitorExhibitionProvider>
                }
              >
                <Route index element={<PreviewExhibitionOverviewPage />} />
                <Route path="explore" element={<PreviewExplorePage />} />
                <Route path="map" element={<PreviewExhibitionMapPage />} />
                <Route path="schedule" element={<PreviewSchedulePage />} />
                <Route path="events" element={<PreviewSchedulePage />} />
                <Route path="exhibitors" element={<PreviewExplorePage />} />
                <Route path="booths" element={<Navigate to="../explore?tab=booths" replace />} />
                <Route path="facilities" element={<Navigate to="../explore?tab=facilities" replace />} />
                <Route path="announcements" element={<ExhibitionAnnouncementsPage />} />
              </Route>
              <Route
                path="/e/:slug"
                element={
                  <VisitorExhibitionProvider>
                    <PreviewExhibitionLayout />
                  </VisitorExhibitionProvider>
                }
              >
                <Route index element={<PreviewExhibitionOverviewPage />} />
                <Route path="explore" element={<PreviewExplorePage />} />
                <Route path="map" element={<PreviewExhibitionMapPage />} />
                <Route path="schedule" element={<PreviewSchedulePage />} />
                <Route path="events" element={<PreviewSchedulePage />} />
                <Route path="exhibitors" element={<PreviewExplorePage />} />
                <Route path="booths" element={<Navigate to="../explore?tab=booths" replace />} />
                <Route path="facilities" element={<Navigate to="../explore?tab=facilities" replace />} />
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

              {/* Redirect retired /preview URLs cleanly to canonical portal */}
              <Route path="/preview" element={<Navigate to="/" replace />} />
              <Route path="/preview/*" element={<Navigate to="/" replace />} />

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
