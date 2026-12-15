import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, IndianRupee, Phone, MapPin, FileText, MessageCircle } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { formatCurrency, formatDate } from '../utils/formatters.js';
import { buildWhatsAppUrl } from '../utils/whatsapp.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';

export default function CustomerDetailsPage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get(`/customers/${id}`)
      .then((res) => {
        if (active) setData(res.data.data);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, 'Failed to load customer details'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) return <LoadingSpinner label="Loading customer details..." />;
  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        {error}
      </div>
    );
  }

  const { customer, stats, sales, payments } = data;
  const whatsappUrl = buildWhatsAppUrl(
    customer.mobile,
    `Hello ${customer.name}, friendly reminder from our electrical shop: your current outstanding Udhaar balance is ${formatCurrency(
      stats.outstandingBalancePaise
    )}. Thank you!`
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/customers"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Customers
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {whatsappUrl && stats.outstandingBalancePaise > 0 && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-green-700"
            >
              <MessageCircle className="h-4 w-4" /> WhatsApp Reminder
            </a>
          )}
          <Link
            to={`/customers/${id}/ledger`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <BookOpen className="h-4 w-4" /> View Full Ledger
          </Link>
          <Link
            to={`/payments/receive?customerId=${id}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            <IndianRupee className="h-4 w-4" /> Receive Payment
          </Link>
        </div>
      </div>

      {/* Profile + Stats */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-xl font-bold text-slate-900">{customer.name}</h2>
          <div className="mt-3 space-y-2 text-sm text-slate-600">
            <p className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-slate-400" /> {customer.mobile}
            </p>
            {customer.address && (
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> {customer.address}
              </p>
            )}
            {customer.gstin && (
              <p className="flex items-center gap-2 font-mono text-xs">
                <FileText className="h-4 w-4 text-slate-400" /> GSTIN: {customer.gstin}
              </p>
            )}
            {customer.notes && (
              <p className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                {customer.notes}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <p className="text-xs font-medium uppercase text-slate-500">Outstanding Udhaar</p>
            <p
              className={`mt-2 text-2xl font-bold ${
                stats.outstandingBalancePaise > 0 ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              {formatCurrency(stats.outstandingBalancePaise)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Advance credit: {formatCurrency(stats.advanceBalancePaise)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <p className="text-xs font-medium uppercase text-slate-500">Total Billed Sales</p>
            <p className="mt-2 text-2xl font-bold text-slate-900">
              {formatCurrency(stats.totalPurchasedPaise)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {stats.totalInvoices} invoice(s) &bull; Paid: {formatCurrency(stats.totalPaidPaise)}
            </p>
          </div>
        </div>
      </div>

      {/* Purchase History & Payment History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">Purchase / Invoice History</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Invoice</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                  <th className="px-4 py-2.5 text-right">Due</th>
                  <th className="px-4 py-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sales.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      No invoices for this customer yet.
                    </td>
                  </tr>
                ) : (
                  sales.map((s) => (
                    <tr key={s._id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-medium">
                        <Link to={`/sales/${s._id}`} className="text-blue-600 hover:underline">
                          {s.invoiceNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{formatDate(s.invoiceDate)}</td>
                      <td className="px-4 py-2.5 text-right font-medium">
                        {formatCurrency(s.grandTotalPaise)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-red-600">
                        {formatCurrency(s.dueAmountPaise)}
                      </td>
                      <td className="px-4 py-2.5 text-center">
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
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-sm font-semibold text-slate-900">Payment History</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Receipt</th>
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
                  payments.map((p) => (
                    <tr key={p._id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono text-xs font-medium text-slate-800">
                        {p.receiptNumber}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{formatDate(p.paymentDate)}</td>
                      <td className="px-4 py-2.5 text-slate-700">{p.paymentMethod}</td>
                      <td className="px-4 py-2.5 text-right font-semibold text-emerald-700">
                        {formatCurrency(p.amountPaise)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
