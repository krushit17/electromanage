import { NavLink } from 'react-router-dom';
import {
  Zap,
  LayoutDashboard,
  ShoppingCart,
  Receipt,
  RotateCcw,
  Package,
  Tags,
  Boxes,
  ArrowLeftRight,
  Users,
  IndianRupee,
  History,
  Truck,
  ShoppingBag,
  Wallet,
  BarChart3,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext.jsx';

export default function Sidebar({ isOpen, onClose }) {
  const { t } = useLanguage();

  const navGroups = [
    {
      label: t.groups.overview,
      items: [{ to: '/', label: t.nav.dashboard, icon: LayoutDashboard, end: true }],
    },
    {
      label: t.groups.billingSales,
      items: [
        { to: '/pos', label: t.nav.pos, icon: ShoppingCart },
        { to: '/sales', label: t.nav.sales, icon: Receipt },
        { to: '/returns', label: t.nav.returns, icon: RotateCcw },
      ],
    },
    {
      label: t.groups.catalogInventory,
      items: [
        { to: '/products', label: t.nav.products, icon: Package },
        { to: '/categories', label: t.nav.categories, icon: Tags },
        { to: '/stock', label: t.nav.stock, icon: Boxes },
        { to: '/stock-movements', label: t.nav.stockMovements, icon: ArrowLeftRight },
      ],
    },
    {
      label: t.groups.customersCredit,
      items: [
        { to: '/customers', label: t.nav.customers, icon: Users },
        { to: '/payments/receive', label: t.nav.receivePayment, icon: IndianRupee },
        { to: '/payments', label: t.nav.paymentHistory, icon: History, end: true },
      ],
    },
    {
      label: t.groups.suppliersPurchases,
      items: [
        { to: '/suppliers', label: t.nav.suppliers, icon: Truck },
        { to: '/purchases', label: t.nav.purchases, icon: ShoppingBag },
      ],
    },
    {
      label: t.groups.financeAdmin,
      items: [
        { to: '/expenses', label: t.nav.expenses, icon: Wallet },
        { to: '/reports', label: t.nav.reports, icon: BarChart3 },
        { to: '/audit-logs', label: t.nav.auditLogs, icon: ShieldAlert },
        { to: '/settings', label: t.nav.settings, icon: Settings },
      ],
    },
  ];

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-xs lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-slate-900 text-slate-200 transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-slate-950 shadow-sm">
              <Zap className="h-5 w-5 fill-current" />
            </div>
            <div>
              <span className="block text-base font-bold tracking-tight text-white">
                ElectroManage
              </span>
              <span className="block text-[11px] font-medium text-slate-400">
                {t.brandSubtitle}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {navGroups.map((group) => (
            <div key={group.label}>
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-blue-600 text-white shadow-sm'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-800 px-4 py-3 text-xs text-slate-400">
          <div className="flex items-center justify-between">
            <span>{t.ownerConsole}</span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-amber-400">
              v1.0
            </span>
          </div>
        </div>
      </aside>
    </>
  );
}
