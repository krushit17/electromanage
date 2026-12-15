import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Receipt, Eye, FileDown } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatCurrency, formatDate, downloadApiFile } from '../utils/formatters.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';
import Pagination from '../components/common/Pagination.jsx';

export default function SalesHistoryPage() {
  const toast = useToast();
  const [sales, setSales] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/sales', {
        params: { search, paymentMethod, paymentStatus, startDate, endDate, page, limit: 25 },
      });
      setSales(res.data.data.items);
      setPagination(res.data.data.pagination);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load sales'));
    } finally {
      setLoading(false);
    }
  }, [search, paymentMethod, paymentStatus, startDate, endDate, page, toast]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const handleDownloadPdf = async (sale) => {
    try {
      await downloadApiFile(api, `/sales/${sale._id}/pdf`, `Invoice-${sale.invoiceNumber}.pdf`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to download PDF'));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative min-w-[210px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Invoice # or Customer name / mobile..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-600"
          />
        </div>

        <select
          value={paymentMethod}
          onChange={(e) => {
            setPaymentMethod(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Payment Methods</option>
          <option value="CASH">Cash</option>
          <option value="UPI">UPI</option>
          <option value="CREDIT">Credit (Udhaar)</option>
          <option value="ADVANCE">Advance Adjusted</option>
        </select>

        <select
          value={paymentStatus}
          onChange={(e) => {
            setPaymentStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Payment Statuses</option>
          <option value="PAID">Paid</option>
          <option value="PARTIAL">Partial</option>
          <option value="UNPAID">Unpaid</option>
        </select>

        <input
          type="date"
          value={startDate}
          onChange={(e) => {
            setStartDate(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={endDate}
          onChange={(e) => {
            setEndDate(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      {loading ? (
        <LoadingSpinner label="Loading sales history..." />
      ) : sales.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No invoices found"
          description="Create a new sale in POS Billing to see GST invoices and payment status here."
          action={
            <Link
              to="/pos"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Open POS Billing
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Due</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.map((s) => (
                  <tr
                    key={s._id}
                    className={`hover:bg-slate-50/70 ${
                      s.status === 'CANCELLED' ? 'opacity-60' : ''
                    }`}
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold">
                      <Link to={`/sales/${s._id}`} className="text-blue-600 hover:underline">
                        {s.invoiceNumber}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatDate(s.invoiceDate)}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{s.customerSnapshot?.name}</p>
                      <p className="text-xs text-slate-500">{s.customerSnapshot?.mobile}</p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700">
                      {s.paymentSummary}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {formatCurrency(s.grandTotalPaise)}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-700">
                      {formatCurrency(s.paidAmountPaise)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-red-600">
                      {formatCurrency(s.dueAmountPaise)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <StatusBadge
                        label={s.status === 'CANCELLED' ? 'CANCELLED' : s.paymentStatus}
                        variant={
                          s.status === 'CANCELLED'
                            ? 'slate'
                            : s.paymentStatus === 'PAID'
                              ? 'green'
                              : s.paymentStatus === 'PARTIAL'
                                ? 'amber'
                                : 'red'
                        }
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/sales/${s._id}`}
                          title="View Invoice"
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(s)}
                          title="Download PDF"
                          className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-blue-50 hover:text-blue-600"
                        >
                          <FileDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination pagination={pagination} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
