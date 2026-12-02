import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ExhibitionProvider, useExhibition } from './contexts/ExhibitionContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ExhibitionWorkspaceGuard } from './components/admin/ExhibitionWorkspaceGuard';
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
const AdminExhibitionsPage = lazy(() => import('./pages/admin/AdminExhibitionsPage').then(m => ({ default: m.AdminExhibitionsPage })));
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

function OrganizerOnlyRoute({ children }: { children: ReactNode }) {
  const { isExhibitionAdminOnly, loading } = useExhibition();
  if (loading) return <PageLoader />;
  if (isExhibitionAdminOnly) {
    return <Navigate to="/exhibition/dashboard" replace />;
  }
  return <>{children}</>;
}

function AdminApp() {
  return (
    <BrowserRouter basename="/admin">
      <AuthProvider>
        <Suspense fallback={<PageLoader />}>
          <Routes>
            {/* Public login route under the /admin basename -> matches /admin/login */}
            <Route path="/login" element={<LoginPage />} />

            {/* Protected multi-exhibition organizer & exhibition administrator routes */}
            <Route
              path="/*"
              element={
                <ProtectedRoute allowedRoles={['admin', 'store_admin']} allowOrganizerAccess>
                  <ExhibitionProvider>
                    <AdminLayout>
                      <Routes>
                        {/* Organizer-Level Hub (Organization Admins only) */}
                        <Route path="dashboard" element={<OrganizerOnlyRoute><OrganizerDashboardPage /></OrganizerOnlyRoute>} />
                        <Route path="create" element={<OrganizerOnlyRoute><CreateExhibitionPage /></OrganizerOnlyRoute>} />
                        <Route path="create/:id" element={<OrganizerOnlyRoute><CreateExhibitionPage /></OrganizerOnlyRoute>} />
                        <Route path="venues" element={<OrganizerOnlyRoute><AdminVenuesPage /></OrganizerOnlyRoute>} />

                        {/* Exhibition-Specific Workspace */}
                        <Route
                          path="exhibition/dashboard"
                          element={
                            <ExhibitionWorkspaceGuard permission="overview">
                              <AdminDashboardPage />
                            </ExhibitionWorkspaceGuard>
                          }
                        />
                        <Route path="exhibition/details" element={<ExhibitionWorkspacePage section="details" />} />
                        <Route path="exhibition/schedule" element={<ExhibitionWorkspacePage section="schedule" />} />
                        <Route path="exhibition/settings" element={<ExhibitionWorkspacePage section="settings" />} />

                        {/* Legacy / Shared Management Routes scoped to selected exhibition */}
                        <Route path="events" element={<AdminExhibitionsPage />} />
                        <Route path="exhibitions" element={<AdminExhibitionsPage />} />
                        <Route
                          path="blocks"
                          element={
                            <ExhibitionWorkspaceGuard permission="map">
                              <AdminBlocksPage />
                            </ExhibitionWorkspaceGuard>
                          }
                        />
                        <Route
                          path="stores"
                          element={
                            <ExhibitionWorkspaceGuard permission="exhibitors">
                              <AdminStoresPage />
                            </ExhibitionWorkspaceGuard>
                          }
                        />
                        <Route
                          path="facilities"
                          element={
                            <ExhibitionWorkspaceGuard permission="exhibitors">
                              <AdminFacilitiesPage />
                            </ExhibitionWorkspaceGuard>
                          }
                        />
                        <Route
                          path="categories"
                          element={
                            <ExhibitionWorkspaceGuard permission="exhibitors">
                              <AdminCategoriesPage />
                            </ExhibitionWorkspaceGuard>
                          }
                        />
                        <Route
                          path="nodes"
                          element={
                            <ExhibitionWorkspaceGuard permission="map">
                              <AdminNodesPage />
                            </ExhibitionWorkspaceGuard>
                          }
                        />
                        <Route
                          path="announcements"
                          element={
                            <ExhibitionWorkspaceGuard permission="announcements">
                              <AdminAnnouncementsPage />
                            </ExhibitionWorkspaceGuard>
                          }
                        />
                        <Route
                          path="emergency"
                          element={
                            <ExhibitionWorkspaceGuard permission="announcements">
                              <AdminEmergencyPage />
                            </ExhibitionWorkspaceGuard>
                          }
                        />
                        <Route
                          path="visitors"
                          element={
                            <ExhibitionWorkspaceGuard permission="visitors">
                              <AdminVisitorsPage />
                            </ExhibitionWorkspaceGuard>
                          }
                        />
                        <Route
                          path="analytics"
                          element={
                            <ExhibitionWorkspaceGuard permission="analytics">
                              <AdminAnalyticsPage />
                            </ExhibitionWorkspaceGuard>
                          }
                        />
                        <Route path="qr" element={<AdminQrCenterPage />} />
                        <Route path="users" element={<OrganizerOnlyRoute><AdminUsersPage /></OrganizerOnlyRoute>} />
                        <Route path="onboarding" element={<OrganizerOnlyRoute><AdminOnboardingPage /></OrganizerOnlyRoute>} />
                        <Route path="*" element={<Navigate to="dashboard" replace />} />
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
