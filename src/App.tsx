import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { SetupModal } from './components/common/SetupModal';
import { AiChatDrawer } from './components/common/AiChatDrawer';
import { ToastContainer } from './components/common/ToastContainer';
import { AuthPage } from './pages/AuthPage';
import { LogoutPage } from './pages/LogoutPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { DashboardPage } from './pages/DashboardPage';
import { ClaimsPage } from './pages/ClaimsPage';
import { PartsPage } from './pages/PartsPage';
import { MechanicsPage } from './pages/MechanicsPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { VehiclesPage } from './pages/VehiclesPage';
import { DraftsPage } from './pages/DraftsPage';
import { AdjusterPage } from './pages/AdjusterPage';
import { SettingsPage } from './pages/SettingsPage';

const ProtectedRoute: React.FC<{ children: React.ReactNode; allowWithoutOnboarding?: boolean }> = ({
  children,
  allowWithoutOnboarding = false,
}) => {
  const { authUser, authLoading, profile, vehicles } = useApp();

  if (authLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#FAF8F3] text-slate-700 dark:bg-obsidian-950 dark:text-slate-300">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-gold-600 border-t-transparent" />
          <span className="text-xs font-semibold text-slate-500">Loading AutoScan AI…</span>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return <Navigate to="/login" replace />;
  }

  const profileFieldsComplete = Boolean(
    profile?.onboardingComplete &&
      profile.displayName?.trim() &&
      profile.phone?.trim() &&
      profile.licenseNumber?.trim() &&
      vehicles.length > 0 &&
      vehicles[0]?.plateNumber?.trim() &&
      vehicles[0]?.policy?.policyNumber?.trim()
  );

  if (!allowWithoutOnboarding && !profileFieldsComplete) {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
};

const AppRoutes: React.FC = () => (
  <Routes>
    <Route path="/login" element={<AuthPage initialMode="login" />} />
    <Route path="/signup" element={<AuthPage initialMode="signup" />} />
    <Route path="/logout" element={<LogoutPage />} />
    <Route
      path="/onboarding"
      element={
        <ProtectedRoute allowWithoutOnboarding>
          <OnboardingPage />
        </ProtectedRoute>
      }
    />
    <Route
      path="/vehicles/new"
      element={
        <ProtectedRoute allowWithoutOnboarding>
          <OnboardingPage isAddVehicleMode />
        </ProtectedRoute>
      }
    />
    <Route
      path="/dashboard"
      element={
        <ProtectedRoute>
          <AppShell>
            <DashboardPage />
          </AppShell>
        </ProtectedRoute>
      }
    />
    <Route
      path="/claims"
      element={
        <ProtectedRoute>
          <AppShell>
            <ClaimsPage />
          </AppShell>
        </ProtectedRoute>
      }
    />
    <Route
      path="/parts"
      element={
        <ProtectedRoute>
          <AppShell>
            <PartsPage />
          </AppShell>
        </ProtectedRoute>
      }
    />
    <Route
      path="/mechanics"
      element={
        <ProtectedRoute>
          <AppShell>
            <MechanicsPage />
          </AppShell>
        </ProtectedRoute>
      }
    />
    <Route
      path="/documents"
      element={
        <ProtectedRoute>
          <AppShell>
            <DocumentsPage />
          </AppShell>
        </ProtectedRoute>
      }
    />
    <Route
      path="/vehicles"
      element={
        <ProtectedRoute allowWithoutOnboarding>
          <AppShell>
            <VehiclesPage />
          </AppShell>
        </ProtectedRoute>
      }
    />
    <Route
      path="/drafts"
      element={
        <ProtectedRoute>
          <AppShell>
            <DraftsPage />
          </AppShell>
        </ProtectedRoute>
      }
    />
    <Route
      path="/adjuster"
      element={
        <ProtectedRoute>
          <AppShell>
            <AdjusterPage />
          </AppShell>
        </ProtectedRoute>
      }
    />
    <Route
      path="/settings"
      element={
        <ProtectedRoute allowWithoutOnboarding>
          <AppShell>
            <SettingsPage />
          </AppShell>
        </ProtectedRoute>
      }
    />
    <Route path="*" element={<Navigate to="/dashboard" replace />} />
  </Routes>
);

export function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppRoutes />
        <AiChatDrawer />
        <SetupModal />
        <ToastContainer />
      </BrowserRouter>
    </AppProvider>
  );
}

export default App;
