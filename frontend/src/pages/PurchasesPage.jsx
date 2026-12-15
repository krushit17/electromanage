import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, ShoppingBag, Eye, Trash2, X } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatCurrency, formatDate, todayInputValue } from '../utils/formatters.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';
import Pagination from '../components/common/Pagination.jsx';

export default function PurchasesPage() {
  const toast = useToast();
  const [purchases, setPurchases] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [page, setPage] = useState(1);

  const [detailModal, setDetailModal] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    supplierId: '',
    supplierInvoiceNumber: '',
    purchaseDate: todayInputValue(),
    taxType: 'INTRA_STATE',
    paidAmount: '0',
    paymentMethod: 'CREDIT',
    referenceNumber: '',
    notes: '',
    updateProductCostPrice: true,
    items: [],
  });

  const loadPurchases = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/purchases', {
        params: { search, paymentStatus, page, limit: 25 },
      });
      setPurchases(res.data.data.items);
      setPagination(res.data.data.pagination);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load purchases'));
    } finally {
      setLoading(false);
    }
  }, [search, paymentStatus, page, toast]);

  useEffect(() => {
    loadPurchases();
  }, [loadPurchases]);

  const openCreateModal = async () => {
    try {
      const [supRes, prodRes] = await Promise.all([
        api.get('/suppliers', { params: { limit: 200 } }),
        api.get('/products', { params: { limit: 200 } }),
      ]);
      const sups = supRes.data.data.items;
      const prods = prodRes.data.data.items;
      setSuppliers(sups);
      setProducts(prods);
      setForm({
        supplierId: sups[0]?._id || '',
        supplierInvoiceNumber: '',
        purchaseDate: todayInputValue(),
        taxType: 'INTRA_STATE',
        paidAmount: '0',
        paymentMethod: 'CREDIT',
        referenceNumber: '',
        notes: '',
        updateProductCostPrice: true,
        items:
          prods.length > 0
            ? [
                {
                  productId: prods[0]._id,
                  quantity: '1',
                  purchasePrice: (prods[0].purchasePricePaise / 100).toFixed(2),
                  gstRate: String(prods[0].gstRate),
                },
              ]
            : [],
      });
      setCreateOpen(true);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const addPurchaseRow = () => {
    if (products.length === 0) return;
    const first = products[0];
    setForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          productId: first._id,
          quantity: '1',
          purchasePrice: (first.purchasePricePaise / 100).toFixed(2),
          gstRate: String(first.gstRate),
        },
      ],
    }));
  };

  const updateRow = (idx, field, value) => {
    setForm((prev) => {
      const next = [...prev.items];
      next[idx] = { ...next[idx], [field]: value };
      if (field === 'productId') {
        const prod = products.find((p) => p._id === value);
        if (prod) {
          next[idx].purchasePrice = (prod.purchasePricePaise / 100).toFixed(2);
          next[idx].gstRate = String(prod.gstRate);
        }
      }
      return { ...prev, items: next };
    });
  };

  const removeRow = (idx) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }));
  };

  const estimatedTotalPaise = useMemo(() => {
    return form.items.reduce((sum, item) => {
      const qty = Math.max(0, Number(item.quantity || 0));
      const rate = Math.round(Math.max(0, Number(item.purchasePrice || 0)) * 100);
      const taxable = Math.round(qty * rate);
      const tax = Math.round((taxable * Number(item.gstRate || 0)) / 100);
      return sum + taxable + tax;
    }, 0);
  }, [form.items]);

  const handleSavePurchase = async (e) => {
    e.preventDefault();
    if (!form.supplierId || form.items.length === 0) {
      toast.error('Select supplier and add at least one product');
      return;
    }
    setSaving(true);
    try {
      await api.post('/purchases', {
        ...form,
        paidAmount: Number(form.paidAmount || 0),
        items: form.items.map((i) => ({
          productId: i.productId,
          quantity: Number(i.quantity),
          purchasePrice: Number(i.purchasePrice),
          gstRate: Number(i.gstRate),
        })),
      });
      toast.success('Purchase saved & product stock updated');
      setCreateOpen(false);
      loadPurchases();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const viewDetails = async (id) => {
    try {
      const res = await api.get(`/purchases/${id}`);
      setDetailModal(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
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
              placeholder="Search Purchase # or Supplier Invoice #..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
            />
          </div>

          <select
            value={paymentStatus}
            onChange={(e) => {
              setPaymentStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Statuses</option>
            <option value="PAID">Paid</option>
            <option value="PARTIAL">Partial</option>
            <option value="UNPAID">Unpaid</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Record Purchase
        </button>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading purchases..." />
      ) : purchases.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="No purchases recorded"
          description="Record supplier stock purchases to automatically increase product inventory and track payables."
          action={
            <button
              type="button"
              onClick={openCreateModal}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white"
            >
              Record First Purchase
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Purchase #</th>
                  <th className="px-4 py-3">Supplier Bill</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Supplier</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Due</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchases.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {p.purchaseNumber}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {p.supplierInvoiceNumber}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatDate(p.purchaseDate)}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {p.supplier?.name || '-'}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatCurrency(p.grandTotalPaise)}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-700">
                      {formatCurrency(p.paidAmountPaise)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-red-600">
                      {formatCurrency(p.dueAmountPaise)}
                    </td>
                    <td className="px-4 py-3 text-center">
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
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => viewDetails(p._id)}
                        className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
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

      {/* Create Purchase Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-semibold text-slate-900">Record Stock Purchase</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSavePurchase} className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">Supplier *</label>
                  <select
                    required
                    value={form.supplierId}
                    onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Select Supplier</option>
                    {suppliers.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name} ({s.mobile})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Supplier Bill No *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.supplierInvoiceNumber}
                    onChange={(e) =>
                      setForm({ ...form, supplierInvoiceNumber: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Purchase Date</label>
                  <input
                    type="date"
                    required
                    value={form.purchaseDate}
                    onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Items Table */}
              <div className="space-y-2 rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase text-slate-600">
                    Purchased Items
                  </span>
                  <button
                    type="button"
                    onClick={addPurchaseRow}
                    className="inline-flex items-center gap-1 rounded bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Item
                  </button>
                </div>

                {form.items.map((item, idx) => (
                  <div key={idx} className="grid items-end gap-2 sm:grid-cols-12">
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] text-slate-500">Product</label>
                      <select
                        value={item.productId}
                        onChange={(e) => updateRow(idx, 'productId', e.target.value)}
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs"
                      >
                        {products.map((p) => (
                          <option key={p._id} value={p._id}>
                            {p.name} ({p.sku})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-500">Qty</label>
                      <input
                        type="number"
                        step="0.001"
                        min="0.001"
                        required
                        value={item.quantity}
                        onChange={(e) => updateRow(idx, 'quantity', e.target.value)}
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-500">Rate (₹)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={item.purchasePrice}
                        onChange={(e) => updateRow(idx, 'purchasePrice', e.target.value)}
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-500">GST %</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={item.gstRate}
                        onChange={(e) => updateRow(idx, 'gstRate', e.target.value)}
                        className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        className="rounded p-1.5 text-red-500 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-4">
                <div>
                  <p className="text-xs text-slate-500">Purchase Grand Total</p>
                  <p className="mt-1 text-lg font-bold text-blue-700">
                    {formatCurrency(estimatedTotalPaise)}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Paid Now (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.paidAmount}
                    onChange={(e) => setForm({ ...form, paidAmount: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Method</label>
                  <select
                    value={form.paymentMethod}
                    onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="CREDIT">Credit</option>
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="BANK_TRANSFER">Bank Transfer</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.updateProductCostPrice}
                      onChange={(e) =>
                        setForm({ ...form, updateProductCostPrice: e.target.checked })
                      }
                    />
                    Update product cost price
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  {saving ? 'Saving...' : 'Save Purchase & Add Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Purchase Detail Modal */}
      {detailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {detailModal.purchase.purchaseNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  Supplier: {detailModal.purchase.supplier?.name} &bull; Bill:{' '}
                  {detailModal.purchase.supplierInvoiceNumber} &bull;{' '}
                  {formatDate(detailModal.purchase.purchaseDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <table className="mt-4 w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2">Product</th>
                  <th className="px-3 py-2 text-right">Qty</th>
                  <th className="px-3 py-2 text-right">Rate</th>
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detailModal.items.map((item) => (
                  <tr key={item._id}>
                    <td className="px-3 py-2 font-medium">{item.productSnapshot.name}</td>
                    <td className="px-3 py-2 text-right">
                      {item.quantity} {item.productSnapshot.unit}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {formatCurrency(item.purchasePricePaise)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold">
                      {formatCurrency(item.totalPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-4 flex justify-between rounded-lg bg-slate-50 p-3 text-sm font-semibold">
              <span>Grand Total: {formatCurrency(detailModal.purchase.grandTotalPaise)}</span>
              <span className="text-red-600">
                Payable Due: {formatCurrency(detailModal.purchase.dueAmountPaise)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
