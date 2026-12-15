import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Search, Pencil, Trash2, Eye, Package, AlertTriangle, X } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatCurrency, formatDate } from '../utils/formatters.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import Pagination from '../components/common/Pagination.jsx';

export default function ProductsPage() {
  const toast = useToast();
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [page, setPage] = useState(1);

  const [viewDetail, setViewDetail] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadCategories = useCallback(async () => {
    try {
      const res = await api.get('/categories');
      setCategories(res.data.data);
    } catch {
      // handled silently
    }
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/products', {
        params: {
          search,
          category: categoryFilter,
          lowStock: lowStockOnly,
          includeArchived,
          page,
          limit: 20,
        },
      });
      setProducts(res.data.data.items);
      setPagination(res.data.data.pagination);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load products'));
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, lowStockOnly, includeArchived, page, toast]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const handleOpenDetail = async (id) => {
    try {
      const res = await api.get(`/products/${id}`);
      setViewDetail(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/products/${deleteTarget._id}`);
      toast.success(res.data.message);
      setDeleteTarget(null);
      loadProducts();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, SKU, brand, HSN..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-600"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => {
                setLowStockOnly(e.target.checked);
                setPage(1);
              }}
              className="rounded border-slate-300"
            />
            Low Stock Only
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => {
                setIncludeArchived(e.target.checked);
                setPage(1);
              }}
              className="rounded border-slate-300"
            />
            Show Archived
          </label>
        </div>

        <Link
          to="/products/new"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Add Product
        </Link>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading products..." />
      ) : products.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No products found"
          description="Add your electrical shop inventory items (wires, switches, MCBs, lights, fans) to start billing."
          action={
            <Link
              to="/products/new"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Add First Product
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">SKU / HSN</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Purchase</th>
                  <th className="px-4 py-3 text-right">Selling</th>
                  <th className="px-4 py-3 text-center">GST</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => {
                  const isOut = p.stockQty <= 0;
                  const isLow = !isOut && p.stockQty <= p.minStockLevel;
                  return (
                    <tr
                      key={p._id}
                      className={`hover:bg-slate-50/70 ${p.isArchived ? 'opacity-60' : ''}`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {p.imageUrl ? (
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              className="h-10 w-10 rounded-lg border border-slate-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                              <Package className="h-5 w-5" />
                            </div>
                          )}
                          <div>
                            <p className="font-medium text-slate-900">
                              {p.name}{' '}
                              {p.isArchived && <StatusBadge label="Archived" variant="slate" />}
                            </p>
                            <p className="text-xs text-slate-500">{p.brand || 'No brand'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">
                        <div>{p.sku}</div>
                        {p.hsnCode && <div className="text-slate-400">HSN: {p.hsnCode}</div>}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{p.category?.name || '-'}</td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {formatCurrency(p.purchasePricePaise)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {formatCurrency(p.sellingPricePaise)}
                      </td>
                      <td className="px-4 py-3 text-center text-slate-700">{p.gstRate}%</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {(isOut || isLow) && (
                            <AlertTriangle
                              className={`h-4 w-4 ${isOut ? 'text-red-600' : 'text-amber-500'}`}
                            />
                          )}
                          <span
                            className={`font-semibold ${
                              isOut
                                ? 'text-red-600'
                                : isLow
                                  ? 'text-amber-600'
                                  : 'text-slate-900'
                            }`}
                          >
                            {p.stockQty} {p.unit}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(p._id)}
                            title="View Details"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <Link
                            to={`/products/${p._id}/edit`}
                            title="Edit Product"
                            className="rounded-md p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-600"
                          >
                            <Pencil className="h-4 w-4" />
                          </Link>
                          {!p.isArchived && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              title="Delete or Archive"
                              className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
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

      {/* Product Detail Modal */}
      {viewDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{viewDetail.product.name}</h2>
                <p className="text-xs text-slate-500">
                  SKU: {viewDetail.product.sku} &bull; {viewDetail.product.category?.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewDetail(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 text-sm">
              <div>
                <span className="text-slate-500">Brand:</span>{' '}
                <span className="font-medium">{viewDetail.product.brand || '-'}</span>
              </div>
              <div>
                <span className="text-slate-500">HSN Code:</span>{' '}
                <span className="font-medium">{viewDetail.product.hsnCode || '-'}</span>
              </div>
              <div>
                <span className="text-slate-500">Purchase Price:</span>{' '}
                <span className="font-medium">
                  {formatCurrency(viewDetail.product.purchasePricePaise)}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Selling Price:</span>{' '}
                <span className="font-semibold text-blue-700">
                  {formatCurrency(viewDetail.product.sellingPricePaise)}
                </span>
              </div>
              <div>
                <span className="text-slate-500">GST Rate:</span>{' '}
                <span className="font-medium">{viewDetail.product.gstRate}%</span>
              </div>
              <div>
                <span className="text-slate-500">Available Stock:</span>{' '}
                <span className="font-semibold">
                  {viewDetail.product.stockQty} {viewDetail.product.unit}
                </span>{' '}
                (Min: {viewDetail.product.minStockLevel})
              </div>
            </div>

            {viewDetail.product.description && (
              <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                {viewDetail.product.description}
              </p>
            )}

            <h3 className="mt-5 text-sm font-semibold text-slate-900">Recent Stock Movements</h3>
            {viewDetail.recentMovements.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No stock movements yet.</p>
            ) : (
              <div className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Reason</th>
                      <th className="px-3 py-2 text-right">Change</th>
                      <th className="px-3 py-2 text-right">New Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {viewDetail.recentMovements.map((m) => (
                      <tr key={m._id}>
                        <td className="px-3 py-2">{formatDate(m.createdAt)}</td>
                        <td className="px-3 py-2">{m.reason}</td>
                        <td
                          className={`px-3 py-2 text-right font-semibold ${
                            m.quantityDelta > 0 ? 'text-emerald-600' : 'text-red-600'
                          }`}
                        >
                          {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                        </td>
                        <td className="px-3 py-2 text-right">{m.newStock}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete or Archive Product"
        description={`If "${deleteTarget?.name}" is linked to sales, purchases, or stock movements, it will be safely archived instead of permanently deleted.`}
        confirmLabel="Proceed"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
