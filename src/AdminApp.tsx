import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ExhibitionProvider, useExhibition } from './contexts/ExhibitionContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import {
  RequireAdministrator,
  RequireExhibitionMembership,
  RequirePermission,
} from './components/admin/AdminRouteGuards';
import { ExhibitionTeamPanel } from './components/admin/ExhibitionTeamPanel';
import './index.css';
import './styles/design-tokens.css';
import './styles/admin-theme.css';

// Lazy load page components to improve initial loading performance
const LoginPage = lazy(() => import('./pages/LoginPage').then(m => ({ default: m.LoginPage })));
const AdminLayout = lazy(() => import('./components/admin/AdminLayout').then(m => ({ default: m.AdminLayout })));

const OrganizerDashboardPage = lazy(() => import('./pages/admin/OrganizerDashboardPage').then(m => ({ default: m.OrganizerDashboardPage })));
const CreateExhibitionPage = lazy(() => import('./pages/admin/CreateExhibitionPage').then(m => ({ default: m.CreateExhibitionPage })));
const AdminVenuesPage = lazy(() => import('./pages/admin/AdminVenuesPage').then(m => ({ default: m.AdminVenuesPage })));
const ExhibitionWorkspacePage = lazy(() => import('./pages/admin/ExhibitionWorkspacePage').then(m => ({ default: m.ExhibitionWorkspacePage })));

const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage').then(m => ({ default: m.AdminDashboardPage })));
const AdminBlocksPage = lazy(() => import('./pages/admin/AdminBlocksPage').then(m => ({ default: m.AdminBlocksPage })));
const AdminStoresPage = lazy(() => import('./pages/admin/AdminStoresPage').then(m => ({ default: m.AdminStoresPage })));
const AdminFacilitiesPage = lazy(() => import('./pages/admin/AdminFacilitiesPage').then(m => ({ default: m.AdminFacilitiesPage })));
const AdminCategoriesPage = lazy(() => import('./pages/admin/AdminCategoriesPage').then(m => ({ default: m.AdminCategoriesPage })));
const AdminNodesPage = lazy(() => import('./pages/admin/AdminNodesPage').then(m => ({ default: m.AdminNodesPage })));
const AdminAnnouncementsPage = lazy(() => import('./pages/admin/AdminAnnouncementsPage').then(m => ({ default: m.AdminAnnouncementsPage })));
const AdminVisitorsPage = lazy(() => import('./pages/admin/AdminVisitorsPage').then(m => ({ default: m.AdminVisitorsPage })));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage').then(m => ({ default: m.AdminUsersPage })));
const AdminAnalyticsPage = lazy(() => import('./pages/admin/AdminAnalyticsPage').then(m => ({ default: m.AdminAnalyticsPage })));
const AdminEmergencyPage = lazy(() => import('./pages/admin/AdminEmergencyPage').then(m => ({ default: m.AdminEmergencyPage })));
const AdminOnboardingPage = lazy(() => import('./pages/admin/AdminOnboardingPage').then(m => ({ default: m.AdminOnboardingPage })));
const AdminQrCenterPage = lazy(() => import('./pages/admin/AdminQrCenterPage').then(m => ({ default: m.AdminQrCenterPage })));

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
        LOADING ADMIN RESOURCES...
      </span>
    </div>
  );
}

function ExhibitionTeamPage() {
  return (
    <main className="admin-page">
      <ExhibitionTeamPanel />
    </main>
  );
}

function AdminHomeRedirect() {
  const { isAdministrator, loading } = useExhibition();
  if (loading && !isAdministrator) return <PageLoader />;
  return <Navigate to={isAdministrator ? '/dashboard' : '/exhibition/dashboard'} replace />;
}

function AdminApp() {
  return (
    <BrowserRouter basename="/admin">
      <AuthProvider>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            {/* Public login route under the /admin basename -> matches /admin/login */}
            <Route path="/login" element={<LoginPage />} />

            {/* Protected multi-exhibition admin & staff routes */}
            <Route
              path="/*"
              element={
                <ProtectedRoute allowedRoles={['admin', 'store_admin']} allowOrganizerAccess>
                  <ExhibitionProvider>
                    <AdminLayout>
                      <Routes>
                        {/* Global Administrator Environment */}
                        <Route path="dashboard" element={<RequireAdministrator><OrganizerDashboardPage /></RequireAdministrator>} />
                        <Route path="exhibitions" element={<RequireAdministrator><OrganizerDashboardPage /></RequireAdministrator>} />
                        <Route path="create" element={<RequireAdministrator><CreateExhibitionPage /></RequireAdministrator>} />
                        <Route path="create/:id" element={<RequireAdministrator><CreateExhibitionPage /></RequireAdministrator>} />
                        <Route path="venues" element={<RequireAdministrator><AdminVenuesPage /></RequireAdministrator>} />
                        <Route path="users" element={<RequireAdministrator><AdminUsersPage /></RequireAdministrator>} />
                        <Route path="onboarding" element={<RequireAdministrator><AdminOnboardingPage /></RequireAdministrator>} />

                        {/* Canonical Exhibition Administration Environment (/admin/exhibition/:exhibitionId/*) */}
                        <Route path="exhibition/:exhibitionId/dashboard" element={<RequireExhibitionMembership><RequirePermission permission="overview"><AdminDashboardPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="exhibition/:exhibitionId/events" element={<RequireExhibitionMembership><RequirePermission permission="schedule"><ExhibitionWorkspacePage section="schedule" /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="exhibition/:exhibitionId/exhibitors" element={<RequireExhibitionMembership><RequirePermission permission="exhibitors"><AdminStoresPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="exhibition/:exhibitionId/announcements" element={<RequireExhibitionMembership><RequirePermission permission="announcements"><AdminAnnouncementsPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="exhibition/:exhibitionId/map" element={<RequireExhibitionMembership><RequirePermission permission="map"><AdminNodesPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="exhibition/:exhibitionId/visitors" element={<RequireExhibitionMembership><RequirePermission permission="visitors"><AdminVisitorsPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="exhibition/:exhibitionId/analytics" element={<RequireExhibitionMembership><RequirePermission permission="analytics"><AdminAnalyticsPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="exhibition/:exhibitionId/qr" element={<RequireExhibitionMembership><RequirePermission permission="qr"><AdminQrCenterPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="exhibition/:exhibitionId/team" element={<RequireExhibitionMembership><RequirePermission permission="team"><ExhibitionTeamPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="exhibition/:exhibitionId/settings" element={<RequireExhibitionMembership><RequirePermission permission="settings"><ExhibitionWorkspacePage section="settings" /></RequirePermission></RequireExhibitionMembership>} />

                        {/* Active-Exhibition Workspace Routes (preserved for backwards compatibility) */}
                        <Route path="exhibition/dashboard" element={<RequireExhibitionMembership><RequirePermission permission="overview"><AdminDashboardPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="exhibition/details" element={<RequireExhibitionMembership><RequirePermission permission="overview"><ExhibitionWorkspacePage section="details" /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="exhibition/schedule" element={<RequireExhibitionMembership><RequirePermission permission="schedule"><ExhibitionWorkspacePage section="schedule" /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="exhibition/team" element={<RequireExhibitionMembership><RequirePermission permission="team"><ExhibitionTeamPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="exhibition/settings" element={<RequireExhibitionMembership><RequirePermission permission="settings"><ExhibitionWorkspacePage section="settings" /></RequirePermission></RequireExhibitionMembership>} />

                        <Route path="events" element={<RequireExhibitionMembership><RequirePermission permission="schedule"><ExhibitionWorkspacePage section="schedule" /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="blocks" element={<RequireExhibitionMembership><RequirePermission permission="map"><AdminBlocksPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="stores" element={<RequireExhibitionMembership><RequirePermission permission="exhibitors"><AdminStoresPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="facilities" element={<RequireExhibitionMembership><RequirePermission permission="exhibitors"><AdminFacilitiesPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="categories" element={<RequireExhibitionMembership><RequirePermission permission="exhibitors"><AdminCategoriesPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="nodes" element={<RequireExhibitionMembership><RequirePermission permission="map"><AdminNodesPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="announcements" element={<RequireExhibitionMembership><RequirePermission permission="announcements"><AdminAnnouncementsPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="emergency" element={<RequireExhibitionMembership><RequirePermission permission="announcements"><AdminEmergencyPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="visitors" element={<RequireExhibitionMembership><RequirePermission permission="visitors"><AdminVisitorsPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="analytics" element={<RequireExhibitionMembership><RequirePermission permission="analytics"><AdminAnalyticsPage /></RequirePermission></RequireExhibitionMembership>} />
                        <Route path="qr" element={<RequireExhibitionMembership><RequirePermission permission="qr"><AdminQrCenterPage /></RequirePermission></RequireExhibitionMembership>} />

                        <Route path="" element={<AdminHomeRedirect />} />
                        <Route path="*" element={<AdminHomeRedirect />} />
                      </Routes>
                    </AdminLayout>
                  </ExhibitionProvider>
                </ProtectedRoute>
              }
            />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default AdminApp;
