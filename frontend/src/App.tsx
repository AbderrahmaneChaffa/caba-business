import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { Toaster } from 'react-hot-toast';
import { AuthLayout } from './layouts/AuthLayout';
import Layout from './layouts/Layout';
import { PublicLayout } from './layouts/PublicLayout';
import { Home } from './modules/public/Home';
import {
  GuestOnly,
  RequireAuth,
  RequireModule,
  RequireSuperAdmin,
  RequireVerified,
  RequireWorkspace,
} from './routes/guards';
import { queryClient } from './services/api';
import { AuthProvider } from './services/auth/AuthContext';
import { OfflineProvider } from './services/offline/OfflineContext';
import { PWAProvider } from './services/pwa/PWAContext';
import { UpdateOnNavigation } from './services/pwa/UpdateOnNavigation';
import { WorkspaceProvider } from './services/workspace/WorkspaceContext';
import ErrorBoundary from './shared/components/ErrorBoundary';
import LoadingScreen from './shared/components/LoadingScreen';
import { ThemeProvider } from './shared/hooks/useTheme';
import { I18nProvider } from './shared/i18n/I18nProvider';

// Pages chargées à la demande
const Dashboard = lazy(() =>
  import('./modules/dashboard/Dashboard').then((m) => ({ default: m.Dashboard }))
);
const Profile = lazy(() =>
  import('./modules/profile/Profile').then((m) => ({ default: m.Profile }))
);
const Trips = lazy(() => import('./modules/trips/Trips').then((m) => ({ default: m.Trips })));
const TripPage = lazy(() =>
  import('./modules/trips/TripPage').then((m) => ({ default: m.TripPage }))
);
const TripForm = lazy(() =>
  import('./modules/trips/TripForm').then((m) => ({ default: m.TripForm }))
);
const Suppliers = lazy(() =>
  import('./modules/suppliers/Suppliers').then((m) => ({ default: m.Suppliers }))
);
const SupplierPage = lazy(() =>
  import('./modules/suppliers/SupplierPage').then((m) => ({ default: m.SupplierPage }))
);
const SupplierForm = lazy(() =>
  import('./modules/suppliers/SupplierForm').then((m) => ({ default: m.SupplierForm }))
);
const Products = lazy(() =>
  import('./modules/products/Products').then((m) => ({ default: m.Products }))
);
const ProductPage = lazy(() =>
  import('./modules/products/ProductPage').then((m) => ({ default: m.ProductPage }))
);
const ProductForm = lazy(() =>
  import('./modules/products/ProductForm').then((m) => ({ default: m.ProductForm }))
);
const Reference = lazy(() =>
  import('./modules/reference/Reference').then((m) => ({ default: m.Reference }))
);
const Purchases = lazy(() =>
  import('./modules/purchases/Purchases').then((m) => ({ default: m.Purchases }))
);
const PurchasePage = lazy(() =>
  import('./modules/purchases/PurchasePage').then((m) => ({ default: m.PurchasePage }))
);
const PurchaseForm = lazy(() =>
  import('./modules/purchases/PurchaseForm').then((m) => ({ default: m.PurchaseForm }))
);
const Expenses = lazy(() =>
  import('./modules/expenses/Expenses').then((m) => ({ default: m.Expenses }))
);
const ExpensePage = lazy(() =>
  import('./modules/expenses/ExpensePage').then((m) => ({ default: m.ExpensePage }))
);
const ExpenseForm = lazy(() =>
  import('./modules/expenses/ExpenseForm').then((m) => ({ default: m.ExpenseForm }))
);
const ExchangeRates = lazy(() =>
  import('./modules/exchange-rates/ExchangeRates').then((m) => ({ default: m.ExchangeRates }))
);
const CurrencyExchange = lazy(() =>
  import('./modules/currency-exchange/CurrencyExchange').then((m) => ({
    default: m.CurrencyExchange,
  }))
);
const Inventory = lazy(() =>
  import('./modules/inventory/Inventory').then((m) => ({ default: m.Inventory }))
);
const StockPage = lazy(() =>
  import('./modules/inventory/StockPage').then((m) => ({ default: m.StockPage }))
);
const Invoices = lazy(() =>
  import('./modules/invoices/Invoices').then((m) => ({ default: m.Invoices }))
);
const Sales = lazy(() => import('./modules/sales/Sales').then((m) => ({ default: m.Sales })));
const SalePage = lazy(() =>
  import('./modules/sales/SalePage').then((m) => ({ default: m.SalePage }))
);
const SaleForm = lazy(() =>
  import('./modules/sales/SaleForm').then((m) => ({ default: m.SaleForm }))
);
const Customers = lazy(() =>
  import('./modules/customers/Customers').then((m) => ({ default: m.Customers }))
);
const CustomerPage = lazy(() =>
  import('./modules/customers/CustomerPage').then((m) => ({ default: m.CustomerPage }))
);
const Profitability = lazy(() =>
  import('./modules/profitability/Profitability').then((m) => ({ default: m.Profitability }))
);
const PricePage = lazy(() =>
  import('./modules/profitability/PricePage').then((m) => ({ default: m.PricePage }))
);
const Assistant = lazy(() =>
  import('./modules/assistant/Assistant').then((m) => ({ default: m.Assistant }))
);
const Reports = lazy(() =>
  import('./modules/reports/Reports').then((m) => ({ default: m.Reports }))
);
const ReportPage = lazy(() =>
  import('./modules/reports/ReportPage').then((m) => ({ default: m.ReportPage }))
);
const Store = lazy(() => import('./modules/store/Store').then((m) => ({ default: m.Store })));
const NewListing = lazy(() =>
  import('./modules/store/ListingPage').then((m) => ({ default: m.NewListing }))
);
const ListingPage = lazy(() =>
  import('./modules/store/ListingPage').then((m) => ({ default: m.ListingPage }))
);
const OrderPage = lazy(() =>
  import('./modules/store/OrderPage').then((m) => ({ default: m.OrderPage }))
);
const Subscriptions = lazy(() =>
  import('./modules/subscriptions/Subscriptions').then((m) => ({ default: m.Subscriptions }))
);
const Notifications = lazy(() =>
  import('./modules/notifications/Notifications').then((m) => ({ default: m.Notifications }))
);
const Offline = lazy(() =>
  import('./modules/offline/Offline').then((m) => ({ default: m.Offline }))
);
const Settings = lazy(() =>
  import('./modules/settings/Settings').then((m) => ({ default: m.Settings }))
);
const Team = lazy(() => import('./modules/team/Team').then((m) => ({ default: m.Team })));

// Administration de la plateforme : un seul fichier, que les commerçants ne téléchargent jamais
const Admin = lazy(() => import('./modules/administration/AdminRoutes'));

// Pages publiques de Caba Market : un seul fichier, à part de l'application des commerçants
const Market = lazy(() => import('./modules/market/MarketRoutes'));

// Compte
const Login = lazy(() => import('./modules/auth/Login').then((m) => ({ default: m.Login })));
const Register = lazy(() =>
  import('./modules/auth/Register').then((m) => ({ default: m.Register }))
);
const ForgotPassword = lazy(() =>
  import('./modules/auth/ForgotPassword').then((m) => ({ default: m.ForgotPassword }))
);
const ResetPassword = lazy(() =>
  import('./modules/auth/ResetPassword').then((m) => ({ default: m.ResetPassword }))
);
const EmailVerification = lazy(() =>
  import('./modules/auth/EmailVerification').then((m) => ({ default: m.EmailVerification }))
);
const Invitation = lazy(() =>
  import('./modules/auth/Invitation').then((m) => ({ default: m.Invitation }))
);
const WorkspaceSelect = lazy(() =>
  import('./modules/auth/WorkspaceSelect').then((m) => ({ default: m.WorkspaceSelect }))
);

// États
const NotFound = lazy(() =>
  import('./shared/components/NotFound').then((m) => ({ default: m.NotFound }))
);
const AccessDenied = lazy(() =>
  import('./shared/components/AccessDenied').then((m) => ({ default: m.AccessDenied }))
);

/** Un changement de page repart du haut, sauf vers une ancre (gérée par la page d'accueil). */
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    // « instant » : sinon le défilement animé de la page d'accueil s'applique aussi ici
    if (!hash) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, hash]);
  return null;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <ScrollToTop />
      <UpdateOnNavigation />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Home />} />
        </Route>
        <Route path="market/*" element={<Market />} />

        <Route element={<AuthLayout />}>
          <Route element={<GuestOnly />}>
            <Route path="login" element={<Login />} />
            <Route path="register" element={<Register />} />
            <Route path="forgot-password" element={<ForgotPassword />} />
          </Route>
          {/* Liens reçus par e-mail : utilisables avec ou sans session ouverte */}
          <Route path="reset-password/:token" element={<ResetPassword />} />
          <Route path="verify-email" element={<EmailVerification />} />
          <Route path="invite/:token" element={<Invitation />} />
        </Route>

        <Route element={<RequireAuth />}>
          <Route element={<RequireVerified />}>
            <Route element={<AuthLayout />}>
              <Route path="workspace/select" element={<WorkspaceSelect />} />
            </Route>

            <Route element={<RequireSuperAdmin />}>
              <Route path="admin/*" element={<Admin />} />
            </Route>

            <Route element={<RequireWorkspace />}>
              <Route element={<Layout />}>
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="profile" element={<Profile />} />

                <Route element={<RequireModule href="/assistant" />}>
                  <Route path="assistant" element={<Assistant />} />
                </Route>
                {/* Ancienne adresse, encore dans des favoris */}
                <Route path="voice-assistant" element={<Navigate to="/assistant" replace />} />
                <Route element={<RequireModule href="/trips" />}>
                  <Route path="trips" element={<Trips />} />
                  <Route path="trips/new" element={<TripForm />} />
                  <Route path="trips/:id" element={<TripPage />} />
                  <Route path="trips/:id/edit" element={<TripForm />} />
                </Route>
                <Route element={<RequireModule href="/purchases" />}>
                  <Route path="purchases" element={<Purchases />} />
                  <Route path="purchases/new" element={<PurchaseForm />} />
                  <Route path="purchases/:id" element={<PurchasePage />} />
                  <Route path="purchases/:id/edit" element={<PurchaseForm />} />
                </Route>
                <Route element={<RequireModule href="/expenses" />}>
                  <Route path="expenses" element={<Expenses />} />
                  <Route path="expenses/new" element={<ExpenseForm />} />
                  <Route path="expenses/:id" element={<ExpensePage />} />
                  <Route path="expenses/:id/edit" element={<ExpenseForm />} />
                </Route>
                <Route element={<RequireModule href="/suppliers" />}>
                  <Route path="suppliers" element={<Suppliers />} />
                  <Route path="suppliers/new" element={<SupplierForm />} />
                  <Route path="suppliers/:id" element={<SupplierPage />} />
                  <Route path="suppliers/:id/edit" element={<SupplierForm />} />
                </Route>
                <Route element={<RequireModule href="/products" />}>
                  <Route path="products" element={<Products />} />
                  <Route path="products/new" element={<ProductForm />} />
                  <Route path="products/:id" element={<ProductPage />} />
                  <Route path="products/:id/edit" element={<ProductForm />} />
                </Route>
                <Route element={<RequireModule href="/exchange-rates" />}>
                  <Route path="exchange-rates" element={<ExchangeRates />} />
                </Route>
                <Route element={<RequireModule href="/currency-exchange" />}>
                  <Route path="currency-exchange" element={<CurrencyExchange />} />
                </Route>
                <Route element={<RequireModule href="/inventory" />}>
                  <Route path="inventory" element={<Inventory />} />
                  <Route path="inventory/:id" element={<StockPage />} />
                </Route>
                <Route element={<RequireModule href="/sales" />}>
                  <Route path="sales" element={<Sales />} />
                  <Route path="sales/new" element={<SaleForm />} />
                  <Route path="sales/:id" element={<SalePage />} />
                  <Route path="sales/:id/edit" element={<SaleForm />} />
                </Route>
                <Route element={<RequireModule href="/store" />}>
                  <Route path="store" element={<Store />} />
                  <Route path="store/listings/new" element={<NewListing />} />
                  <Route path="store/listings/:id" element={<ListingPage />} />
                  {/* Adresse des e-mails */}
                  <Route
                    path="store/orders"
                    element={<Navigate to="/store?tab=orders" replace />}
                  />
                  <Route path="store/orders/:id" element={<OrderPage />} />
                </Route>
                <Route element={<RequireModule href="/invoices" />}>
                  <Route path="invoices" element={<Invoices />} />
                </Route>
                <Route element={<RequireModule href="/customers" />}>
                  <Route path="customers" element={<Customers />} />
                  <Route path="customers/:id" element={<CustomerPage />} />
                </Route>
                <Route element={<RequireModule href="/profitability" />}>
                  <Route path="profitability" element={<Profitability />} />
                  <Route path="profitability/prices/:id" element={<PricePage />} />
                </Route>
                <Route element={<RequireModule href="/reports" />}>
                  <Route path="reports" element={<Reports />} />
                  <Route path="reports/:report" element={<ReportPage />} />
                </Route>
                <Route path="reference" element={<Reference />} />
                <Route path="notifications" element={<Notifications />} />
                <Route element={<RequireModule href="/offline" />}>
                  <Route path="offline" element={<Offline />} />
                </Route>
                <Route element={<RequireModule href="/team" />}>
                  <Route path="team" element={<Team />} />
                </Route>
                <Route element={<RequireModule href="/settings" />}>
                  <Route path="settings" element={<Settings />} />
                </Route>
                <Route element={<RequireModule href="/subscriptions" />}>
                  <Route path="subscriptions" element={<Subscriptions />} />
                </Route>
              </Route>
            </Route>
          </Route>
        </Route>

        <Route path="403" element={<AccessDenied />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <I18nProvider>
            <PWAProvider>
              <BrowserRouter>
                <AuthProvider>
                  <WorkspaceProvider>
                    <OfflineProvider>
                      <AppRoutes />
                    </OfflineProvider>
                  </WorkspaceProvider>
                </AuthProvider>
              </BrowserRouter>
              <Toaster
                position="top-center"
                toastOptions={{ duration: 4000, className: 'text-sm' }}
              />
            </PWAProvider>
          </I18nProvider>
        </ThemeProvider>
        {import.meta.env.DEV && import.meta.env.VITE_QUERY_DEVTOOLS === 'true' && (
          <ReactQueryDevtools initialIsOpen={false} buttonPosition="bottom-right" />
        )}
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
