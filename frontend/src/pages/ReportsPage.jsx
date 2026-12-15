import { useCallback, useEffect, useState } from 'react';
import { FileDown, BarChart3 } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatCurrency, downloadApiFile } from '../utils/formatters.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';

const REPORT_LIST = [
  { id: 'daily-sales', label: 'Daily Sales Report' },
  { id: 'weekly-sales', label: 'Weekly Sales Report' },
  { id: 'monthly-sales', label: 'Monthly Sales Report' },
  { id: 'yearly-sales', label: 'Yearly Sales Report' },
  { id: 'product-sales', label: 'Product-wise Sales' },
  { id: 'customer-sales', label: 'Customer-wise Sales' },
  { id: 'outstanding-credit', label: 'Outstanding Credit (Udhaar)' },
  { id: 'payment-collections', label: 'Payment Collections (Cash/UPI)' },
  { id: 'purchases', label: 'Purchase Report' },
  { id: 'supplier-outstanding', label: 'Supplier Outstanding' },
  { id: 'stock', label: 'Stock Valuation Report' },
  { id: 'low-stock', label: 'Low-Stock Report' },
  { id: 'expenses', label: 'Expense Report' },
  { id: 'gst-summary', label: 'GSTR-1 Tax Slab Summary' },
  { id: 'profit-estimation', label: 'Profit Estimation & Cashflow' },
];

export default function ReportsPage() {
  const toast = useToast();
  const [reportType, setReportType] = useState('daily-sales');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/reports/${reportType}`, {
        params: { startDate, endDate },
      });
      setReport(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to generate report'));
    } finally {
      setLoading(false);
    }
  }, [reportType, startDate, endDate, toast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const exportQuery = new URLSearchParams({
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
  }).toString();

  const handleExport = async (format) => {
    try {
      const url = `/reports/${reportType}/export?format=${format}${
        exportQuery ? `&${exportQuery}` : ''
      }`;
      await downloadApiFile(api, url, `${reportType}.${format}`);
    } catch (err) {
      toast.error(getErrorMessage(err, `Failed to export ${format.toUpperCase()}`));
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Report Selector */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs lg:col-span-3">
          <div className="mb-2 flex items-center gap-2 px-2 py-1 text-xs font-semibold uppercase text-slate-500">
            <BarChart3 className="h-4 w-4 text-blue-600" /> Business Reports
          </div>
          <div className="space-y-1">
            {REPORT_LIST.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setReportType(r.id)}
                className={`w-full rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                  reportType === r.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Report Content */}
        <div className="space-y-4 lg:col-span-9">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <span className="text-xs text-slate-500">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              {(startDate || endDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setStartDate('');
                    setEndDate('');
                  }}
                  className="text-xs font-medium text-blue-600 hover:underline"
                >
                  Clear Dates
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FileDown className="h-3.5 w-3.5" /> Export CSV
              </button>
              <button
                type="button"
                onClick={() => handleExport('pdf')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <FileDown className="h-3.5 w-3.5" /> Export PDF
              </button>
            </div>
          </div>

          {loading ? (
            <LoadingSpinner label="Generating report..." />
          ) : (
            report && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <h2 className="text-lg font-bold text-slate-900">{report.title}</h2>
                  {report.summary?.length > 0 && (
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {report.summary.map((s) => (
                        <div key={s.label} className="rounded-lg bg-slate-50 p-3">
                          <p className="text-xs text-slate-500">{s.label}</p>
                          <p className="mt-1 text-base font-bold text-slate-900">{s.value}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-600">
                        <tr>
                          {report.columns.map((col) => (
                            <th
                              key={col.key}
                              className={`px-4 py-3 ${col.isMoney ? 'text-right' : ''}`}
                            >
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.rows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={report.columns.length}
                              className="px-4 py-10 text-center text-slate-400"
                            >
                              No records match this report criteria.
                            </td>
                          </tr>
                        ) : (
                          report.rows.map((row, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/70">
                              {report.columns.map((col) => (
                                <td
                                  key={col.key}
                                  className={`px-4 py-3 ${
                                    col.isMoney
                                      ? 'text-right font-medium text-slate-900'
                                      : 'text-slate-700'
                                  }`}
                                >
                                  {col.isMoney ? formatCurrency(row[col.key]) : row[col.key]}
                                </td>
                              ))}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
