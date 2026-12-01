import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute';
import PortalLayout from './components/layouts/PortalLayout';
import WelcomePage from './pages/WelcomePage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { AdminDashboardPage, UserDashboardPage } from './pages/DashboardPages';
import AdminUploadPage from './pages/AdminUploadPage';
import AnalysisResultPage from './pages/AnalysisResultPage';
import { AnalysisHistoryPage, FeedbackPage, ModelSettingsPage, UserManagementPage } from './pages/RecordsPages';
import { RoutePlannerPage, TrafficMapPage } from './pages/TrafficMapPages';
import './App.css';

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<WelcomePage />} />
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login/:role" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>
          <Route element={<ProtectedRoute role="admin" />}>
            <Route path="/admin" element={<PortalLayout role="admin" />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboardPage />} />
              <Route path="upload" element={<AdminUploadPage />} />
              <Route path="history" element={<AnalysisHistoryPage role="admin" />} />
              <Route path="analysis/:analysisId" element={<AnalysisResultPage />} />
              <Route path="map" element={<TrafficMapPage />} />
              <Route path="users" element={<UserManagementPage />} />
              <Route path="feedback" element={<FeedbackPage role="admin" />} />
              <Route path="settings" element={<ModelSettingsPage />} />
            </Route>
          </Route>
          <Route element={<ProtectedRoute role="user" />}>
            <Route path="/user" element={<PortalLayout role="user" />}>
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={<UserDashboardPage />} />
              <Route path="routes" element={<RoutePlannerPage />} />
              <Route path="map" element={<TrafficMapPage />} />
              <Route path="history" element={<AnalysisHistoryPage role="user" />} />
              <Route path="analysis/:analysisId" element={<AnalysisResultPage />} />
              <Route path="feedback" element={<FeedbackPage role="user" />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
