import { useCallback, useEffect, useState } from 'react';
import { RotateCcw, Plus, Search, X, Trash2 } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatCurrency, formatDate } from '../utils/formatters.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';
import Pagination from '../components/common/Pagination.jsx';

export default function ReturnsPage() {
  const toast = useToast();
  const [returns, setReturns] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [invoiceQuery, setInvoiceQuery] = useState('');
  const [matchedSales, setMatchedSales] = useState([]);
  const [selectedSaleData, setSelectedSaleData] = useState(null);
  const [returnQuantities, setReturnQuantities] = useState({});
  const [exchangeItems, setExchangeItems] = useState([]);
  const [products, setProducts] = useState([]);

  const [reason, setReason] = useState('');
  const [refundMode, setRefundMode] = useState('CREDIT_NOTE');
  const [additionalCashPaid, setAdditionalCashPaid] = useState('0');
  const [additionalUpiPaid, setAdditionalUpiPaid] = useState('0');
  const [submitting, setSubmitting] = useState(false);

  const loadReturns = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/returns', { params: { search, page, limit: 25 } });
      setReturns(res.data.data.items);
      setPagination(res.data.data.pagination);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load returns'));
    } finally {
      setLoading(false);
    }
  }, [search, page, toast]);

  useEffect(() => {
    loadReturns();
  }, [loadReturns]);

  const openModal = async () => {
    setModalOpen(true);
    setSelectedSaleData(null);
    setReturnQuantities({});
    setExchangeItems([]);
    setReason('');
    try {
      const [salesRes, prodRes] = await Promise.all([
        api.get('/sales', { params: { limit: 25 } }),
        api.get('/products', { params: { limit: 200 } }),
      ]);
      setMatchedSales(salesRes.data.data.items.filter((s) => s.status !== 'CANCELLED'));
      setProducts(prodRes.data.data.items);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const searchInvoices = async () => {
    try {
      const res = await api.get('/sales', { params: { search: invoiceQuery, limit: 20 } });
      setMatchedSales(res.data.data.items.filter((s) => s.status !== 'CANCELLED'));
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const selectInvoice = async (saleId) => {
    try {
      const res = await api.get(`/sales/${saleId}`);
      setSelectedSaleData(res.data.data);
      setReturnQuantities({});
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const addExchangeItem = () => {
    if (products.length === 0) return;
    const p = products[0];
    setExchangeItems((prev) => [
      ...prev,
      {
        productId: p._id,
        quantity: '1',
        unitPrice: (p.sellingPricePaise / 100).toFixed(2),
      },
    ]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedSaleData) return;

    const returnedItems = Object.entries(returnQuantities)
      .filter(([, q]) => Number(q) > 0)
      .map(([saleItemId, quantity]) => ({ saleItemId, quantity: Number(quantity) }));

    if (returnedItems.length === 0) {
      toast.error('Select at least one item quantity to return');
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/returns', {
        originalSaleId: selectedSaleData.sale._id,
        reason,
        returnedItems,
        exchangeItems: exchangeItems.map((ex) => ({
          productId: ex.productId,
          quantity: Number(ex.quantity),
          unitPrice: Number(ex.unitPrice),
        })),
        refundMode,
        additionalCashPaid: Number(additionalCashPaid || 0),
        additionalUpiPaid: Number(additionalUpiPaid || 0),
      });
      toast.success('Return / Exchange processed and stock updated');
      setModalOpen(false);
      loadReturns();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="relative min-w-[220px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search return # or reason..."
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Process Return / Exchange
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading returns history..." />
      ) : returns.length === 0 ? (
        <EmptyState
          icon={RotateCcw}
          title="No returns or exchanges"
          description="Processed item returns, refunds, credit notes, and product exchanges will appear here."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Return #</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Original Invoice</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3 text-right">Return Value</th>
                  <th className="px-4 py-3 text-right">Exchange Value</th>
                  <th className="px-4 py-3 text-center">Settlement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {returns.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {r.returnNumber}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatDate(r.returnDate)}</td>
                    <td className="px-4 py-3 font-mono text-xs text-blue-600">
                      {r.originalSale?.invoiceNumber || '-'}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {r.customer?.name || '-'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{r.reason}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatCurrency(r.totalReturnValuePaise)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {formatCurrency(r.totalExchangeValuePaise)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <StatusBadge label={r.settlementType.replace(/_/g, ' ')} variant="blue" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination pagination={pagination} onPageChange={setPage} />
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-semibold text-slate-900">Process Return or Exchange</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!selectedSaleData ? (
              <div className="mt-4 space-y-4">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={invoiceQuery}
                      onChange={(e) => setInvoiceQuery(e.target.value)}
                      placeholder="Search original invoice # or customer..."
                      className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={searchInvoices}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
                  >
                    Search
                  </button>
                </div>

                <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                  {matchedSales.map((s) => (
                    <button
                      key={s._id}
                      type="button"
                      onClick={() => selectInvoice(s._id)}
                      className="flex w-full items-center justify-between px-4 py-3 text-left text-sm hover:bg-blue-50"
                    >
                      <div>
                        <p className="font-mono font-semibold text-blue-700">{s.invoiceNumber}</p>
                        <p className="text-xs text-slate-500">
                          {s.customerSnapshot?.name} &bull; {formatDate(s.invoiceDate)}
                        </p>
                      </div>
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(s.grandTotalPaise)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm">
                  <div>
                    <strong>Invoice: {selectedSaleData.sale.invoiceNumber}</strong> &bull;{' '}
                    {selectedSaleData.sale.customerSnapshot?.name}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedSaleData(null)}
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    Change Invoice
                  </button>
                </div>

                <div>
                  <h4 className="mb-2 text-xs font-semibold uppercase text-slate-600">
                    1. Select Items &amp; Quantity to Return
                  </h4>
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Item</th>
                        <th className="px-3 py-2 text-right">Billed</th>
                        <th className="px-3 py-2 text-right">Returnable</th>
                        <th className="px-3 py-2 text-right">Return Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedSaleData.items.map((si) => {
                        const maxRet = Number((si.quantity - (si.returnedQty || 0)).toFixed(3));
                        return (
                          <tr key={si._id}>
                            <td className="px-3 py-2 font-medium">{si.productSnapshot.name}</td>
                            <td className="px-3 py-2 text-right">
                              {si.quantity} {si.productSnapshot.unit}
                            </td>
                            <td className="px-3 py-2 text-right">{maxRet}</td>
                            <td className="px-3 py-2 text-right">
                              <input
                                type="number"
                                step="0.001"
                                min="0"
                                max={maxRet}
                                disabled={maxRet <= 0}
                                value={returnQuantities[si._id] || ''}
                                onChange={(e) =>
                                  setReturnQuantities((prev) => ({
                                    ...prev,
                                    [si._id]: e.target.value,
                                  }))
                                }
                                placeholder="0"
                                className="w-20 rounded border border-slate-300 px-2 py-1 text-right text-xs"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Optional Exchange Items */}
                <div className="space-y-2 rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold uppercase text-slate-600">
                      2. Exchange Items (Optional)
                    </h4>
                    <button
                      type="button"
                      onClick={addExchangeItem}
                      className="rounded bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
                    >
                      + Add Exchange Item
                    </button>
                  </div>
                  {exchangeItems.map((ex, idx) => (
                    <div key={idx} className="grid items-center gap-2 sm:grid-cols-12">
                      <select
                        value={ex.productId}
                        onChange={(e) => {
                          const p = products.find((x) => x._id === e.target.value);
                          setExchangeItems((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    productId: e.target.value,
                                    unitPrice: p ? (p.sellingPricePaise / 100).toFixed(2) : row.unitPrice,
                                  }
                                : row
                            )
                          );
                        }}
                        className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-6"
                      >
                        {products.map((p) => (
                          <option key={p._id} value={p._id}>
                            {p.name} (Stock: {p.stockQty})
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="0.001"
                        min="0.001"
                        value={ex.quantity}
                        onChange={(e) =>
                          setExchangeItems((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, quantity: e.target.value } : row))
                          )
                        }
                        className="rounded border border-slate-300 px-2 py-1.5 text-xs sm:col-span-2"
                        placeholder="Qty"
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={ex.unitPrice}
                        onChange={(e) =>
                          setExchangeItems((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, unitPrice: e.target.value } : row))
                          )
                        }
                        className="rounded border border-slate-300 px-2 py-1.5 text-xs sm:col-span-3"
                        placeholder="Rate ₹"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setExchangeItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="flex justify-end text-red-500 sm:col-span-1"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Return Reason *
                    </label>
                    <input
                      type="text"
                      required
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="e.g., Wrong rating / Defective piece"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Refund / Credit Settlement Mode
                    </label>
                    <select
                      value={refundMode}
                      onChange={(e) => setRefundMode(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="CREDIT_NOTE">Adjust Customer Balance / Advance</option>
                      <option value="CASH">Cash Refund</option>
                      <option value="UPI">UPI Refund</option>
                    </select>
                  </div>
                </div>

                {exchangeItems.length > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Extra Cash Paid by Customer (if exchange costs more)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={additionalCashPaid}
                        onChange={(e) => setAdditionalCashPaid(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        Extra UPI Paid by Customer
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={additionalUpiPaid}
                        onChange={(e) => setAdditionalUpiPaid(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    {submitting ? 'Processing...' : 'Confirm Return / Exchange'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
