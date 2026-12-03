import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginPage } from './components/LoginPage';
import { AdminPortal } from './components/AdminPortal';
import { SecurityPortal } from './components/SecurityPortal';
import { ResidentPortal } from './components/ResidentPortal';
import { ToastContainer } from './components/ui/Primitives';

const RoleHomePath: Record<'ADMIN' | 'SECURITY' | 'RESIDENT', string> = {
  ADMIN: '/admin',
  SECURITY: '/security',
  RESIDENT: '/resident',
};

const ProtectedRoute: React.FC<{
  allowedRole: 'ADMIN' | 'SECURITY' | 'RESIDENT';
  children: React.ReactNode;
}> = ({ allowedRole, children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#101C35] text-white">
        <div className="flex items-center gap-3 text-sm font-semibold">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-[#3B82F6]" />
          Verifying SocietySphere session...
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== allowedRole) return <Navigate to={RoleHomePath[user.role]} replace />;
  return <>{children}</>;
};

const AppRoutes: React.FC = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#101C35] text-white">
        <div className="flex items-center gap-3 text-sm font-semibold">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-[#3B82F6]" />
          Loading SocietySphere...
        </div>
      </div>
    );
  }

  return (
    <>
      <Routes>
        <Route
          path="/login"
          element={user ? <Navigate to={RoleHomePath[user.role]} replace /> : <LoginPage />}
        />
        <Route
          path="/admin/*"
          element={
            <ProtectedRoute allowedRole="ADMIN">
              <AdminPortal />
            </ProtectedRoute>
          }
        />
        <Route
          path="/security/*"
          element={
            <ProtectedRoute allowedRole="SECURITY">
              <SecurityPortal />
            </ProtectedRoute>
          }
        />
        <Route
          path="/resident/*"
          element={
            <ProtectedRoute allowedRole="RESIDENT">
              <ResidentPortal />
            </ProtectedRoute>
          }
        />
        <Route
          path="*"
          element={<Navigate to={user ? RoleHomePath[user.role] : '/login'} replace />}
        />
      </Routes>
      <ToastContainer />
    </>
  );
};

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
