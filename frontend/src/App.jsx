import React, { lazy } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import AppLayout from './layout/AppLayout';

// Public Pages (Lazy Loaded)
const LandingPage = lazy(() => import('./pages/LandingPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const PrivacyPage = lazy(() => import('./pages/PrivacyPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

// Citizen Pages (Lazy Loaded)
const CitizenDashboard = lazy(() => import('./pages/citizen/CitizenDashboard'));
const ReportProblem = lazy(() => import('./pages/citizen/ReportProblem'));
const MyComplaints = lazy(() => import('./pages/citizen/MyComplaints'));
const ComplaintDetails = lazy(() => import('./pages/citizen/ComplaintDetails'));
const EditComplaint = lazy(() => import('./pages/citizen/EditComplaint'));
const TrackComplaint = lazy(() => import('./pages/citizen/TrackComplaint'));
const NotificationsPage = lazy(() => import('./pages/citizen/NotificationsPage'));
const ProfilePage = lazy(() => import('./pages/citizen/ProfilePage'));

// Officer Pages (Lazy Loaded)
const OfficerDashboard = lazy(() => import('./pages/officer/OfficerDashboard'));
const AssignedComplaints = lazy(() => import('./pages/officer/AssignedComplaints'));

// Admin Pages (Lazy Loaded)
const AdminAnalyticsDashboard = lazy(() => import('./pages/admin/AdminAnalyticsDashboard'));
const CityComplaintMap = lazy(() => import('./pages/admin/CityComplaintMap'));
const ComplaintManagement = lazy(() => import('./pages/admin/ComplaintManagement'));
const UsersManagement = lazy(() => import('./pages/admin/UsersManagement'));
const OfficersManagement = lazy(() => import('./pages/admin/OfficersManagement'));
const DepartmentsManagement = lazy(() => import('./pages/admin/DepartmentsManagement'));
const CategoriesManagement = lazy(() => import('./pages/admin/CategoriesManagement'));
const WardsManagement = lazy(() => import('./pages/admin/WardsManagement'));
const ReportsPage = lazy(() => import('./pages/admin/ReportsPage'));
const SettingsPage = lazy(() => import('./pages/admin/SettingsPage'));

export function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading, role } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div data-testid="auth-loading" className="min-h-screen flex items-center justify-center bg-page">
        <div className="w-8 h-8 border-4 border-brand border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    if (role === 'ADMIN') return <Navigate to="/admin/dashboard" replace />;
    if (role === 'OFFICER') return <Navigate to="/officer/dashboard" replace />;
    return <Navigate to="/citizen/dashboard" replace />;
  }

  return children;
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        {/* Public Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/track" element={<TrackComplaint />} />
        <Route path="/track/:id" element={<TrackComplaint />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />

        {/* Citizen Routes */}
        <Route
          path="/citizen/dashboard"
          element={
            <ProtectedRoute allowedRoles={['CITIZEN', 'ADMIN', 'OFFICER']}>
              <CitizenDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/citizen/report"
          element={
            <ProtectedRoute allowedRoles={['CITIZEN', 'ADMIN', 'OFFICER']}>
              <ReportProblem />
            </ProtectedRoute>
          }
        />
        <Route
          path="/citizen/complaints"
          element={
            <ProtectedRoute allowedRoles={['CITIZEN', 'ADMIN', 'OFFICER']}>
              <MyComplaints />
            </ProtectedRoute>
          }
        />
        {/* Public-capable complaint docket (handles authenticated citizen/admin/officer or public unauthenticated view) */}
        <Route path="/citizen/complaints/:id" element={<ComplaintDetails />} />
        <Route path="/admin/complaints/:id" element={<ComplaintDetails />} />
        <Route path="/officer/complaints/:id" element={<ComplaintDetails />} />
        <Route
          path="/citizen/complaints/:id/edit"
          element={
            <ProtectedRoute allowedRoles={['CITIZEN', 'ADMIN']}>
              <EditComplaint />
            </ProtectedRoute>
          }
        />
        <Route
          path="/citizen/track"
          element={
            <ProtectedRoute allowedRoles={['CITIZEN', 'ADMIN', 'OFFICER']}>
              <TrackComplaint />
            </ProtectedRoute>
          }
        />
        <Route
          path="/citizen/notifications"
          element={
            <ProtectedRoute allowedRoles={['CITIZEN', 'ADMIN', 'OFFICER']}>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute allowedRoles={['CITIZEN', 'ADMIN', 'OFFICER']}>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/citizen/profile"
          element={
            <ProtectedRoute allowedRoles={['CITIZEN', 'ADMIN', 'OFFICER']}>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute allowedRoles={['CITIZEN', 'ADMIN', 'OFFICER']}>
              <ProfilePage />
            </ProtectedRoute>
          }
        />

        {/* Officer Routes */}
        <Route
          path="/officer/dashboard"
          element={
            <ProtectedRoute allowedRoles={['OFFICER', 'ADMIN']}>
              <OfficerDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/officer/assigned"
          element={
            <ProtectedRoute allowedRoles={['OFFICER', 'ADMIN']}>
              <AssignedComplaints />
            </ProtectedRoute>
          }
        />
        <Route
          path="/officer/profile"
          element={
            <ProtectedRoute allowedRoles={['OFFICER', 'ADMIN']}>
              <ProfilePage />
            </ProtectedRoute>
          }
        />

        {/* Admin Routes */}
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminAnalyticsDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/complaints"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <ComplaintManagement />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/map"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <CityComplaintMap />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <UsersManagement />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/officers"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <OfficersManagement />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/departments"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <DepartmentsManagement />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/categories"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <CategoriesManagement />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/wards"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <WardsManagement />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/reports"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <ReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <SettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/profile"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <ProfilePage />
            </ProtectedRoute>
          }
        />

        {/* Catch-all 404 */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
