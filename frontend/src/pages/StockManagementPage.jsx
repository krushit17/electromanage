import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, ArrowLeftRight, AlertTriangle } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatCurrency } from '../utils/formatters.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import Pagination from '../components/common/Pagination.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';

export default function StockManagementPage() {
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState(searchParams.get('filter') || 'all');
  const [page, setPage] = useState(1);

  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustType, setAdjustType] = useState('ADD');
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [saving, setSaving] = useState(false);

  const loadStock = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/stock', {
        params: { search, filterType, page, limit: 30 },
      });
      setItems(res.data.data.items);
      setSummary(res.data.data.summary);
      setPagination(res.data.data.pagination);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load stock overview'));
    } finally {
      setLoading(false);
    }
  }, [search, filterType, page, toast]);

  useEffect(() => {
    loadStock();
  }, [loadStock]);

  const handleAdjust = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/stock/adjust', {
        productId: adjustTarget._id,
        adjustmentType: adjustType,
        quantity: Number(adjustQty),
        reason: adjustReason,
      });
      toast.success('Stock adjusted and movement recorded');
      setAdjustTarget(null);
      setAdjustQty('');
      setAdjustReason('');
      loadStock();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs uppercase text-slate-500">Active Products</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{summary.totalProducts}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs uppercase text-slate-500">Low-Stock Alerts</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{summary.lowStockCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs uppercase text-slate-500">Out of Stock</p>
            <p className="mt-1 text-2xl font-bold text-red-600">{summary.outOfStockCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs uppercase text-slate-500">Inventory Value (Cost)</p>
            <p className="mt-1 text-2xl font-bold text-blue-700">
              {formatCurrency(summary.stockValueCostPaise)}
            </p>
          </div>
        </div>
      )}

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
              placeholder="Search product or SKU..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
            />
          </div>

          <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs font-medium">
            {[
              { id: 'all', label: 'All Stock' },
              { id: 'low', label: 'Low Stock' },
              { id: 'out', label: 'Out of Stock' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilterType(tab.id);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 ${
                  filterType === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <Link
          to="/stock-movements"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeftRight className="h-4 w-4" /> Movement History
        </Link>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading stock levels..." />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Current Stock</th>
                  <th className="px-4 py-3 text-right">Min Alert</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Adjust</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((p) => {
                  const isOut = p.stockQty <= 0;
                  const isLow = !isOut && p.stockQty <= p.minStockLevel;
                  return (
                    <tr key={p._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">{p.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.sku}</td>
                      <td className="px-4 py-3 text-slate-600">{p.category?.name || '-'}</td>
                      <td className="px-4 py-3 text-right font-bold">
                        {p.stockQty} {p.unit}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-500">
                        {p.minStockLevel} {p.unit}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {isOut ? (
                          <StatusBadge label="OUT OF STOCK" variant="red" />
                        ) : isLow ? (
                          <StatusBadge label="LOW STOCK" variant="amber" />
                        ) : (
                          <StatusBadge label="IN STOCK" variant="green" />
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustTarget(p);
                            setAdjustType('ADD');
                            setAdjustQty('');
                            setAdjustReason('');
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" /> Adjust
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination pagination={pagination} onPageChange={setPage} />
        </div>
      )}

      {adjustTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-900">Adjust Stock</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {adjustTarget.name} (Current: <strong>{adjustTarget.stockQty} {adjustTarget.unit}</strong>)
            </p>
            <form onSubmit={handleAdjust} className="mt-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700">Adjustment Type</label>
                <select
                  value={adjustType}
                  onChange={(e) => setAdjustType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="ADD">Add Stock (+)</option>
                  <option value="REMOVE">Remove / Damaged Stock (-)</option>
                  <option value="SET">Set Exact Stock Quantity</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Quantity ({adjustTarget.unit}) *
                </label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  required
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Reason *</label>
                <input
                  type="text"
                  required
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="e.g., Physical stock count correction / Damaged item"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex items-center gap-1.5 text-xs text-amber-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Every adjustment is permanently logged in Stock Movement History.</span>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustTarget(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white"
                >
                  {saving ? 'Saving...' : 'Save Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
