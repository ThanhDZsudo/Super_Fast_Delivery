import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { OmniLogiXStoreProvider } from './store/OmniLogiXContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AiChatbotWidget } from './components/shared/AiChatbotWidget';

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
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
      <div className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-5 py-3.5 text-xs font-bold text-[#0F4C81] shadow-xs">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#0F4C81] border-t-transparent" />
        Đang tải trang Super Fast Delivery...
      </div>
    </div>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        {/* Public Portal */}
        <Route path="/" element={<HomePage />} />
        <Route path="/mang-luoi-buu-cuc" element={<HubNetworkPage />} />
        <Route path="/tra-cuu" element={<WaybillTrackingPage />} />
        <Route path="/tra-cuu/:waybillCode" element={<WaybillTrackingPage />} />
        <Route path="/uoc-tinh-cuoc" element={<QuoteEstimatorPage />} />
        <Route path="/tin-tuc" element={<NewsListPage />} />
        <Route path="/tin-tuc/:slug" element={<NewsDetailPage />} />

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
    </Suspense>
  );
}

export function App() {
  return (
    <OmniLogiXStoreProvider>
      <BrowserRouter>
        <AppRoutes />
        <AiChatbotWidget />
      </BrowserRouter>
    </OmniLogiXStoreProvider>
  );
}

export default App;
