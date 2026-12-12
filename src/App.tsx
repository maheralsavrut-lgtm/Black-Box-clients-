import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { I18nProvider } from './context/I18nContext';
import { AuthProvider } from './context/AuthContext';
import { AppShell } from './components/AppShell';
import { ProtectedRoute, PublicOnlyRoute } from './components/RouteGuards';
import { normalizeErrorPageCode } from './pages/errorCatalog';
import { ErrorPage } from './pages/ErrorPage';

const SignInPage = lazy(() =>
  import('./pages/SignInPage').then((m) => ({ default: m.SignInPage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const SettingsLayout = lazy(() =>
  import('./pages/SettingsLayout').then((m) => ({ default: m.SettingsLayout }))
);
const ProfileSettingsPage = lazy(() =>
  import('./pages/ProfileSettingsPage').then((m) => ({ default: m.ProfileSettingsPage }))
);
const UsernameSettingsPage = lazy(() =>
  import('./pages/UsernameSettingsPage').then((m) => ({ default: m.UsernameSettingsPage }))
);
const PreferencesSettingsPage = lazy(() =>
  import('./pages/PreferencesSettingsPage').then((m) => ({ default: m.PreferencesSettingsPage }))
);
const SessionsSettingsPage = lazy(() =>
  import('./pages/SessionsSettingsPage').then((m) => ({ default: m.SessionsSettingsPage }))
);
const SecuritySettingsPage = lazy(() =>
  import('./pages/SecuritySettingsPage').then((m) => ({ default: m.SecuritySettingsPage }))
);
const PublicProfilePage = lazy(() =>
  import('./pages/PublicProfilePage').then((m) => ({ default: m.PublicProfilePage }))
);
const PrivacyPolicyPage = lazy(() =>
  import('./pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsOfUsePage = lazy(() =>
  import('./pages/TermsOfUsePage').then((m) => ({ default: m.TermsOfUsePage }))
);
const SupportPage = lazy(() =>
  import('./pages/SupportPage').then((m) => ({ default: m.SupportPage }))
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage }))
);

const ErrorRouteResolver: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  return <ErrorPage statusCode={normalizeErrorPageCode(code)} />;
};

const RouteFallback: React.FC = () => (
  <div className="flex-1 flex items-center justify-center py-24">
    <Loader2 className="w-7 h-7 animate-spin text-[#3B82F6]" />
  </div>
);

export default function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppShell>
              <ErrorBoundary useFullErrorPage>
                <Suspense fallback={<RouteFallback />}>
                  <Routes>
                    <Route
                      path="/"
                      element={
                        <PublicOnlyRoute>
                          <SignInPage />
                        </PublicOnlyRoute>
                      }
                    />

                    <Route path="/register" element={<Navigate to="/" replace />} />
                    <Route path="/forgot-password" element={<Navigate to="/" replace />} />
                    <Route path="/verify-email" element={<Navigate to="/" replace />} />
                    <Route path="/login" element={<Navigate to="/" replace />} />
                    <Route path="/logout" element={<Navigate to="/" replace />} />

                    <Route
                      path="/dashboard"
                      element={
                        <ProtectedRoute>
                          <DashboardPage />
                        </ProtectedRoute>
                      }
                    />

                    <Route
                      path="/settings"
                      element={<Navigate to="/settings/profile" replace />}
                    />

                    <Route
                      path="/settings/profile"
                      element={
                        <ProtectedRoute>
                          <SettingsLayout>
                            <ProfileSettingsPage />
                          </SettingsLayout>
                        </ProtectedRoute>
                      }
                    />

                    <Route
                      path="/settings/username"
                      element={
                        <ProtectedRoute>
                          <SettingsLayout>
                            <UsernameSettingsPage />
                          </SettingsLayout>
                        </ProtectedRoute>
                      }
                    />

                    <Route
                      path="/settings/security"
                      element={
                        <ProtectedRoute>
                          <SettingsLayout>
                            <SecuritySettingsPage />
                          </SettingsLayout>
                        </ProtectedRoute>
                      }
                    />

                    <Route
                      path="/settings/sessions"
                      element={
                        <ProtectedRoute>
                          <SettingsLayout>
                            <SessionsSettingsPage />
                          </SettingsLayout>
                        </ProtectedRoute>
                      }
                    />

                    <Route
                      path="/settings/preferences"
                      element={
                        <ProtectedRoute>
                          <SettingsLayout>
                            <PreferencesSettingsPage />
                          </SettingsLayout>
                        </ProtectedRoute>
                      }
                    />

                    <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
                    <Route path="/terms-of-use" element={<TermsOfUsePage />} />
                    <Route path="/support" element={<SupportPage />} />

                    <Route path="/error/:code" element={<ErrorRouteResolver />} />

                    <Route path="/api/*" element={<NotFoundPage />} />
                    <Route path="/admin/*" element={<NotFoundPage />} />
                    <Route path="/assets/*" element={<NotFoundPage />} />

                    <Route path="/:username" element={<PublicProfilePage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Suspense>
              </ErrorBoundary>
            </AppShell>
          </BrowserRouter>
        </AuthProvider>
      </I18nProvider>
    </ErrorBoundary>
  );
}
