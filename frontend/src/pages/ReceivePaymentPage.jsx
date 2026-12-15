import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { IndianRupee, CheckCircle2, FileDown } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import {
  formatCurrency,
  formatDate,
  generateIdempotencyKey,
  todayInputValue,
  downloadApiFile,
} from '../utils/formatters.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';

export default function ReceivePaymentPage() {
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const [customers, setCustomers] = useState([]);
  const [customerId, setCustomerId] = useState(searchParams.get('customerId') || '');
  const [customerDetail, setCustomerDetail] = useState(null);
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [paymentDate, setPaymentDate] = useState(todayInputValue());
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [allocationMode, setAllocationMode] = useState('AUTO');
  const [manualAllocations, setManualAllocations] = useState({});
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey('pay'));

  const [submitting, setSubmitting] = useState(false);
  const [lastReceipt, setLastReceipt] = useState(null);

  useEffect(() => {
    api
      .get('/customers', { params: { limit: 200 } })
      .then((res) => setCustomers(res.data.data.items))
      .catch((err) => toast.error(getErrorMessage(err)))
      .finally(() => setLoadingCustomers(false));
  }, [toast]);

  const loadCustomerDetail = useCallback(
    async (id) => {
      if (!id) {
        setCustomerDetail(null);
        return;
      }
      setLoadingDetail(true);
      try {
        const res = await api.get(`/customers/${id}`);
        setCustomerDetail(res.data.data);
        setManualAllocations({});
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        setLoadingDetail(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    loadCustomerDetail(customerId);
  }, [customerId, loadCustomerDetail]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!customerId) {
      toast.error('Please select a customer');
      return;
    }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error('Enter a valid payment amount');
      return;
    }

    const allocationsPayload =
      allocationMode === 'MANUAL'
        ? Object.entries(manualAllocations)
            .filter(([, val]) => Number(val) > 0)
            .map(([saleId, val]) => ({ saleId, amount: Number(val) }))
        : [];

    setSubmitting(true);
    try {
      const res = await api.post('/payments', {
        customerId,
        amount: amt,
        paymentMethod,
        paymentDate,
        referenceNumber,
        notes,
        allocations: allocationsPayload,
        idempotencyKey,
      });

      toast.success(res.data.message);
      setLastReceipt(res.data.data.payment);
      setAmount('');
      setReferenceNumber('');
      setNotes('');
      setIdempotencyKey(generateIdempotencyKey('pay'));
      loadCustomerDetail(customerId);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingCustomers) return <LoadingSpinner label="Loading customers..." />;

  const cust = customerDetail?.customer;
  const unpaidSales = customerDetail?.unpaidSales || [];
  const enteredPaise = Math.round(Math.max(0, Number(amount || 0)) * 100);
  const outstandingPaise = cust?.outstandingBalancePaise || 0;
  const projectedRemaining = Math.max(0, outstandingPaise - enteredPaise);
  const projectedAdvanceAdded = Math.max(0, enteredPaise - outstandingPaise);
  const manualAllocatedTotalPaise = Object.values(manualAllocations).reduce(
    (s, v) => s + Math.round(Math.max(0, Number(v || 0)) * 100),
    0
  );

  const handleDownloadReceipt = async () => {
    if (!lastReceipt) return;
    try {
      await downloadApiFile(
        api,
        `/payments/${lastReceipt._id}/pdf`,
        `Receipt-${lastReceipt.receiptNumber}.pdf`
      );
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to download receipt PDF'));
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {lastReceipt && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            <span>
              Payment <strong>{lastReceipt.receiptNumber}</strong> (
              {formatCurrency(lastReceipt.amountPaise)}) recorded successfully.
            </span>
          </div>
          <button
            type="button"
            onClick={handleDownloadReceipt}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <FileDown className="h-4 w-4" /> Download Receipt PDF
          </button>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700">Select Customer *</label>
            <select
              required
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
            >
              <option value="">Choose Customer...</option>
              {customers.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} ({c.mobile}) — Due: {formatCurrency(c.outstandingBalancePaise)}
                </option>
              ))}
            </select>
          </div>

          {cust && (
            <div className="grid grid-cols-2 gap-4 rounded-lg bg-slate-50 p-4 sm:col-span-2 sm:grid-cols-3">
              <div>
                <p className="text-xs uppercase text-slate-500">Current Outstanding</p>
                <p
                  className={`mt-1 text-lg font-bold ${
                    cust.outstandingBalancePaise > 0 ? 'text-red-600' : 'text-emerald-700'
                  }`}
                >
                  {formatCurrency(cust.outstandingBalancePaise)}
                </p>
              </div>
              <div>
                <p className="text-xs uppercase text-slate-500">Available Advance</p>
                <p className="mt-1 text-lg font-bold text-blue-700">
                  {formatCurrency(cust.advanceBalancePaise)}
                </p>
              </div>
              <div className="col-span-2 flex items-center sm:col-span-1 sm:justify-end">
                <Link
                  to={`/customers/${cust._id}/ledger`}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  View Customer Ledger &rarr;
                </Link>
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700">Payment Amount (₹) *</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g., 4000"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
            {cust && cust.outstandingBalancePaise > 0 && (
              <button
                type="button"
                onClick={() => setAmount((cust.outstandingBalancePaise / 100).toFixed(2))}
                className="mt-1 text-xs font-medium text-blue-600 hover:underline"
              >
                Fill Full Outstanding ({formatCurrency(cust.outstandingBalancePaise)})
              </button>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Payment Method *</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
            >
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">Payment Date *</label>
            <input
              type="date"
              required
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Reference / UPI ID (Optional)
            </label>
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder="e.g., UPI Ref 4356..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional payment note"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* Unpaid Invoices & Allocation */}
        {loadingDetail ? (
          <LoadingSpinner label="Checking unpaid invoices..." />
        ) : (
          cust &&
          unpaidSales.length > 0 && (
            <div className="space-y-3 rounded-lg border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Outstanding Invoices ({unpaidSales.length})
                </h3>
                <div className="flex gap-3 text-xs">
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="radio"
                      checked={allocationMode === 'AUTO'}
                      onChange={() => setAllocationMode('AUTO')}
                    />
                    Auto FIFO (Oldest First)
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="radio"
                      checked={allocationMode === 'MANUAL'}
                      onChange={() => setAllocationMode('MANUAL')}
                    />
                    Manual Selection
                  </label>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Invoice #</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2 text-right">Total</th>
                      <th className="px-3 py-2 text-right">Due</th>
                      {allocationMode === 'MANUAL' && (
                        <th className="px-3 py-2 text-right">Allocate (₹)</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {unpaidSales.map((s) => (
                      <tr key={s._id}>
                        <td className="px-3 py-2 font-mono font-semibold text-blue-600">
                          {s.invoiceNumber}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{formatDate(s.invoiceDate)}</td>
                        <td className="px-3 py-2 text-right">
                          {formatCurrency(s.grandTotalPaise)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-red-600">
                          {formatCurrency(s.dueAmountPaise)}
                        </td>
                        {allocationMode === 'MANUAL' && (
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              max={(s.dueAmountPaise / 100).toFixed(2)}
                              value={manualAllocations[s._id] || ''}
                              onChange={(e) =>
                                setManualAllocations((prev) => ({
                                  ...prev,
                                  [s._id]: e.target.value,
                                }))
                              }
                              placeholder="0.00"
                              className="w-24 rounded border border-slate-300 px-2 py-1 text-right text-xs"
                            />
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {allocationMode === 'MANUAL' && (
                <div className="flex justify-between rounded bg-slate-50 px-3 py-2 text-xs">
                  <span className="text-slate-600">
                    Manually Allocated: <strong>{formatCurrency(manualAllocatedTotalPaise)}</strong>
                  </span>
                  {manualAllocatedTotalPaise > enteredPaise && (
                    <span className="font-semibold text-red-600">
                      Exceeds payment amount!
                    </span>
                  )}
                </div>
              )}
            </div>
          )
        )}

        {/* Projection Summary */}
        {cust && enteredPaise > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-900">
            <span>
              Remaining Outstanding After Payment:{' '}
              <strong>{formatCurrency(projectedRemaining)}</strong>
            </span>
            {projectedAdvanceAdded > 0 && (
              <span className="font-semibold text-emerald-700">
                Surplus {formatCurrency(projectedAdvanceAdded)} will be stored as Customer Advance!
              </span>
            )}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting || !customerId}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
          >
            <IndianRupee className="h-4 w-4" />
            {submitting ? 'Recording Payment...' : 'Save Payment & Generate Receipt'}
          </button>
        </div>
      </form>
    </div>
  );
}
