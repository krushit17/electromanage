import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, FileDown, History, Plus } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatCurrency, formatDate, downloadApiFile } from '../utils/formatters.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';
import Pagination from '../components/common/Pagination.jsx';

export default function PaymentHistoryPage() {
  const toast = useToast();
  const [payments, setPayments] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/payments', {
        params: { search, paymentMethod, startDate, endDate, page, limit: 25 },
      });
      setPayments(res.data.data.items);
      setPagination(res.data.data.pagination);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load payment history'));
    } finally {
      setLoading(false);
    }
  }, [search, paymentMethod, startDate, endDate, page, toast]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleDownloadPdf = async (p) => {
    try {
      await downloadApiFile(api, `/payments/${p._id}/pdf`, `Receipt-${p.receiptNumber}.pdf`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to download receipt PDF'));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Receipt #, customer name, mobile..."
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
            <option value="">All Methods</option>
            <option value="CASH">Cash</option>
            <option value="UPI">UPI</option>
            <option value="MIXED">Mixed (Cash + UPI)</option>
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

        <Link
          to="/payments/receive"
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" /> Receive Payment
        </Link>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading payment history..." />
      ) : payments.length === 0 ? (
        <EmptyState
          icon={History}
          title="No payments found"
          description="Payments collected at POS or via Receive Payment appear here with downloadable receipts."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Receipt #</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Allocated Invoices / Advance</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Receipt PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                      {p.receiptNumber}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatDate(p.paymentDate)}</td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/customers/${p.customer?._id}`}
                        className="font-medium text-slate-900 hover:text-blue-600"
                      >
                        {p.customer?.name || '-'}
                      </Link>
                      <p className="text-xs text-slate-500">{p.customer?.mobile}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={p.paymentMethod}
                        variant={p.paymentMethod === 'CASH' ? 'green' : 'blue'}
                      />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {p.allocations?.length > 0
                        ? p.allocations.map((a) => a.invoiceNumber).join(', ')
                        : '-'}
                      {p.advanceAddedPaise > 0 && (
                        <span className="ml-1.5 font-semibold text-blue-700">
                          (+{formatCurrency(p.advanceAddedPaise)} Advance)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">
                      {formatCurrency(p.amountPaise)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(p)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                      >
                        <FileDown className="h-3.5 w-3.5" /> PDF
                      </button>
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
