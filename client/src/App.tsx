import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { NotificationProvider } from './context/NotificationContext';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { EmployeesPage } from './pages/admin/EmployeesPage';
import { ApprovalsPage } from './pages/admin/ApprovalsPage';
import { AssignmentsPage } from './pages/admin/AssignmentsPage';
import { ReportsPage } from './pages/admin/ReportsPage';
import { EmployeeDashboardPage } from './pages/employee/EmployeeDashboardPage';
import { CustomersPage } from './pages/shared/CustomersPage';
import { CustomerDetailPage } from './pages/shared/CustomerDetailPage';
import { ImportCustomersPage } from './pages/shared/ImportCustomersPage';
import { CallsPage } from './pages/shared/CallsPage';
import { RemindersPage } from './pages/shared/RemindersPage';
import { CalendarPage } from './pages/shared/CalendarPage';
import { AiInsightsPage } from './pages/shared/AiInsightsPage';
import { SettingsPage } from './pages/shared/SettingsPage';

const HomeRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'ADMIN' ? '/admin' : '/dashboard'} replace />;
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <NotificationProvider>
            <BrowserRouter
              future={{
                v7_startTransition: true,
                v7_relativeSplatPath: true,
              }}
            >
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/" element={<HomeRedirect />} />

                <Route
                  element={
                    <ProtectedRoute>
                      <AppLayout />
                    </ProtectedRoute>
                  }
                >
                  {/* Admin-only routes */}
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute allowedRoles={['ADMIN']}>
                        <AdminDashboardPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/employees"
                    element={
                      <ProtectedRoute allowedRoles={['ADMIN']}>
                        <EmployeesPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/approvals"
                    element={
                      <ProtectedRoute allowedRoles={['ADMIN']}>
                        <ApprovalsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/assignments"
                    element={
                      <ProtectedRoute allowedRoles={['ADMIN']}>
                        <AssignmentsPage />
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

                  {/* Employee Dashboard */}
                  <Route
                    path="/dashboard"
                    element={
                      <ProtectedRoute allowedRoles={['EMPLOYEE']}>
                        <EmployeeDashboardPage />
                      </ProtectedRoute>
                    }
                  />

                  {/* Shared Modules */}
                  <Route path="/customers" element={<CustomersPage />} />
                  <Route path="/customers/:id" element={<CustomerDetailPage />} />
                  <Route path="/import" element={<ImportCustomersPage />} />
                  <Route path="/calls" element={<CallsPage />} />
                  <Route path="/reminders" element={<RemindersPage />} />
                  <Route path="/calendar" element={<CalendarPage />} />
                  <Route path="/ai-insights" element={<AiInsightsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                </Route>

                <Route path="*" element={<HomeRedirect />} />
              </Routes>
            </BrowserRouter>
          </NotificationProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};

export default App;
