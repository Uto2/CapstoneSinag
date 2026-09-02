import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import AdminForgotPasswordPage from './pages/AdminForgotPasswordPage';
import DashboardPage from './pages/DashboardPage';
import ManageUsersPage from './pages/ManageUsersPage';
import AIReviewQueuePage from './pages/AIReviewQueuePage';
import QuestionBankPage from './pages/QuestionBankPage';
import CurriculumPage from './pages/CurriculumPage';
import SystemHealthPage from './pages/SystemHealthPage';
import ClassManagementPage from './pages/ClassManagementPage';
import AnalyticsPage from './pages/AnalyticsPage';
import { ViewUserPage, EditUserPage, DeleteUserPage } from './pages/crud/UserCrudPages';
import { EditClassPage, DeleteClassPage } from './pages/crud/ClassCrudPages';
import { ViewProblemPage, EditProblemPage, DeleteProblemPage } from './pages/crud/ProblemCrudPages';
import AIReviewPage from './pages/crud/AIReviewPage';
import SettingsPage from './pages/SettingsPage';
import { Toaster } from 'react-hot-toast';
import { jwtDecode } from 'jwt-decode';

function PrivateRoute({ children }) {
  const token = localStorage.getItem('sinag_admin_token');
  if (!token) return <Navigate to="/login" replace />;
  try {
    const decoded = jwtDecode(token);
    if (decoded.exp * 1000 < Date.now()) {
      localStorage.removeItem('sinag_admin_token');
      localStorage.removeItem('sinag_admin_username');
      return <Navigate to="/login" replace />;
    }
  } catch (e) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <Toaster position="top-right" toastOptions={{ style: { background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border)' } }} />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<AdminForgotPasswordPage />} />
        <Route path="/dashboard" element={<PrivateRoute><DashboardPage /></PrivateRoute>} />
        <Route path="/users" element={<PrivateRoute><ManageUsersPage /></PrivateRoute>} />
        <Route path="/review" element={<PrivateRoute><AIReviewQueuePage /></PrivateRoute>} />
        <Route path="/questions" element={<PrivateRoute><QuestionBankPage /></PrivateRoute>} />
        <Route path="/curriculum" element={<PrivateRoute><CurriculumPage /></PrivateRoute>} />
        <Route path="/health" element={<PrivateRoute><SystemHealthPage /></PrivateRoute>} />
        <Route path="/classes" element={<PrivateRoute><ClassManagementPage /></PrivateRoute>} />
        <Route path="/analytics" element={<PrivateRoute><AnalyticsPage /></PrivateRoute>} />
        <Route path="/settings" element={<PrivateRoute><SettingsPage /></PrivateRoute>} />
        
        {/* Verification Route */}
        <Route path="/verification/review/:id" element={<PrivateRoute><AIReviewPage /></PrivateRoute>} />
        
        {/* User CRUD Routes */}
        <Route path="/users/:id/view" element={<PrivateRoute><ViewUserPage /></PrivateRoute>} />
        <Route path="/users/:id/edit" element={<PrivateRoute><EditUserPage /></PrivateRoute>} />
        <Route path="/users/:id/delete" element={<PrivateRoute><DeleteUserPage /></PrivateRoute>} />

        {/* Class CRUD Routes */}
        <Route path="/classes/:id/edit" element={<PrivateRoute><EditClassPage /></PrivateRoute>} />
        <Route path="/classes/:id/delete" element={<PrivateRoute><DeleteClassPage /></PrivateRoute>} />

        {/* Problem CRUD Routes */}
        <Route path="/questions/:id/view" element={<PrivateRoute><ViewProblemPage /></PrivateRoute>} />
        <Route path="/questions/:id/edit" element={<PrivateRoute><EditProblemPage /></PrivateRoute>} />
        <Route path="/questions/:id/delete" element={<PrivateRoute><DeleteProblemPage /></PrivateRoute>} />
        
        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
