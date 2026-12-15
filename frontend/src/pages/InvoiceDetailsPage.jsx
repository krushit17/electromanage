import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FileDown, Printer, Ban, IndianRupee, MessageCircle, ReceiptText } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatCurrency, formatDate, downloadApiFile } from '../utils/formatters.js';
import { buildWhatsAppUrl } from '../utils/whatsapp.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';

export default function InvoiceDetailsPage() {
  const { id } = useParams();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const [cancelModal, setCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [printMode, setPrintMode] = useState('a4');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [saleRes, setRes] = await Promise.all([
        api.get(`/sales/${id}`),
        api.get('/settings'),
      ]);
      setData(saleRes.data.data);
      setSettings(setRes.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load invoice'));
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCancelSale = async (e) => {
    e.preventDefault();
    setCancelling(true);
    try {
      await api.post(`/sales/${id}/cancel`, { reason: cancelReason });
      toast.success('Invoice cancelled and stock restored');
      setCancelModal(false);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setCancelling(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading GST invoice..." />;
  if (!data) return null;

  const { sale, items, payments } = data;

  const handleDownloadPdf = async () => {
    try {
      await downloadApiFile(api, `/sales/${sale._id}/pdf`, `Invoice-${sale.invoiceNumber}.pdf`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to download invoice PDF'));
    }
  };

  const handlePrintMode = (mode) => {
    setPrintMode(mode);
    setTimeout(() => {
      window.print();
      setPrintMode('a4');
    }, 80);
  };

  const whatsappUrl = buildWhatsAppUrl(
    sale.customerSnapshot?.mobile,
    `Hello ${sale.customerSnapshot?.name}, thank you for shopping at ${
      settings?.shopName || 'ElectroManage'
    }.\nInvoice: ${sale.invoiceNumber}\nDate: ${formatDate(sale.invoiceDate)}\nTotal: ${formatCurrency(
      sale.grandTotalPaise
    )}\nPaid: ${formatCurrency(sale.paidAmountPaise)}\nBalance Due: ${formatCurrency(
      sale.dueAmountPaise
    )}`
  );

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/sales"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Sales History
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {sale.dueAmountPaise > 0 && sale.status !== 'CANCELLED' && (
            <Link
              to={`/payments/receive?customerId=${sale.customer?._id || sale.customer}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <IndianRupee className="h-4 w-4" /> Receive Due Payment
            </Link>
          )}
          <button
            type="button"
            onClick={() => handlePrintMode('a4')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" /> Print A4
          </button>
          <button
            type="button"
            onClick={() => handlePrintMode('thermal')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ReceiptText className="h-4 w-4" /> 80mm Receipt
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
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <FileDown className="h-4 w-4" /> Download GST PDF
          </button>
          {sale.status === 'COMPLETED' && (
            <button
              type="button"
              onClick={() => setCancelModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
            >
              <Ban className="h-4 w-4" /> Cancel Invoice
            </button>
          )}
        </div>
      </div>

      {/* Printable Invoice Card */}
      <div
        className={`rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 ${
          printMode === 'thermal' ? 'hidden print:hidden' : ''
        }`}
      >
        {/* Shop + Invoice Meta */}
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row">
          <div className="flex items-start gap-3">
            {settings?.logoUrl && (
              <img
                src={settings.logoUrl}
                alt={settings.shopName}
                className="h-14 w-14 rounded-lg border border-slate-200 object-contain"
              />
            )}
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {settings?.shopName || 'ElectroManage'}
              </h2>
            <p className="mt-1 text-xs text-slate-600">{settings?.address}</p>
            <p className="text-xs text-slate-600">
              {settings?.mobile ? `Ph: ${settings.mobile}` : ''}{' '}
              {settings?.email ? `| ${settings.email}` : ''}
            </p>
            {settings?.gstin && (
              <p className="mt-1 font-mono text-xs font-semibold text-slate-800">
                GSTIN: {settings.gstin} ({settings.state} - {settings.stateCode})
              </p>
            )}
            </div>
          </div>

          <div className="sm:text-right">
            <span className="text-lg font-bold text-blue-700">
              {sale.gstEnabled ? 'TAX INVOICE' : 'RETAIL INVOICE'}
            </span>
            <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
              {sale.invoiceNumber}
            </p>
            <p className="text-xs text-slate-500">Date: {formatDate(sale.invoiceDate)}</p>
            <div className="mt-1.5 flex gap-2 sm:justify-end">
              <StatusBadge
                label={sale.status}
                variant={sale.status === 'CANCELLED' ? 'red' : 'blue'}
              />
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
          </div>
        </div>

        {/* Customer Info */}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-400">Billed To</p>
            <p className="mt-1 text-base font-semibold text-slate-900">
              {sale.customerSnapshot?.name}
            </p>
            <p className="text-sm text-slate-600">Mobile: {sale.customerSnapshot?.mobile}</p>
            {sale.customerSnapshot?.address && (
              <p className="text-xs text-slate-500">{sale.customerSnapshot.address}</p>
            )}
            {sale.customerSnapshot?.gstin && (
              <p className="font-mono text-xs text-slate-700">
                GSTIN: {sale.customerSnapshot.gstin}
              </p>
            )}
          </div>
          <div className="sm:text-right text-xs text-slate-600 space-y-1">
            <p>
              Tax Type:{' '}
              <strong>
                {sale.taxType === 'INTER_STATE' ? 'Inter-State (IGST)' : 'Intra-State (CGST+SGST)'}
              </strong>
            </p>
            <p>
              Payment Mode: <strong>{sale.paymentSummary}</strong>
            </p>
            {sale.cancellationReason && (
              <p className="text-red-600 font-medium">
                Cancelled: {sale.cancellationReason}
              </p>
            )}
          </div>
        </div>

        {/* Line Items Table */}
        <div className="mt-6 overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-slate-900 text-white">
              <tr>
                <th className="px-3 py-2.5">#</th>
                <th className="px-3 py-2.5">Product</th>
                <th className="px-3 py-2.5">HSN</th>
                <th className="px-3 py-2.5 text-right">Qty</th>
                <th className="px-3 py-2.5 text-right">Rate</th>
                <th className="px-3 py-2.5 text-right">Taxable</th>
                <th className="px-3 py-2.5 text-right">GST</th>
                <th className="px-3 py-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item, idx) => {
                const gstTotal =
                  (item.cgstPaise || 0) + (item.sgstPaise || 0) + (item.igstPaise || 0);
                const handlePrintMode = (mode) => {
    setPrintMode(mode);
    setTimeout(() => {
      window.print();
      setPrintMode('a4');
    }, 80);
  };

  const whatsappUrl = buildWhatsAppUrl(
    sale.customerSnapshot?.mobile,
    `Hello ${sale.customerSnapshot?.name}, thank you for shopping at ${
      settings?.shopName || 'ElectroManage'
    }.\nInvoice: ${sale.invoiceNumber}\nDate: ${formatDate(sale.invoiceDate)}\nTotal: ${formatCurrency(
      sale.grandTotalPaise
    )}\nPaid: ${formatCurrency(sale.paidAmountPaise)}\nBalance Due: ${formatCurrency(
      sale.dueAmountPaise
    )}`
  );

  return (
                  <tr key={item._id}>
                    <td className="px-3 py-2.5 text-slate-500">{idx + 1}</td>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-slate-900">{item.productSnapshot.name}</p>
                      <p className="text-[11px] text-slate-500">{item.productSnapshot.sku}</p>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-600">
                      {item.productSnapshot.hsnCode || '-'}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {item.quantity} {item.productSnapshot.unit}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatCurrency(item.unitPricePaise)}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {formatCurrency(item.taxableAmountPaise)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-600">
                      {formatCurrency(gstTotal)} ({item.gstRate}%)
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                      {formatCurrency(item.totalPaise)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Totals & Payment Summary */}
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <div className="space-y-2 text-xs text-slate-600">
            {sale.notes && (
              <div>
                <p className="font-semibold text-slate-800">Notes:</p>
                <p>{sale.notes}</p>
              </div>
            )}
            {settings?.termsAndConditions && (
              <div>
                <p className="font-semibold text-slate-800">Terms &amp; Conditions:</p>
                <p className="whitespace-pre-line">{settings.termsAndConditions}</p>
              </div>
            )}
          </div>

          <div className="space-y-1.5 rounded-lg bg-slate-50 p-4 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatCurrency(sale.subtotalPaise)}</span>
            </div>
            {sale.discountPaise > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Discount</span>
                <span>- {formatCurrency(sale.discountPaise)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Taxable Amount</span>
              <span>{formatCurrency(sale.taxableAmountPaise)}</span>
            </div>
            {sale.taxType === 'INTER_STATE' ? (
              <div className="flex justify-between text-slate-600">
                <span>IGST</span>
                <span>{formatCurrency(sale.igstPaise)}</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between text-slate-600">
                  <span>CGST</span>
                  <span>{formatCurrency(sale.cgstPaise)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>SGST</span>
                  <span>{formatCurrency(sale.sgstPaise)}</span>
                </div>
              </>
            )}
            {sale.roundOffPaise !== 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Round Off</span>
                <span>{formatCurrency(sale.roundOffPaise)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-blue-700">
              <span>Grand Total</span>
              <span>{formatCurrency(sale.grandTotalPaise)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Total Paid / Settled</span>
              <span className="font-semibold">{formatCurrency(sale.paidAmountPaise)}</span>
            </div>
            <div className="flex justify-between text-red-600">
              <span>Remaining Due</span>
              <span className="font-bold">{formatCurrency(sale.dueAmountPaise)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 80mm Thermal POS Receipt (visible when printing in thermal mode) */}
      <div
        className={
          printMode === 'thermal'
            ? 'mx-auto w-[80mm] bg-white p-3 font-mono text-[11px] text-black'
            : 'hidden'
        }
      >
        <div className="border-b border-dashed border-black pb-2 text-center">
          <p className="text-sm font-bold">{settings?.shopName || 'ElectroManage'}</p>
          {settings?.address && <p>{settings.address}</p>}
          {settings?.mobile && <p>Ph: {settings.mobile}</p>}
          {settings?.gstin && <p>GSTIN: {settings.gstin}</p>}
        </div>
        <div className="border-b border-dashed border-black py-1.5">
          <p>Bill: {sale.invoiceNumber}</p>
          <p>Date: {formatDate(sale.invoiceDate)}</p>
          <p>Cust: {sale.customerSnapshot?.name}</p>
        </div>
        <div className="border-b border-dashed border-black py-1.5">
          {items.map((item) => (
            <div key={item._id} className="mb-1">
              <p className="font-bold">{item.productSnapshot.name}</p>
              <div className="flex justify-between">
                <span>
                  {item.quantity} {item.productSnapshot.unit} x {formatCurrency(item.unitPricePaise)}
                </span>
                <span>{formatCurrency(item.totalPaise)}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-0.5 py-1.5">
          <div className="flex justify-between">
            <span>Taxable:</span>
            <span>{formatCurrency(sale.taxableAmountPaise)}</span>
          </div>
          <div className="flex justify-between">
            <span>GST:</span>
            <span>{formatCurrency(sale.totalTaxPaise)}</span>
          </div>
          <div className="flex justify-between text-xs font-bold">
            <span>GRAND TOTAL:</span>
            <span>{formatCurrency(sale.grandTotalPaise)}</span>
          </div>
          <div className="flex justify-between">
            <span>Paid:</span>
            <span>{formatCurrency(sale.paidAmountPaise)}</span>
          </div>
          <div className="flex justify-between font-bold">
            <span>Balance Due:</span>
            <span>{formatCurrency(sale.dueAmountPaise)}</span>
          </div>
        </div>
        <p className="mt-2 border-t border-dashed border-black pt-1.5 text-center">
          {settings?.defaultInvoiceNotes || 'Thank you! Visit again.'}
        </p>
      </div>

      {/* Linked Payments */}
      {payments.length > 0 && (
        <div className="no-print rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900">Payments Applied to This Invoice</h3>
          <div className="mt-3 divide-y divide-slate-100 text-sm">
            {payments.map((p) => (
              <div key={p._id} className="flex items-center justify-between py-2">
                <div>
                  <span className="font-mono text-xs font-semibold">{p.receiptNumber}</span> &bull;{' '}
                  <span className="text-slate-600">{formatDate(p.paymentDate)}</span> &bull;{' '}
                  <span className="text-slate-600">{p.paymentMethod}</span>
                </div>
                <span className="font-semibold text-emerald-700">
                  {formatCurrency(p.amountPaise)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cancel Invoice Modal */}
      {cancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-900">Cancel Invoice {sale.invoiceNumber}</h3>
            <p className="mt-1 text-sm text-slate-600">
              Completed sales are never deleted. Cancelling marks this invoice as CANCELLED,
              restores inventory stock, and reverses customer due balances.
            </p>
            <form onSubmit={handleCancelSale} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Cancellation Reason *
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g., Customer cancelled order before dispatch"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancelModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={cancelling}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
                >
                  {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
