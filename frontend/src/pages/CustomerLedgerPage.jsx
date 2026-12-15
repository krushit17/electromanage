import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Printer, IndianRupee, MessageCircle } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatCurrency, formatDate } from '../utils/formatters.js';
import { buildWhatsAppUrl } from '../utils/whatsapp.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';

export default function CustomerLedgerPage() {
  const { id } = useParams();
  const toast = useToast();

  const [ledger, setLedger] = useState(null);
  const [loading, setLoading] = useState(true);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const loadLedger = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/customers/${id}/ledger`, {
        params: { startDate, endDate },
      });
      setLedger(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load customer ledger'));
    } finally {
      setLoading(false);
    }
  }, [id, startDate, endDate, toast]);

  useEffect(() => {
    loadLedger();
  }, [loadLedger]);

  if (loading) return <LoadingSpinner label="Computing chronological customer ledger..." />;
  if (!ledger) return null;

  const { customer, entries, broughtForwardBalancePaise, summary } = ledger;
  const whatsappUrl = buildWhatsAppUrl(
    customer.mobile,
    `Hello ${customer.name}, your account summary:\nOutstanding Due: ${formatCurrency(
      summary.currentOutstandingPaise
    )}\nAvailable Advance: ${formatCurrency(summary.currentAdvancePaise)}`
  );

  const formatBalanceLabel = (balPaise) => {
    if (balPaise > 0) return `${formatCurrency(balPaise)} Dr (Due)`;
    if (balPaise < 0) return `${formatCurrency(Math.abs(balPaise))} Cr (Adv)`;
    return formatCurrency(0);
  };

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to={`/customers/${id}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" /> Customer Profile
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          />
          <span className="text-xs text-slate-500">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" /> Print Ledger
          </button>
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-green-700"
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp
            </a>
          )}
          <Link
            to={`/payments/receive?customerId=${id}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            <IndianRupee className="h-4 w-4" /> Receive Payment
          </Link>
        </div>
      </div>

      {/* Ledger Header Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{customer.name} – Account Ledger</h2>
            <p className="text-sm text-slate-500">
              Mobile: {customer.mobile} {customer.address ? `• ${customer.address}` : ''}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:flex sm:gap-6">
            <div>
              <p className="text-xs uppercase text-slate-500">Outstanding Due</p>
              <p
                className={`text-lg font-bold ${
                  summary.currentOutstandingPaise > 0 ? 'text-red-600' : 'text-slate-900'
                }`}
              >
                {formatCurrency(summary.currentOutstandingPaise)}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase text-slate-500">Available Advance</p>
              <p className="text-lg font-bold text-emerald-700">
                {formatCurrency(summary.currentAdvancePaise)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Chronological Ledger Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Invoice / Ref</th>
                <th className="px-4 py-3 text-right">Debit (₹)</th>
                <th className="px-4 py-3 text-right">Credit (₹)</th>
                <th className="px-4 py-3 text-right">Running Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {startDate && (
                <tr className="bg-slate-50/80 font-medium text-slate-700">
                  <td className="px-4 py-2.5">{formatDate(startDate)}</td>
                  <td className="px-4 py-2.5">Brought Forward Balance</td>
                  <td className="px-4 py-2.5">-</td>
                  <td className="px-4 py-2.5 text-right">-</td>
                  <td className="px-4 py-2.5 text-right">-</td>
                  <td className="px-4 py-2.5 text-right font-semibold">
                    {formatBalanceLabel(broughtForwardBalancePaise)}
                  </td>
                </tr>
              )}

              {entries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No ledger transactions in this date range.
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatDate(entry.date)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{entry.description}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {entry.saleId ? (
                        <Link
                          to={`/sales/${entry.saleId}`}
                          className="text-blue-600 hover:underline"
                        >
                          {entry.invoiceNumber}
                        </Link>
                      ) : (
                        entry.invoiceNumber
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-900">
                      {entry.debitPaise > 0 ? formatCurrency(entry.debitPaise) : '-'}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-700">
                      {entry.creditPaise > 0 ? formatCurrency(entry.creditPaise) : '-'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold">
                      <span
                        className={
                          entry.runningBalancePaise > 0
                            ? 'text-red-600'
                            : entry.runningBalancePaise < 0
                              ? 'text-emerald-700'
                              : 'text-slate-700'
                        }
                      >
                        {formatBalanceLabel(entry.runningBalancePaise)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
              <tr>
                <td colSpan={3} className="px-4 py-3 text-right">
                  Period Totals &amp; Closing Balance:
                </td>
                <td className="px-4 py-3 text-right">{formatCurrency(summary.totalDebitPaise)}</td>
                <td className="px-4 py-3 text-right text-emerald-700">
                  {formatCurrency(summary.totalCreditPaise)}
                </td>
                <td className="px-4 py-3 text-right">
                  {formatBalanceLabel(summary.netBalancePaise)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
