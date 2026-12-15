import { useCallback, useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatDateTime } from '../utils/formatters.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import EmptyState from '../components/common/EmptyState.jsx';
import StatusBadge from '../components/common/StatusBadge.jsx';
import Pagination from '../components/common/Pagination.jsx';

const ENTITY_TYPES = [
  '',
  'Sale',
  'Payment',
  'Product',
  'Customer',
  'Supplier',
  'Purchase',
  'Return',
  'Expense',
  'ShopSettings',
  'User',
];

export default function AuditLogsPage() {
  const toast = useToast();
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/settings/audit-logs', {
        params: { entityType, page, limit: 30 },
      });
      setLogs(res.data.data.items);
      setPagination(res.data.data.pagination);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load audit logs'));
    } finally {
      setLoading(false);
    }
  }, [entityType, page, toast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-sm text-slate-600">
          Immutable security and financial activity log across sales, payments, stock, and settings.
        </p>

        <select
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Modules</option>
          {ENTITY_TYPES.filter(Boolean).map((et) => (
            <option key={et} value={et}>
              {et}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading audit logs..." />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={ShieldAlert}
          title="No audit logs found"
          description="Financial, stock, and authentication events are recorded automatically."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Module</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Summary</th>
                  <th className="px-4 py-3">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={log.entityType} variant="slate" />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-blue-700">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 text-slate-800">{log.summary}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {log.actor?.email || 'Owner'}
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
