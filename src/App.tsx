import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { OmniLogiXStoreProvider } from './store/OmniLogiXContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';

// Public Portal (1A - 1D)
import { HomePage } from './pages/public/HomePage';
import { HubNetworkPage } from './pages/public/HubNetworkPage';
import { WaybillTrackingPage } from './pages/public/WaybillTrackingPage';
import { QuoteEstimatorPage } from './pages/public/QuoteEstimatorPage';

// Auth (P0-A, P0-B)
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';

// Customer Portal (2A - 2F)
import { CustomerDashboardPage } from './pages/portal/CustomerDashboardPage';
import { CreateOrderPage } from './pages/portal/CreateOrderPage';
import { BulkImportPage } from './pages/portal/BulkImportPage';
import { OrdersManagePage } from './pages/portal/OrdersManagePage';
import { CustomerCodPage } from './pages/portal/CustomerCodPage';
import { AddressesPage } from './pages/portal/AddressesPage';

// Operations & Hub Dispatch (3A - 3D)
import { HubScanPage } from './pages/ops/HubScanPage';
import { ManifestsPage } from './pages/ops/ManifestsPage';
import { DispatchPage } from './pages/ops/DispatchPage';
import { FailedOrdersPage } from './pages/ops/FailedOrdersPage';

// Driver Desktop Portal (4A-Desktop, 4B-Desktop)
import { DriverTasksPage } from './pages/driver/DriverTasksPage';
import { DriverRouteSelectPage } from './pages/driver/DriverRouteSelectPage';

// Admin Governance (5A - 5E)
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminProvincesHubsPage } from './pages/admin/AdminProvincesHubsPage';
import { AdminFleetDriversPage } from './pages/admin/AdminFleetDriversPage';
import { AdminPricingPage } from './pages/admin/AdminPricingPage';
import { AdminCodSettlementsPage } from './pages/admin/AdminCodSettlementsPage';

export function AppRoutes() {
  return (
    <Routes>
      {/* Public Portal */}
      <Route path="/" element={<HomePage />} />
      <Route path="/mang-luoi-buu-cuc" element={<HubNetworkPage />} />
      <Route path="/tra-cuu" element={<WaybillTrackingPage />} />
      <Route path="/tra-cuu/:waybillCode" element={<WaybillTrackingPage />} />
      <Route path="/uoc-tinh-cuoc" element={<QuoteEstimatorPage />} />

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

      {/* Admin Governance (5A - 5E) */}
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

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <OmniLogiXStoreProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </OmniLogiXStoreProvider>
  );
}

export default App;
