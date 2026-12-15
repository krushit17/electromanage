import { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Server, Database, Layers } from 'lucide-react';
import api from '../api/axios.js';

export default function SetupHomePage({ title = 'ElectroManage Workspace Ready' }) {
  const [health, setHealth] = useState({ loading: true, data: null, error: null });

  useEffect(() => {
    let active = true;
    api
      .get('/health')
      .then((res) => {
        if (active) setHealth({ loading: false, data: res.data, error: null });
      })
      .catch((err) => {
        if (active) {
          setHealth({
            loading: false,
            data: null,
            error: err?.response?.data?.message || err.message || 'Unable to reach API',
          });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20">
              Phase 1 Complete – Foundation &amp; Layout
            </span>
            <h2 className="mt-2 text-2xl font-bold text-slate-900">{title}</h2>
            <p className="mt-1 text-sm text-slate-600">
              The React + Vite + Tailwind frontend shell and Express + MongoDB backend skeleton are
              configured and ready for Phase 2 (Authentication).
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <Server className="h-4 w-4 text-blue-600" />
              <span>Backend API</span>
            </div>
            <div className="mt-2 flex items-center gap-2 text-sm">
              {health.loading ? (
                <span className="text-slate-500">Checking /api/health...</span>
              ) : health.data ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span className="font-medium text-emerald-700">Online</span>
                </>
              ) : (
                <>
                  <AlertCircle className="h-4 w-4 text-amber-600" />
                  <span className="text-amber-700">API offline ({health.error})</span>
                </>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <Database className="h-4 w-4 text-blue-600" />
              <span>MongoDB Status</span>
            </div>
            <p className="mt-2 text-sm font-medium capitalize text-slate-800">
              {health.loading
                ? 'Checking...'
                : health.data?.database || 'Start backend with .env'}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <Layers className="h-4 w-4 text-blue-600" />
              <span>Next Phase</span>
            </div>
            <p className="mt-2 text-sm font-medium text-slate-800">
              Phase 2: Owner Auth &amp; Protected Routes
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
