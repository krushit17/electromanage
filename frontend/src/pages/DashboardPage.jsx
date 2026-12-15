import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IndianRupee,
  Banknote,
  Smartphone,
  CreditCard,
  Users,
  Package,
  AlertTriangle,
  PackageX,
  Receipt,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import api, { getErrorMessage } from '../api/axios.js';
import { formatCurrency, formatDate } from '../utils/formatters.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';

const PIE_COLORS = ['#10b981', '#2563eb', '#f59e0b', '#6366f1'];

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get('/dashboard')
      .then((res) => {
        if (active) setData(res.data.data);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, 'Failed to load dashboard'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingSpinner label="Loading shop analytics..." />;

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        {error}
      </div>
    );
  }

  const m = data.metrics;

  const statCards = [
    {
      label: "Today's Total Sales",
      value: formatCurrency(m.todayTotalSalesPaise),
      sub: `${m.todayInvoiceCount} invoice(s) today`,
      icon: IndianRupee,
      tone: 'bg-blue-50 text-blue-600',
    },
    {
      label: "Today's Cash Collection",
      value: formatCurrency(m.todayCashCollectionPaise),
      sub: 'POS + Udhaar cash received',
      icon: Banknote,
      tone: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: "Today's UPI Collection",
      value: formatCurrency(m.todayUpiCollectionPaise),
      sub: 'POS + Udhaar UPI received',
      icon: Smartphone,
      tone: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: "Today's Credit Sales",
      value: formatCurrency(m.todayCreditSalesPaise),
      sub: 'Unpaid Udhaar billed today',
      icon: CreditCard,
      tone: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Total Customer Udhaar',
      value: formatCurrency(m.totalOutstandingCreditPaise),
      sub: `Advance credit: ${formatCurrency(m.totalCustomerAdvancePaise)}`,
      icon: Users,
      tone: 'bg-rose-50 text-rose-600',
      link: '/customers?hasOutstanding=true',
    },
    {
      label: 'Total Products',
      value: String(m.totalProducts),
      sub: `${m.totalCustomers} active customers`,
      icon: Package,
      tone: 'bg-slate-100 text-slate-700',
      link: '/products',
    },
    {
      label: 'Low-Stock Products',
      value: String(m.lowStockProducts),
      sub: 'At or below minimum stock',
      icon: AlertTriangle,
      tone: 'bg-amber-50 text-amber-600',
      link: '/stock?filter=low',
    },
    {
      label: 'Out-of-Stock Products',
      value: String(m.outOfStockProducts),
      sub: 'Zero or negative stock',
      icon: PackageX,
      tone: 'bg-red-50 text-red-600',
      link: '/stock?filter=out',
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          const content = (
            <div className="flex h-full items-start justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-shadow hover:shadow-md">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {card.label}
                </p>
                <p className="mt-2 text-2xl font-bold text-slate-900">{card.value}</p>
                <p className="mt-1 text-xs text-slate-500">{card.sub}</p>
              </div>
              <div className={`rounded-lg p-2.5 ${card.tone}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );

          return card.link ? (
            <Link key={card.label} to={card.link}>
              {content}
            </Link>
          ) : (
            <div key={card.label}>{content}</div>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Monthly Sales vs Collections
              </h2>
              <p className="text-xs text-slate-500">
                Last 6 months comparison (distinguishing billed revenue from cash/UPI collected)
              </p>
            </div>
            <TrendingUp className="h-5 w-5 text-blue-600" />
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.monthlySalesChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(val) => `₹${Number(val).toLocaleString('en-IN')}`} />
                <Legend />
                <Bar dataKey="sales" name="Billed Sales (₹)" fill="#2563eb" radius={[4, 4, 0, 0]} />
                <Bar
                  dataKey="collections"
                  name="Collections (₹)"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">Payment Method Mix</h2>
          <p className="mb-3 text-xs text-slate-500">6-month billing split</p>
          {data.paymentMethodChart.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              No sales recorded yet
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.paymentMethodChart}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {data.paymentMethodChart.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => `₹${Number(val).toLocaleString('en-IN')}`} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Top Products + Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Top-selling products */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Top-Selling Products</h2>
            <Link to="/reports" className="text-xs font-medium text-blue-600 hover:underline">
              Full Report
            </Link>
          </div>
          {data.topSellingProducts.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">No sales items recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.topSellingProducts.map((item) => (
                <div key={item._id} className="flex items-center justify-between py-2.5 text-sm">
                  <div className="min-w-0 pr-3">
                    <p className="truncate font-medium text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-500">
                      {item.sku} &bull; {Number(item.totalQty.toFixed(3))} {item.unit}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold text-slate-900">
                    {formatCurrency(item.totalRevenuePaise)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent sales */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Sales</h2>
            <Link
              to="/sales"
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {data.recentSales.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">No invoices created yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentSales.map((sale) => (
                <Link
                  key={sale._id}
                  to={`/sales/${sale._id}`}
                  className="flex items-center justify-between py-2.5 text-sm hover:bg-slate-50"
                >
                  <div className="min-w-0 pr-2">
                    <p className="font-medium text-slate-900">{sale.invoiceNumber}</p>
                    <p className="truncate text-xs text-slate-500">
                      {sale.customerSnapshot?.name} &bull; {formatDate(sale.invoiceDate)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-slate-900">
                      {formatCurrency(sale.grandTotalPaise)}
                    </p>
                    <StatusBadge
                      label={sale.paymentStatus}
                      variant={
                        sale.paymentStatus === 'PAID'
                          ? 'green'
                          : sale.paymentStatus === 'PARTIAL'
                            ? 'amber'
                            : 'red'
                      }
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Recent payments */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Payments</h2>
            <Link
              to="/payments"
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
            >
              History <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {data.recentPayments.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">No payments received yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentPayments.map((pay) => (
                <div key={pay._id} className="flex items-center justify-between py-2.5 text-sm">
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-medium text-slate-900">
                      {pay.customer?.name || 'Customer'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {pay.receiptNumber} &bull; {pay.paymentMethod} &bull;{' '}
                      {formatDate(pay.paymentDate)}
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold text-emerald-700">
                    {formatCurrency(pay.amountPaise)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
