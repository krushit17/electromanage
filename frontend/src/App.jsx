import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './components/common/ProtectedRoute.jsx';
import AppLayout from './components/layout/AppLayout.jsx';
import LoadingSpinner from './components/common/LoadingSpinner.jsx';

const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const ProductsPage = lazy(() => import('./pages/ProductsPage.jsx'));
const ProductFormPage = lazy(() => import('./pages/ProductFormPage.jsx'));
const CategoriesPage = lazy(() => import('./pages/CategoriesPage.jsx'));
const CustomersPage = lazy(() => import('./pages/CustomersPage.jsx'));
const CustomerDetailsPage = lazy(() => import('./pages/CustomerDetailsPage.jsx'));
const CustomerLedgerPage = lazy(() => import('./pages/CustomerLedgerPage.jsx'));
const PosBillingPage = lazy(() => import('./pages/PosBillingPage.jsx'));
const SalesHistoryPage = lazy(() => import('./pages/SalesHistoryPage.jsx'));
const InvoiceDetailsPage = lazy(() => import('./pages/InvoiceDetailsPage.jsx'));
const ReceivePaymentPage = lazy(() => import('./pages/ReceivePaymentPage.jsx'));
const PaymentHistoryPage = lazy(() => import('./pages/PaymentHistoryPage.jsx'));
const SuppliersPage = lazy(() => import('./pages/SuppliersPage.jsx'));
const SupplierDetailsPage = lazy(() => import('./pages/SupplierDetailsPage.jsx'));
const PurchasesPage = lazy(() => import('./pages/PurchasesPage.jsx'));
const StockManagementPage = lazy(() => import('./pages/StockManagementPage.jsx'));
const StockMovementsPage = lazy(() => import('./pages/StockMovementsPage.jsx'));
const ReturnsPage = lazy(() => import('./pages/ReturnsPage.jsx'));
const ExpensesPage = lazy(() => import('./pages/ExpensesPage.jsx'));
const ReportsPage = lazy(() => import('./pages/ReportsPage.jsx'));
const AuditLogsPage = lazy(() => import('./pages/AuditLogsPage.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<LoadingSpinner label="Loading module..." />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/pos" element={<PosBillingPage />} />
              <Route path="/sales" element={<SalesHistoryPage />} />
              <Route path="/sales/:id" element={<InvoiceDetailsPage />} />
              <Route path="/returns" element={<ReturnsPage />} />

              <Route path="/products" element={<ProductsPage />} />
              <Route path="/products/new" element={<ProductFormPage />} />
              <Route path="/products/:id/edit" element={<ProductFormPage />} />
              <Route path="/categories" element={<CategoriesPage />} />

              <Route path="/stock" element={<StockManagementPage />} />
              <Route path="/stock-movements" element={<StockMovementsPage />} />

              <Route path="/customers" element={<CustomersPage />} />
              <Route path="/customers/:id" element={<CustomerDetailsPage />} />
              <Route path="/customers/:id/ledger" element={<CustomerLedgerPage />} />

              <Route path="/payments/receive" element={<ReceivePaymentPage />} />
              <Route path="/payments" element={<PaymentHistoryPage />} />

              <Route path="/suppliers" element={<SuppliersPage />} />
              <Route path="/suppliers/:id" element={<SupplierDetailsPage />} />
              <Route path="/purchases" element={<PurchasesPage />} />

              <Route path="/expenses" element={<ExpensesPage />} />
              <Route path="/reports" element={<ReportsPage />} />
              <Route path="/audit-logs" element={<AuditLogsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
