import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { OmniLogiXStoreProvider } from './store/OmniLogiXContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AiChatbotWidget } from './components/shared/AiChatbotWidget';
import { CookieConsentBanner } from './components/shared/CookieConsentBanner';
import { PageLoadingScreen } from './components/ui/PageLoadingScreen';

// Lazy-loaded pages per portal for faster initial bundle load
const HomePage = lazy(() =>
  import('./pages/public/HomePage').then((m) => ({ default: m.HomePage })),
);
const HubNetworkPage = lazy(() =>
  import('./pages/public/HubNetworkPage').then((m) => ({ default: m.HubNetworkPage })),
);
const WaybillTrackingPage = lazy(() =>
  import('./pages/public/WaybillTrackingPage').then((m) => ({
    default: m.WaybillTrackingPage,
  })),
);
const QuoteEstimatorPage = lazy(() =>
  import('./pages/public/QuoteEstimatorPage').then((m) => ({
    default: m.QuoteEstimatorPage,
  })),
);
const NewsListPage = lazy(() =>
  import('./pages/public/NewsListPage').then((m) => ({
    default: m.NewsListPage,
  })),
);
const NewsDetailPage = lazy(() =>
  import('./pages/public/NewsDetailPage').then((m) => ({
    default: m.NewsDetailPage,
  })),
);
const CookiePolicyPage = lazy(() =>
  import('./pages/public/CookiePolicyPage').then((m) => ({
    default: m.CookiePolicyPage,
  })),
);

const LoginPage = lazy(() =>
  import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import('./pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);

const CustomerDashboardPage = lazy(() =>
  import('./pages/portal/CustomerDashboardPage').then((m) => ({
    default: m.CustomerDashboardPage,
  })),
);
const CreateOrderPage = lazy(() =>
  import('./pages/portal/CreateOrderPage').then((m) => ({ default: m.CreateOrderPage })),
);
const BulkImportPage = lazy(() =>
  import('./pages/portal/BulkImportPage').then((m) => ({ default: m.BulkImportPage })),
);
const OrdersManagePage = lazy(() =>
  import('./pages/portal/OrdersManagePage').then((m) => ({ default: m.OrdersManagePage })),
);
const CustomerCodPage = lazy(() =>
  import('./pages/portal/CustomerCodPage').then((m) => ({ default: m.CustomerCodPage })),
);
const AddressesPage = lazy(() =>
  import('./pages/portal/AddressesPage').then((m) => ({ default: m.AddressesPage })),
);

const HubScanPage = lazy(() =>
  import('./pages/ops/HubScanPage').then((m) => ({ default: m.HubScanPage })),
);
const ManifestsPage = lazy(() =>
  import('./pages/ops/ManifestsPage').then((m) => ({ default: m.ManifestsPage })),
);
const DispatchPage = lazy(() =>
  import('./pages/ops/DispatchPage').then((m) => ({ default: m.DispatchPage })),
);
const FailedOrdersPage = lazy(() =>
  import('./pages/ops/FailedOrdersPage').then((m) => ({ default: m.FailedOrdersPage })),
);

const DriverTasksPage = lazy(() =>
  import('./pages/driver/DriverTasksPage').then((m) => ({ default: m.DriverTasksPage })),
);
const DriverRouteSelectPage = lazy(() =>
  import('./pages/driver/DriverRouteSelectPage').then((m) => ({
    default: m.DriverRouteSelectPage,
  })),
);

const AdminDashboardPage = lazy(() =>
  import('./pages/admin/AdminDashboardPage').then((m) => ({
    default: m.AdminDashboardPage,
  })),
);
const AdminProvincesHubsPage = lazy(() =>
  import('./pages/admin/AdminProvincesHubsPage').then((m) => ({
    default: m.AdminProvincesHubsPage,
  })),
);
const AdminFleetDriversPage = lazy(() =>
  import('./pages/admin/AdminFleetDriversPage').then((m) => ({
    default: m.AdminFleetDriversPage,
  })),
);
const AdminPricingPage = lazy(() =>
  import('./pages/admin/AdminPricingPage').then((m) => ({ default: m.AdminPricingPage })),
);
const AdminCodSettlementsPage = lazy(() =>
  import('./pages/admin/AdminCodSettlementsPage').then((m) => ({
    default: m.AdminCodSettlementsPage,
  })),
);
const AdminAiSettingsPage = lazy(() =>
  import('./pages/admin/AdminAiSettingsPage').then((m) => ({
    default: m.AdminAiSettingsPage,
  })),
);
const AdminContentPage = lazy(() =>
  import('./pages/admin/AdminContentPage').then((m) => ({
    default: m.AdminContentPage,
  })),
);

function RouteLoadingFallback() {
  return (
    <PageLoadingScreen
      variant="route"
      label="Đang tải trang Super Fast Delivery..."
    />
  );
}

function RouteReadySignal({ onReady }: { onReady?: () => void }) {
  useEffect(() => {
    onReady?.();
  }, [onReady]);
  return null;
}

function BootSplashOverlay({
  routeReady,
  visible,
  fading,
}: {
  routeReady: boolean;
  visible: boolean;
  fading: boolean;
}) {
  useEffect(() => {
    const htmlSplash = document.getElementById('sfd-boot-splash');
    if (htmlSplash) {
      htmlSplash.remove();
    }
  }, []);

  if (!visible) return null;

  return (
    <PageLoadingScreen
      variant="boot"
      label="Đang khởi động Super Fast Delivery..."
      className={
        fading && routeReady ? 'pointer-events-none opacity-0' : 'opacity-100'
      }
    />
  );
}

export function AppRoutes({
  suppressFallback = false,
  onReady,
}: {
  suppressFallback?: boolean;
  onReady?: () => void;
} = {}) {
  return (
    <Suspense fallback={suppressFallback ? null : <RouteLoadingFallback />}>
      <Routes>
        {/* Public Portal */}
        <Route path="/" element={<HomePage />} />
        <Route path="/mang-luoi-buu-cuc" element={<HubNetworkPage />} />
        <Route path="/tra-cuu" element={<WaybillTrackingPage />} />
        <Route path="/tra-cuu/:waybillCode" element={<WaybillTrackingPage />} />
        <Route path="/uoc-tinh-cuoc" element={<QuoteEstimatorPage />} />
        <Route path="/tin-tuc" element={<NewsListPage />} />
        <Route path="/tin-tuc/:slug" element={<NewsDetailPage />} />
        <Route path="/chinh-sach-cookie" element={<CookiePolicyPage />} />

        {/* Auth */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* Customer Portal (2A - 2F) */}
        <Route path="/portal" element={<Navigate to="/portal/dashboard" replace />} />
        <Route
          path="/portal/dashboard"
          element={
            <ProtectedRoute allowedRoles={['CUSTOMER']}>
              <CustomerDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/portal/orders/create"
          element={
            <ProtectedRoute allowedRoles={['CUSTOMER']}>
              <CreateOrderPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/portal/orders/import"
          element={
            <ProtectedRoute allowedRoles={['CUSTOMER']}>
              <BulkImportPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/portal/orders"
          element={
            <ProtectedRoute allowedRoles={['CUSTOMER']}>
              <OrdersManagePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/portal/orders/:id"
          element={
            <ProtectedRoute allowedRoles={['CUSTOMER']}>
              <OrdersManagePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/portal/cod-settlements"
          element={
            <ProtectedRoute allowedRoles={['CUSTOMER']}>
              <CustomerCodPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/portal/cod-debt"
          element={<Navigate to="/portal/cod-settlements" replace />}
        />
        <Route
          path="/portal/addresses"
          element={
            <ProtectedRoute allowedRoles={['CUSTOMER']}>
              <AddressesPage />
            </ProtectedRoute>
          }
        />

        {/* Operations & Hub Dispatch (3A - 3D) */}
        <Route path="/ops" element={<Navigate to="/ops/hub-scan" replace />} />
        <Route
          path="/ops/hub-scan"
          element={
            <ProtectedRoute allowedRoles={['OPERATIONS_STAFF', 'ADMIN']}>
              <HubScanPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ops/manifests"
          element={
            <ProtectedRoute allowedRoles={['OPERATIONS_STAFF', 'ADMIN']}>
              <ManifestsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ops/dispatch"
          element={
            <ProtectedRoute allowedRoles={['OPERATIONS_STAFF', 'ADMIN']}>
              <DispatchPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/ops/failed-orders"
          element={
            <ProtectedRoute allowedRoles={['OPERATIONS_STAFF', 'ADMIN']}>
              <FailedOrdersPage />
            </ProtectedRoute>
          }
        />

        {/* Driver Desktop Portal (4A-Desktop & 4B-Desktop) */}
        <Route path="/driver" element={<Navigate to="/driver/tasks" replace />} />
        <Route
          path="/driver/tasks"
          element={
            <ProtectedRoute allowedRoles={['DRIVER']}>
              <DriverTasksPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/driver/tasks/:legId"
          element={
            <ProtectedRoute allowedRoles={['DRIVER']}>
              <DriverRouteSelectPage />
            </ProtectedRoute>
          }
        />

        {/* Admin Governance (5A - 5E + AI Settings) */}
        <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/provinces-hubs"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']} allowedPermissions={['MANAGE_HUBS']}>
              <AdminProvincesHubsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/fleet-drivers"
          element={
            <ProtectedRoute
              allowedRoles={['ADMIN']}
              allowedPermissions={[
                'MANAGE_DRIVERS',
                'MANAGE_STAFF',
                'MANAGE_COD',
                'VIEW_REPORTS',
              ]}
            >
              <AdminFleetDriversPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/pricing"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']} allowedPermissions={['MANAGE_PRICING']}>
              <AdminPricingPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/cod-settlements"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']} allowedPermissions={['MANAGE_COD']}>
              <AdminCodSettlementsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/ai-settings"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']} requireSuperAdmin>
              <AdminAiSettingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/cms"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminContentPage />
            </ProtectedRoute>
          }
        />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <RouteReadySignal onReady={onReady} />
    </Suspense>
  );
}

export function App() {
  const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
  const isTest = mode === 'test';
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [bootVisible, setBootVisible] = useState(
    () => !isTest && !prefersReducedMotion,
  );
  const [minElapsed, setMinElapsed] = useState(() => isTest || prefersReducedMotion);
  const [routeReady, setRouteReady] = useState(() => isTest || prefersReducedMotion);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!bootVisible) return;
    const minTimer = window.setTimeout(() => setMinElapsed(true), 750);
    const maxTimer = window.setTimeout(() => {
      setMinElapsed(true);
      setRouteReady(true);
    }, 1800);
    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, [bootVisible]);

  useEffect(() => {
    if (!bootVisible || !minElapsed || !routeReady) return;
    setFading(true);
    const hideTimer = window.setTimeout(() => setBootVisible(false), 240);
    return () => window.clearTimeout(hideTimer);
  }, [bootVisible, minElapsed, routeReady]);

  const handleInitialRouteReady = useCallback(() => {
    setRouteReady(true);
  }, []);

  return (
    <OmniLogiXStoreProvider>
      <BrowserRouter>
        <BootSplashOverlay
          visible={bootVisible}
          fading={fading}
          routeReady={routeReady}
        />
        <AppRoutes
          suppressFallback={bootVisible}
          onReady={handleInitialRouteReady}
        />
        <AiChatbotWidget />
        <CookieConsentBanner />
      </BrowserRouter>
    </OmniLogiXStoreProvider>
  );
}

export default App;
