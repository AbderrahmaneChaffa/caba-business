import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './services/api/queryClient';
import { AuthProvider } from './services/auth/AuthContext';
import { WorkspaceProvider } from './services/workspace/WorkspaceContext';
import { ThemeProvider } from './shared/hooks/useTheme';
import { RTLProvider } from './shared/hooks/useRTL';
import { PWAProvider } from './services/pwa/PWAContext';
import Layout from './layouts/Layout';
import LoadingScreen from './shared/components/LoadingScreen';
import ErrorBoundary from './shared/components/ErrorBoundary';

// Lazy load route components with named exports
const Dashboard = lazy(() => import('./modules/dashboard/Dashboard').then(m => ({ default: m.Dashboard })));
const Trips = lazy(() => import('./modules/trips/Trips').then(m => ({ default: m.Trips })));
const Suppliers = lazy(() => import('./modules/suppliers/Suppliers').then(m => ({ default: m.Suppliers })));
const Products = lazy(() => import('./modules/products/Products').then(m => ({ default: m.Products })));
const Purchases = lazy(() => import('./modules/purchases/Purchases').then(m => ({ default: m.Purchases })));
const Expenses = lazy(() => import('./modules/expenses/Expenses').then(m => ({ default: m.Expenses })));
const ExchangeRates = lazy(() => import('./modules/exchange-rates/ExchangeRates').then(m => ({ default: m.ExchangeRates })));
const CurrencyExchange = lazy(() => import('./modules/currency-exchange/CurrencyExchange').then(m => ({ default: m.CurrencyExchange })));
const Inventory = lazy(() => import('./modules/inventory/Inventory').then(m => ({ default: m.Inventory })));
const Sales = lazy(() => import('./modules/sales/Sales').then(m => ({ default: m.Sales })));
const Customers = lazy(() => import('./modules/customers/Customers').then(m => ({ default: m.Customers })));
const Profitability = lazy(() => import('./modules/profitability/Profitability').then(m => ({ default: m.Profitability })));
const VoiceAssistant = lazy(() => import('./modules/voice-assistant/VoiceAssistant').then(m => ({ default: m.VoiceAssistant })));
const Reports = lazy(() => import('./modules/reports/Reports').then(m => ({ default: m.Reports })));
const Subscriptions = lazy(() => import('./modules/subscriptions/Subscriptions').then(m => ({ default: m.Subscriptions })));
const Settings = lazy(() => import('./modules/settings/Settings').then(m => ({ default: m.Settings })));
const Administration = lazy(() => import('./modules/administration/Administration').then(m => ({ default: m.Administration })));

// Auth pages
const Login = lazy(() => import('./modules/auth/Login').then(m => ({ default: m.Login })));
const Register = lazy(() => import('./modules/auth/Register').then(m => ({ default: m.Register })));
const ForgotPassword = lazy(() => import('./modules/auth/ForgotPassword').then(m => ({ default: m.ForgotPassword })));
const ResetPassword = lazy(() => import('./modules/auth/ResetPassword').then(m => ({ default: m.ResetPassword })));
const EmailVerification = lazy(() => import('./modules/auth/EmailVerification').then(m => ({ default: m.EmailVerification })));
const WorkspaceSelect = lazy(() => import('./modules/auth/WorkspaceSelect').then(m => ({ default: m.WorkspaceSelect })));

// Error pages
const NotFound = lazy(() => import('./shared/components/NotFound').then(m => ({ default: m.NotFound })));
const AccessDenied = lazy(() => import('./shared/components/AccessDenied').then(m => ({ default: m.AccessDenied })));

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RTLProvider>
          <PWAProvider>
            <AuthProvider>
              <WorkspaceProvider>
                <ErrorBoundary>
                  <BrowserRouter>
                    <Suspense fallback={<LoadingScreen />}>
                      <Routes>
                        {/* Public routes */}
                        <Route path="/login" element={<Login />} />
                        <Route path="/register" element={<Register />} />
                        <Route path="/forgot-password" element={<ForgotPassword />} />
                        <Route path="/reset-password/:token" element={<ResetPassword />} />
                        <Route path="/verify-email/:token" element={<EmailVerification />} />
                        <Route path="/workspace/select" element={<WorkspaceSelect />} />

                        {/* Protected routes */}
                        <Route element={<Layout />}>
                          <Route path="/" element={<Navigate to="/dashboard" replace />} />
                          <Route path="dashboard" element={<Dashboard />} />

                          {/* Business modules */}
                          <Route path="trips" element={<Trips />} />
                          <Route path="suppliers" element={<Suppliers />} />
                          <Route path="products" element={<Products />} />
                          <Route path="purchases" element={<Purchases />} />
                          <Route path="expenses" element={<Expenses />} />
                          <Route path="exchange-rates" element={<ExchangeRates />} />
                          <Route path="currency-exchange" element={<CurrencyExchange />} />
                          <Route path="inventory" element={<Inventory />} />
                          <Route path="sales" element={<Sales />} />
                          <Route path="customers" element={<Customers />} />
                          <Route path="profitability" element={<Profitability />} />
                          <Route path="voice-assistant" element={<VoiceAssistant />} />
                          <Route path="reports" element={<Reports />} />
                          <Route path="subscriptions" element={<Subscriptions />} />
                          <Route path="settings" element={<Settings />} />

                          {/* Admin */}
                          <Route path="admin/*" element={<Administration />} />
                        </Route>

                        {/* Error pages */}
                        <Route path="/404" element={<NotFound />} />
                        <Route path="/403" element={<AccessDenied />} />
                        <Route path="*" element={<Navigate to="/404" replace />} />
                      </Routes>
                    </Suspense>
                  </BrowserRouter>
                </ErrorBoundary>
              </WorkspaceProvider>
            </AuthProvider>
          </PWAProvider>
        </RTLProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;