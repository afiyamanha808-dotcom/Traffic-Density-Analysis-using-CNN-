import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute({ role }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <div className="app-loading" role="status">Checking session...</div>;
  if (!user) {
    const loginRole = role || 'user';
    return <Navigate to={`/login/${loginRole}`} replace state={{ from: location.pathname }} />;
  }
  if (role && user.role !== role) {
    return <Navigate to={`/${user.role}/dashboard`} replace />;
  }
  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { user, loading } = useAuth();
  if (loading) return <div className="app-loading" role="status">Checking session...</div>;
  if (user) return <Navigate to={`/${user.role}/dashboard`} replace />;
  return <Outlet />;
}
