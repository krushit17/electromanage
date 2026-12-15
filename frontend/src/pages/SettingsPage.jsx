import { useEffect, useState } from 'react';
import { Save, Upload, Lock, Download } from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import { downloadApiFile } from '../utils/formatters.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';

export default function SettingsPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [form, setForm] = useState({
    shopName: '',
    address: '',
    mobile: '',
    email: '',
    gstin: '',
    state: '',
    stateCode: '',
    logoUrl: '',
    invoicePrefix: 'EM-',
    nextInvoiceNumber: 1,
    receiptPrefix: 'RCP-',
    nextReceiptNumber: 1,
    purchasePrefix: 'PUR-',
    nextPurchaseNumber: 1,
    returnPrefix: 'RET-',
    nextReturnNumber: 1,
    defaultPaymentMethod: 'CASH',
    defaultInvoiceNotes: '',
    termsAndConditions: '',
    lowStockThreshold: 5,
    allowNegativeStockOverride: false,
    gstConfig: {
      enableGst: true,
      defaultTaxType: 'INTRA_STATE',
      priceInclusiveOfGst: false,
    },
  });

  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });
  const [savingPwd, setSavingPwd] = useState(false);
  const [downloadingBackup, setDownloadingBackup] = useState(false);

  const handleDownloadBackup = async () => {
    setDownloadingBackup(true);
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      await downloadApiFile(api, '/settings/backup', `ElectroManage-Backup-${stamp}.json`);
      toast.success('Full shop JSON backup downloaded');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to export backup'));
    } finally {
      setDownloadingBackup(false);
    }
  };

  useEffect(() => {
    api
      .get('/settings')
      .then((res) => {
        const d = res.data.data;
        setForm({
          shopName: d.shopName || '',
          address: d.address || '',
          mobile: d.mobile || '',
          email: d.email || '',
          gstin: d.gstin || '',
          state: d.state || '',
          stateCode: d.stateCode || '',
          logoUrl: d.logoUrl || '',
          invoicePrefix: d.invoicePrefix || 'EM-',
          nextInvoiceNumber: d.nextInvoiceNumber || 1,
          receiptPrefix: d.receiptPrefix || 'RCP-',
          nextReceiptNumber: d.nextReceiptNumber || 1,
          purchasePrefix: d.purchasePrefix || 'PUR-',
          nextPurchaseNumber: d.nextPurchaseNumber || 1,
          returnPrefix: d.returnPrefix || 'RET-',
          nextReturnNumber: d.nextReturnNumber || 1,
          defaultPaymentMethod: d.defaultPaymentMethod || 'CASH',
          defaultInvoiceNotes: d.defaultInvoiceNotes || '',
          termsAndConditions: d.termsAndConditions || '',
          lowStockThreshold: d.lowStockThreshold ?? 5,
          allowNegativeStockOverride: Boolean(d.allowNegativeStockOverride),
          gstConfig: {
            enableGst: d.gstConfig?.enableGst !== false,
            defaultTaxType: d.gstConfig?.defaultTaxType || 'INTRA_STATE',
            priceInclusiveOfGst: Boolean(d.gstConfig?.priceInclusiveOfGst),
          },
        });
      })
      .catch((err) => toast.error(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [toast]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/settings', {
        ...form,
        nextInvoiceNumber: Number(form.nextInvoiceNumber),
        nextReceiptNumber: Number(form.nextReceiptNumber),
        nextPurchaseNumber: Number(form.nextPurchaseNumber),
        nextReturnNumber: Number(form.nextReturnNumber),
        lowStockThreshold: Number(form.lowStockThreshold),
      });
      toast.success('Shop settings updated');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append('logo', file);
      const res = await api.post('/settings/upload-logo', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setForm((prev) => ({ ...prev, logoUrl: res.data.data.logoUrl }));
      toast.success('Shop logo uploaded');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setSavingPwd(true);
    try {
      await api.patch('/auth/password', pwdForm);
      toast.success('Owner password updated');
      setPwdForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingPwd(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading shop settings..." />;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <form
        onSubmit={handleSaveSettings}
        className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Shop Profile &amp; GST Settings</h2>
            <p className="text-xs text-slate-500">
              Changes apply immediately to invoices, receipts, stock rules, and GST calculations.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Shop Name *</label>
            <input
              type="text"
              required
              value={form.shopName}
              onChange={(e) => setForm({ ...form, shopName: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Mobile Number</label>
            <input
              type="text"
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Shop GSTIN</label>
            <input
              type="text"
              value={form.gstin}
              onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">State</label>
            <input
              type="text"
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">GST State Code</label>
            <input
              type="text"
              value={form.stateCode}
              onChange={(e) => setForm({ ...form, stateCode: e.target.value })}
              placeholder="e.g., 24 for Gujarat"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700">Shop Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-slate-700">Shop Logo</label>
            <div className="mt-1 flex items-center gap-3">
              <input
                type="text"
                value={form.logoUrl}
                onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100">
                <Upload className="h-4 w-4" />
                {uploadingLogo ? 'Uploading...' : 'Upload Logo'}
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
            </div>
          </div>
        </div>

        {/* Numbering & Billing Config */}
        <div className="border-t border-slate-100 pt-4">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">
            Invoice Numbering &amp; Inventory Defaults
          </h3>
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-slate-600">Invoice Prefix</label>
              <input
                type="text"
                value={form.invoicePrefix}
                onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value.toUpperCase() })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Next Invoice #</label>
              <input
                type="number"
                min="1"
                value={form.nextInvoiceNumber}
                onChange={(e) => setForm({ ...form, nextInvoiceNumber: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Receipt Prefix</label>
              <input
                type="text"
                value={form.receiptPrefix}
                onChange={(e) => setForm({ ...form, receiptPrefix: e.target.value.toUpperCase() })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Low-Stock Threshold
              </label>
              <input
                type="number"
                min="0"
                value={form.lowStockThreshold}
                onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>
        </div>

        {/* GST Configuration */}
        <div className="border-t border-slate-100 pt-4">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">
            GST &amp; Stock Control Rules
          </h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.gstConfig.enableGst}
                onChange={(e) =>
                  setForm({
                    ...form,
                    gstConfig: { ...form.gstConfig, enableGst: e.target.checked },
                  })
                }
              />
              Enable GST on Invoices
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.gstConfig.priceInclusiveOfGst}
                onChange={(e) =>
                  setForm({
                    ...form,
                    gstConfig: { ...form.gstConfig, priceInclusiveOfGst: e.target.checked },
                  })
                }
              />
              Selling Price Inclusive of GST
            </label>
            <label className="flex items-center gap-2 text-sm text-amber-800">
              <input
                type="checkbox"
                checked={form.allowNegativeStockOverride}
                onChange={(e) =>
                  setForm({ ...form, allowNegativeStockOverride: e.target.checked })
                }
              />
              Allow Negative Stock Override
            </label>
          </div>
        </div>

        <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Default Invoice Notes
            </label>
            <textarea
              rows={2}
              value={form.defaultInvoiceNotes}
              onChange={(e) => setForm({ ...form, defaultInvoiceNotes: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Terms &amp; Conditions
            </label>
            <textarea
              rows={2}
              value={form.termsAndConditions}
              onChange={(e) => setForm({ ...form, termsAndConditions: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </form>

      {/* Data Backup */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Shop Data Backup (JSON)</h3>
          <p className="text-xs text-slate-500">
            Download a complete snapshot of products, customers, invoices, payments, purchases,
            expenses, and settings.
          </p>
        </div>
        <button
          type="button"
          disabled={downloadingBackup}
          onClick={handleDownloadBackup}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-60"
        >
          <Download className="h-4 w-4 text-blue-600" />
          {downloadingBackup ? 'Preparing Backup...' : 'Download JSON Backup'}
        </button>
      </div>

      {/* Change Owner Password */}
      <form
        onSubmit={handlePasswordChange}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-slate-700" />
          <h3 className="text-base font-semibold text-slate-900">Change Owner Password</h3>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">Current Password</label>
            <input
              type="password"
              required
              value={pwdForm.currentPassword}
              onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">
              New Password (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={pwdForm.newPassword}
              onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPwd}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            {savingPwd ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>
    </div>
  );
}
