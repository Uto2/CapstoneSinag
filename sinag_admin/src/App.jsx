import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import AcceptInvitationPage from './pages/AcceptInvitationPage';
import AdminForgotPasswordPage from './pages/AdminForgotPasswordPage';
import { ViewUserPage, EditUserPage, ArchiveUserPage } from './pages/crud/UserCrudPages';
import { ViewProblemPage, EditProblemPage, DeleteProblemPage } from './pages/crud/ProblemCrudPages';
import { clearAdminSession, hasAdminSession, redirectToLanding } from './api';
import PageErrorBoundary from './components/PageErrorBoundary';
import favicon64 from './assets/favicon-64.png';

const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ManageUsersPage = lazy(() => import('./pages/ManageUsersPage'));
const QuestionBankPage = lazy(() => import('./pages/QuestionBankPage'));
const CurriculumPage = lazy(() => import('./pages/CurriculumPage'));
const SkillsManagerPage = lazy(() => import('./pages/SkillsManagerPage'));
const SystemHealthPage = lazy(() => import('./pages/SystemHealthPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const BillingPage = lazy(() => import('./pages/BillingPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

function ExternalRedirectToLanding() {
  useEffect(() => {
    redirectToLanding();
  }, []);
  return null;
}

function SchoolEntryRoute() {
  if (hasAdminSession()) {
    return <Navigate to="/dashboard" replace />;
  }
  clearAdminSession();
  return <ExternalRedirectToLanding />;
}

function PrivateRoute({ children }) {
  if (!hasAdminSession()) {
    clearAdminSession();
    return <ExternalRedirectToLanding />;
  }
  return children;
}

export default function App() {
  useEffect(() => {
    let icon = document.querySelector("link[rel='icon']");
    if (!icon) {
      icon = document.createElement('link');
      icon.rel = 'icon';
      document.head.appendChild(icon);
    }
    icon.type = 'image/png';
    icon.href = favicon64;
  }, []);

  return (
    <BrowserRouter basename="/school">
      <Toaster position="top-right" toastOptions={{ style: { background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border)' } }} />
      <PageErrorBoundary>
      <Suspense fallback={<div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading...</div>}>
        <Routes>
          <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
          <Route path="/" element={<SchoolEntryRoute />} />
          <Route path="/login" element={<SchoolEntryRoute />} />
          <Route path="/forgot-password" element={<AdminForgotPasswordPage />} />
          <Route path="/dashboard" element={<PrivateRoute><DashboardPage /></PrivateRoute>} />
          <Route path="/users" element={<PrivateRoute><ManageUsersPage /></PrivateRoute>} />
          <Route path="/questions" element={<PrivateRoute><QuestionBankPage /></PrivateRoute>} />
          <Route path="/curriculum" element={<PrivateRoute><CurriculumPage /></PrivateRoute>} />
          <Route path="/skills" element={<PrivateRoute><SkillsManagerPage /></PrivateRoute>} />
          <Route path="/health" element={<PrivateRoute><SystemHealthPage /></PrivateRoute>} />
          <Route path="/analytics" element={<PrivateRoute><AnalyticsPage /></PrivateRoute>} />
          <Route path="/billing" element={<PrivateRoute><BillingPage /></PrivateRoute>} />
          <Route path="/settings" element={<PrivateRoute><SettingsPage /></PrivateRoute>} />

          {/* User CRUD Routes */}
          <Route path="/users/:id/view" element={<PrivateRoute><ViewUserPage /></PrivateRoute>} />
          <Route path="/users/:id/edit" element={<PrivateRoute><EditUserPage /></PrivateRoute>} />
          <Route path="/users/:id/archive" element={<PrivateRoute><ArchiveUserPage /></PrivateRoute>} />

          {/* Problem CRUD Routes */}
          <Route path="/questions/:id/view" element={<PrivateRoute><ViewProblemPage /></PrivateRoute>} />
          <Route path="/questions/:id/edit" element={<PrivateRoute><EditProblemPage /></PrivateRoute>} />
          <Route path="/questions/:id/delete" element={<PrivateRoute><DeleteProblemPage /></PrivateRoute>} />

          {/* Catch-all */}
          <Route path="*" element={<SchoolEntryRoute />} />
        </Routes>
      </Suspense>
      </PageErrorBoundary>
    </BrowserRouter>
  );
}
