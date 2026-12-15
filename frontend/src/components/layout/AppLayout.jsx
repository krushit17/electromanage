import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar.jsx';
import Header from './Header.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const { t } = useLanguage();

  const resolvePageTitle = (pathname) => {
    if (pathname === '/') return t.titles.dashboard;
    if (pathname === '/pos') return t.titles.pos;
    if (pathname === '/sales') return t.titles.sales;
    if (pathname.startsWith('/sales/')) return t.titles.invoiceDetails;
    if (pathname === '/returns') return t.titles.returns;
    if (pathname === '/products') return t.titles.products;
    if (pathname === '/products/new') return t.titles.addProduct;
    if (pathname.endsWith('/edit') && pathname.startsWith('/products/')) return t.titles.editProduct;
    if (pathname === '/categories') return t.titles.categories;
    if (pathname === '/stock') return t.titles.stock;
    if (pathname === '/stock-movements') return t.titles.stockMovements;
    if (pathname === '/customers') return t.titles.customers;
    if (pathname.endsWith('/ledger') && pathname.startsWith('/customers/'))
      return t.titles.customerLedger;
    if (pathname.startsWith('/customers/')) return t.titles.customerDetails;
    if (pathname === '/payments/receive') return t.titles.receivePayment;
    if (pathname === '/payments') return t.titles.paymentHistory;
    if (pathname === '/suppliers') return t.titles.suppliers;
    if (pathname.startsWith('/suppliers/')) return t.titles.supplierDetails;
    if (pathname === '/purchases') return t.titles.purchases;
    if (pathname === '/expenses') return t.titles.expenses;
    if (pathname === '/reports') return t.titles.reports;
    if (pathname === '/audit-logs') return t.titles.auditLogs;
    if (pathname === '/settings') return t.titles.settings;
    return 'ElectroManage';
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header onMenuClick={() => setSidebarOpen(true)} pageTitle={resolvePageTitle(location.pathname)} />
        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
