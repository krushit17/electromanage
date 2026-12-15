import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, IndianRupee, Phone, MapPin, FileText } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import {
  formatCurrency,
  formatDate,
  generateIdempotencyKey,
  todayInputValue,
} from '../utils/formatters.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';

export default function SupplierDetailsPage() {
  const { id } = useParams();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const [payModal, setPayModal] = useState(false);
  const [payForm, setPayForm] = useState({
    amount: '',
    paymentMethod: 'CASH',
    paymentDate: todayInputValue(),
    referenceNumber: '',
    notes: '',
  });
  const [paying, setPaying] = useState(false);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/suppliers/${id}`);
      setData(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load supplier details'));
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const handlePaySupplier = async (e) => {
    e.preventDefault();
    setPaying(true);
    try {
      await api.post(`/suppliers/${id}/payments`, {
        ...payForm,
        amount: Number(payForm.amount),
        idempotencyKey: generateIdempotencyKey('spay'),
      });
      toast.success('Supplier payment recorded');
      setPayModal(false);
      setPayForm({
        amount: '',
        paymentMethod: 'CASH',
        paymentDate: todayInputValue(),
        referenceNumber: '',
        notes: '',
      });
      loadDetails();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPaying(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading supplier details..." />;
  if (!data) return null;

  const { supplier, purchases, payments, stats } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/suppliers"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Suppliers
        </Link>

        {supplier.outstandingBalancePaise > 0 && (
          <button
            type="button"
            onClick={() => {
              setPayForm((p) => ({
                ...p,
                amount: (supplier.outstandingBalancePaise / 100).toFixed(2),
              }));
              setPayModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            <IndianRupee className="h-4 w-4" /> Pay Supplier
          </button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-xl font-bold text-slate-900">{supplier.name}</h2>
          <div className="mt-3 space-y-2 text-sm text-slate-600">
            <p className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-slate-400" /> {supplier.mobile}
            </p>
            {supplier.address && (
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 text-slate-400" /> {supplier.address}
              </p>
            )}
            {supplier.gstin && (
              <p className="flex items-center gap-2 font-mono text-xs">
                <FileText className="h-4 w-4 text-slate-400" /> GSTIN: {supplier.gstin}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <p className="text-xs font-medium uppercase text-slate-500">Outstanding Payable</p>
            <p
              className={`mt-2 text-2xl font-bold ${
                stats.outstandingBalancePaise > 0 ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              {formatCurrency(stats.outstandingBalancePaise)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <p className="text-xs font-medium uppercase text-slate-500">Total Purchases</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {formatCurrency(stats.totalPurchaseValuePaise)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {stats.totalPurchases} bill(s) &bull; Paid: {formatCurrency(stats.totalPaidPaise)}
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">Purchase History</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Purchase #</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                  <th className="px-4 py-2.5 text-right">Due</th>
                  <th className="px-4 py-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchases.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      No purchases recorded yet.
                    </td>
                  </tr>
                ) : (
                  purchases.map((p) => (
                    <tr key={p._id}>
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold">
                        {p.purchaseNumber}
                        <div className="text-[11px] font-normal text-slate-400">
                          Bill: {p.supplierInvoiceNumber}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{formatDate(p.purchaseDate)}</td>
                      <td className="px-4 py-2.5 text-right font-medium">
                        {formatCurrency(p.grandTotalPaise)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-red-600">
                        {formatCurrency(p.dueAmountPaise)}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <StatusBadge
                          label={p.paymentStatus}
                          variant={
                            p.paymentStatus === 'PAID'
                              ? 'green'
                              : p.paymentStatus === 'PARTIAL'
                                ? 'amber'
                                : 'red'
                          }
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">Supplier Payments</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Payment #</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Method</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      No payments recorded yet.
                    </td>
                  </tr>
                ) : (
                  payments.map((pay) => (
                    <tr key={pay._id}>
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold">
                        {pay.paymentNumber}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{formatDate(pay.paymentDate)}</td>
                      <td className="px-4 py-2.5 text-slate-700">{pay.paymentMethod}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-emerald-700">
                        {formatCurrency(pay.amountPaise)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {payModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-900">
              Record Payment to {supplier.name}
            </h3>
            <form onSubmit={handlePaySupplier} className="mt-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700">Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={(supplier.outstandingBalancePaise / 100).toFixed(2)}
                  required
                  value={payForm.amount}
                  onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Payment Method</label>
                <select
                  value={payForm.paymentMethod}
                  onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CHEQUE">Cheque</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Payment Date</label>
                <input
                  type="date"
                  required
                  value={payForm.paymentDate}
                  onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Reference / Notes</label>
                <input
                  type="text"
                  value={payForm.referenceNumber}
                  onChange={(e) => setPayForm({ ...payForm, referenceNumber: e.target.value })}
                  placeholder="UTR / Cheque # / Note"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paying}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
                >
                  {paying ? 'Saving...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
