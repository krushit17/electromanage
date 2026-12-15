import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowLeftRight } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatDateTime } from '../utils/formatters.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';
import Pagination from '../components/common/Pagination.jsx';

export default function StockMovementsPage() {
  const toast = useToast();
  const [movements, setMovements] = useState([]);
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);

  const [productId, setProductId] = useState('');
  const [type, setType] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    api
      .get('/products', { params: { limit: 200, includeArchived: true } })
      .then((res) => setProducts(res.data.data.items))
      .catch(() => {});
  }, []);

  const loadMovements = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/stock/movements', {
        params: { productId, type, startDate, endDate, page, limit: 30 },
      });
      setMovements(res.data.data.items);
      setPagination(res.data.data.pagination);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load stock movements'));
    } finally {
      setLoading(false);
    }
  }, [productId, type, startDate, endDate, page, toast]);

  useEffect(() => {
    loadMovements();
  }, [loadMovements]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/stock"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Stock Management
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <select
          value={productId}
          onChange={(e) => {
            setProductId(e.target.value);
            setPage(1);
          }}
          className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Products</option>
          {products.map((p) => (
            <option key={p._id} value={p._id}>
              {p.name} ({p.sku})
            </option>
          ))}
        </select>

        <select
          value={type}
          onChange={(e) => {
            setType(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Movement Types</option>
          <option value="IN">Stock IN</option>
          <option value="OUT">Stock OUT</option>
          <option value="ADJUSTMENT">Manual Adjustment</option>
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

      {loading ? (
        <LoadingSpinner label="Loading stock movement audit trail..." />
      ) : movements.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="No stock movements recorded"
          description="Purchases, sales, returns, and manual adjustments will appear here automatically."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Reason / Reference</th>
                  <th className="px-4 py-3 text-right">Prev</th>
                  <th className="px-4 py-3 text-right">Change</th>
                  <th className="px-4 py-3 text-right">New</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((m) => (
                  <tr key={m._id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {formatDateTime(m.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{m.product?.name || '-'}</p>
                      <p className="font-mono text-xs text-slate-400">{m.product?.sku}</p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={m.type}
                        variant={m.type === 'IN' ? 'green' : m.type === 'OUT' ? 'red' : 'blue'}
                      />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <p className="font-semibold">{m.reason.replace(/_/g, ' ')}</p>
                      <p className="text-slate-500">
                        {m.referenceNumber ? `${m.referenceNumber} • ` : ''}
                        {m.notes}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-500">{m.previousStock}</td>
                    <td
                      className={`px-4 py-3 text-right font-bold ${
                        m.quantityDelta > 0 ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      {m.newStock} {m.product?.unit}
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
