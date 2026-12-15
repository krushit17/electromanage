import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  UserPlus,
  ShoppingCart,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/axios.js';
import { useToast } from '../context/ToastContext.jsx';
import {
  formatCurrency,
  generateIdempotencyKey,
  todayInputValue,
} from '../utils/formatters.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';

export default function PosBillingPage() {
  const toast = useToast();
  const navigate = useNavigate();

  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  const [productSearch, setProductSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [cart, setCart] = useState([]);

  const [invoiceDate, setInvoiceDate] = useState(todayInputValue());
  const [taxType, setTaxType] = useState('INTRA_STATE');
  const [extraDiscount, setExtraDiscount] = useState('0');
  const [applyRoundOff, setApplyRoundOff] = useState(false);

  const [cashPaid, setCashPaid] = useState('0');
  const [upiPaid, setUpiPaid] = useState('0');
  const [advanceUsed, setAdvanceUsed] = useState('0');
  const [upiReference, setUpiReference] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey('sale'));

  // Quick Add Customer modal
  const [custModal, setCustModal] = useState(false);
  const [newCust, setNewCust] = useState({ name: '', mobile: '', address: '', gstin: '' });
  const [savingCust, setSavingCust] = useState(false);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, custRes, setRes] = await Promise.all([
        api.get('/products', { params: { limit: 200 } }),
        api.get('/customers', { params: { limit: 200 } }),
        api.get('/settings'),
      ]);
      setProducts(prodRes.data.data.items);
      const custList = custRes.data.data.items;
      setCustomers(custList);
      const shopSettings = setRes.data.data;
      setSettings(shopSettings);
      setTaxType(shopSettings?.gstConfig?.defaultTaxType || 'INTRA_STATE');
      if (custList.length > 0) {
        setCustomerId(custList[0]._id);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load POS data'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c._id === customerId) || null,
    [customers, customerId]
  );

  // Auto-detect INTRA_STATE vs INTER_STATE when customer changes
  useEffect(() => {
    if (!settings || !selectedCustomer) return;
    if (settings.stateCode && selectedCustomer.stateCode) {
      setTaxType(
        settings.stateCode === selectedCustomer.stateCode ? 'INTRA_STATE' : 'INTER_STATE'
      );
    }
  }, [selectedCustomer, settings]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.brand || '').toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) => c.name.toLowerCase().includes(q) || c.mobile.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const allowNegative = Boolean(settings?.allowNegativeStockOverride);
  const gstEnabled = settings?.gstConfig?.enableGst !== false;
  const priceInclusive = settings?.gstConfig?.priceInclusiveOfGst === true;

  const addToCart = (product) => {
    if (!allowNegative && product.stockQty <= 0) {
      toast.error(`"${product.name}" is out of stock`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((i) => i.product._id === product._id);
      if (existing) {
        const nextQty = Number((existing.quantity + 1).toFixed(3));
        if (!allowNegative && nextQty > product.stockQty) {
          toast.error(`Only ${product.stockQty} ${product.unit} available in stock`);
          return prev;
        }
        return prev.map((i) =>
          i.product._id === product._id ? { ...i, quantity: nextQty } : i
        );
      }
      const initialQty = !allowNegative && product.stockQty < 1 ? product.stockQty : 1;
      return [
        ...prev,
        {
          product,
          quantity: initialQty,
          unitPrice: (product.sellingPricePaise / 100).toFixed(2),
          discount: '0',
        },
      ];
    });
  };

  const handleSearchKeyDown = (e) => {
    if (e.key !== 'Enter') return;
    const q = productSearch.trim().toLowerCase();
    if (!q) return;

    const exactSku = products.find((p) => p.sku.toLowerCase() === q);
    const target = exactSku || (filteredProducts.length === 1 ? filteredProducts[0] : null);
    if (target) {
      e.preventDefault();
      addToCart(target);
      setProductSearch('');
      toast.info(`Added ${target.name} to cart`);
    }
  };

  const updateCartItem = (productId, field, value) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.product._id !== productId) return item;
        if (field === 'quantity') {
          const num = Number(value);
          if (!allowNegative && num > item.product.stockQty) {
            toast.error(
              `Max available for ${item.product.name} is ${item.product.stockQty} ${item.product.unit}`
            );
            return item;
          }
          return { ...item, quantity: value };
        }
        return { ...item, [field]: value };
      })
    );
  };

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((i) => i.product._id !== productId));
  };

  // Live totals mirror backend gstCalculator logic in integer paise
  const totals = useMemo(() => {
    const computed = cart.map((item) => {
      const qty = Math.max(0, Number(item.quantity || 0));
      const ratePaise = Math.round(Math.max(0, Number(item.unitPrice || 0)) * 100);
      const grossPaise = Math.round(qty * ratePaise);
      const discPaise = Math.min(
        Math.round(Math.max(0, Number(item.discount || 0)) * 100),
        grossPaise
      );
      const netPaise = grossPaise - discPaise;
      const effGst = gstEnabled ? item.product.gstRate : 0;

      let taxable = netPaise;
      let tax = 0;
      if (effGst > 0) {
        if (priceInclusive) {
          taxable = Math.round((netPaise * 100) / (100 + effGst));
          tax = netPaise - taxable;
        } else {
          tax = Math.round((taxable * effGst) / 100);
        }
      }
      return { grossPaise, discPaise, taxable, tax, effGst };
    });

    const subtotalPaise = computed.reduce((s, c) => s + c.grossPaise, 0);
    const itemDiscSum = computed.reduce((s, c) => s + c.discPaise, 0);
    const preExtraTaxable = computed.reduce((s, c) => s + c.taxable, 0);
    const extraDiscPaise = Math.min(
      Math.round(Math.max(0, Number(extraDiscount || 0)) * 100),
      preExtraTaxable
    );

    const ratio =
      extraDiscPaise > 0 && preExtraTaxable > 0
        ? (preExtraTaxable - extraDiscPaise) / preExtraTaxable
        : 1;

    let taxableAmountPaise = 0;
    let cgstPaise = 0;
    let sgstPaise = 0;
    let igstPaise = 0;

    computed.forEach((c) => {
      const t = Math.round(c.taxable * ratio);
      const lineTax = c.effGst > 0 ? Math.round((t * c.effGst) / 100) : 0;
      taxableAmountPaise += t;
      if (taxType === 'INTER_STATE') {
        igstPaise += lineTax;
      } else {
        const half = Math.floor(lineTax / 2);
        cgstPaise += half;
        sgstPaise += lineTax - half;
      }
    });

    const totalTaxPaise = cgstPaise + sgstPaise + igstPaise;
    const rawGrand = taxableAmountPaise + totalTaxPaise;
    let roundOffPaise = 0;
    let grandTotalPaise = rawGrand;
    if (applyRoundOff) {
      grandTotalPaise = Math.round(rawGrand / 100) * 100;
      roundOffPaise = grandTotalPaise - rawGrand;
    }

    return {
      subtotalPaise,
      discountPaise: itemDiscSum + extraDiscPaise,
      taxableAmountPaise,
      cgstPaise,
      sgstPaise,
      igstPaise,
      totalTaxPaise,
      roundOffPaise,
      grandTotalPaise,
    };
  }, [cart, extraDiscount, taxType, gstEnabled, priceInclusive, applyRoundOff]);

  const cashPaise = Math.round(Math.max(0, Number(cashPaid || 0)) * 100);
  const upiPaise = Math.round(Math.max(0, Number(upiPaid || 0)) * 100);
  const advPaise = Math.round(Math.max(0, Number(advanceUsed || 0)) * 100);
  const totalPaidPaise = cashPaise + upiPaise + advPaise;
  const duePaise = Math.max(0, totals.grandTotalPaise - totalPaidPaise);
  const overpaid = totalPaidPaise > totals.grandTotalPaise;

  const setPaymentPreset = (mode) => {
    const grandRupees = (totals.grandTotalPaise / 100).toFixed(2);
    if (mode === 'CASH') {
      setCashPaid(grandRupees);
      setUpiPaid('0');
      setAdvanceUsed('0');
    } else if (mode === 'UPI') {
      setCashPaid('0');
      setUpiPaid(grandRupees);
      setAdvanceUsed('0');
    } else if (mode === 'CREDIT') {
      setCashPaid('0');
      setUpiPaid('0');
      setAdvanceUsed('0');
    } else if (mode === 'USE_ADVANCE' && selectedCustomer) {
      const usableAdv = Math.min(selectedCustomer.advanceBalancePaise, totals.grandTotalPaise);
      setAdvanceUsed((usableAdv / 100).toFixed(2));
      setCashPaid('0');
      setUpiPaid('0');
    }
  };

  const handleQuickCreateCustomer = async (e) => {
    e.preventDefault();
    setSavingCust(true);
    try {
      const res = await api.post('/customers', newCust);
      const created = res.data.data;
      setCustomers((prev) => [created, ...prev]);
      setCustomerId(created._id);
      setCustModal(false);
      setNewCust({ name: '', mobile: '', address: '', gstin: '' });
      toast.success(`Customer "${created.name}" created and selected`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingCust(false);
    }
  };

  const handleCompleteSale = async () => {
    if (!customerId) {
      toast.error('Please select or create a customer');
      return;
    }
    if (cart.length === 0) {
      toast.error('Add at least one product to the cart');
      return;
    }
    if (cart.some((i) => Number(i.quantity) <= 0)) {
      toast.error('All item quantities must be greater than zero');
      return;
    }
    if (overpaid) {
      toast.error('Paid + Advance amount cannot exceed the Grand Total');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        customerId,
        invoiceDate,
        taxType,
        extraDiscount: Number(extraDiscount || 0),
        applyRoundOff,
        cashPaid: Number(cashPaid || 0),
        upiPaid: Number(upiPaid || 0),
        advanceAmount: Number(advanceUsed || 0),
        upiReference,
        notes,
        idempotencyKey,
        items: cart.map((i) => ({
          productId: i.product._id,
          quantity: Number(i.quantity),
          unitPrice: Number(i.unitPrice),
          discount: Number(i.discount || 0),
        })),
      };

      const res = await api.post('/sales', payload);
      toast.success(`Invoice ${res.data.data.sale.invoiceNumber} created!`);
      setIdempotencyKey(generateIdempotencyKey('sale'));
      navigate(`/sales/${res.data.data.sale._id}`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to complete sale'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading POS billing workspace..." />;

  return (
    <div className="grid gap-6 xl:grid-cols-12">
      {/* Left: Product Picker */}
      <div className="space-y-4 xl:col-span-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search or scan SKU + press Enter..."
              className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          <div className="mt-4 max-h-[68vh] divide-y divide-slate-100 overflow-y-auto pr-1">
            {filteredProducts.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-400">No matching products found.</p>
            ) : (
              filteredProducts.map((p) => {
                const out = p.stockQty <= 0;
                const low = !out && p.stockQty <= p.minStockLevel;
                return (
                  <div
                    key={p._id}
                    className="flex items-center justify-between gap-3 py-3 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{p.name}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono">{p.sku}</span>
                        <span>&bull; GST {p.gstRate}%</span>
                        <span
                          className={`font-semibold ${
                            out ? 'text-red-600' : low ? 'text-amber-600' : 'text-emerald-700'
                          }`}
                        >
                          Stock: {p.stockQty} {p.unit}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-sm font-bold text-slate-900">
                        {formatCurrency(p.sellingPricePaise)}
                      </span>
                      <button
                        type="button"
                        disabled={!allowNegative && out}
                        onClick={() => addToCart(p)}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Right: Customer, Cart & Payment */}
      <div className="space-y-4 xl:col-span-7">
        {/* Customer & Invoice Header */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-6">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold uppercase text-slate-500">Customer *</label>
                <button
                  type="button"
                  onClick={() => setCustModal(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                >
                  <UserPlus className="h-3.5 w-3.5" /> New Customer
                </button>
              </div>
              <input
                type="text"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Filter customer list..."
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-blue-600"
              />
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
              >
                <option value="">Select Customer</option>
                {filteredCustomers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.mobile})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="text-xs font-semibold uppercase text-slate-500">
                Invoice Date
              </label>
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="text-xs font-semibold uppercase text-slate-500">GST Type</label>
              <select
                value={taxType}
                onChange={(e) => setTaxType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600"
              >
                <option value="INTRA_STATE">CGST + SGST</option>
                <option value="INTER_STATE">IGST</option>
              </select>
            </div>
          </div>

          {selectedCustomer && (
            <div className="mt-3 flex flex-wrap items-center gap-4 rounded-lg bg-slate-50 px-3 py-2 text-xs">
              <span>
                Previous Udhaar:{' '}
                <strong
                  className={
                    selectedCustomer.outstandingBalancePaise > 0
                      ? 'text-red-600'
                      : 'text-slate-700'
                  }
                >
                  {formatCurrency(selectedCustomer.outstandingBalancePaise)}
                </strong>
              </span>
              <span>
                Available Advance:{' '}
                <strong className="text-emerald-700">
                  {formatCurrency(selectedCustomer.advanceBalancePaise)}
                </strong>
              </span>
              {selectedCustomer.gstin && (
                <span className="font-mono text-slate-600">GSTIN: {selectedCustomer.gstin}</span>
              )}
            </div>
          )}
        </div>

        {/* Cart Items */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ShoppingCart className="h-4 w-4 text-blue-600" />
              <span>Billing Cart ({cart.length} items)</span>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs font-medium text-red-600 hover:underline"
              >
                Clear Cart
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Click <strong>+ Add</strong> on any electrical item on the left to start billing.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Item</th>
                    <th className="px-3 py-2.5">Qty</th>
                    <th className="px-3 py-2.5">Rate (₹)</th>
                    <th className="px-3 py-2.5">Disc (₹)</th>
                    <th className="px-3 py-2.5 text-center">GST</th>
                    <th className="px-3 py-2.5 text-right">Total</th>
                    <th className="px-2 py-2.5"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {cart.map((item) => {
                    const qty = Math.max(0, Number(item.quantity || 0));
                    const ratePaise = Math.round(Math.max(0, Number(item.unitPrice || 0)) * 100);
                    const gross = Math.round(qty * ratePaise);
                    const disc = Math.min(
                      Math.round(Math.max(0, Number(item.discount || 0)) * 100),
                      gross
                    );
                    const net = gross - disc;
                    const gstRate = gstEnabled ? item.product.gstRate : 0;
                    const lineTotal = priceInclusive
                      ? net
                      : net + Math.round((net * gstRate) / 100);

                    return (
                      <tr key={item.product._id}>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-slate-900">{item.product.name}</p>
                          <p className="text-[11px] text-slate-500">
                            Avail: {item.product.stockQty} {item.product.unit}
                          </p>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateCartItem(
                                  item.product._id,
                                  'quantity',
                                  Math.max(0.25, Number((Number(item.quantity) - 1).toFixed(3)))
                                )
                              }
                              className="rounded border border-slate-200 p-1 hover:bg-slate-100"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <input
                              type="number"
                              step="0.001"
                              min="0.001"
                              value={item.quantity}
                              onChange={(e) =>
                                updateCartItem(item.product._id, 'quantity', e.target.value)
                              }
                              className="w-16 rounded border border-slate-300 px-1.5 py-1 text-center text-xs"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateCartItem(
                                  item.product._id,
                                  'quantity',
                                  Number((Number(item.quantity) + 1).toFixed(3))
                                )
                              }
                              className="rounded border border-slate-200 p-1 hover:bg-slate-100"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={item.unitPrice}
                            onChange={(e) =>
                              updateCartItem(item.product._id, 'unitPrice', e.target.value)
                            }
                            className="w-20 rounded border border-slate-300 px-2 py-1 text-right text-xs"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={item.discount}
                            onChange={(e) =>
                              updateCartItem(item.product._id, 'discount', e.target.value)
                            }
                            className="w-16 rounded border border-slate-300 px-2 py-1 text-right text-xs"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-center text-xs text-slate-600">
                          {gstRate}%
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                          {formatCurrency(lineTotal)}
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.product._id)}
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Summary + Payment Settlement */}
        <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs md:grid-cols-2">
          {/* Totals Breakdown */}
          <div className="space-y-2 border-b border-slate-100 pb-4 text-sm md:border-b-0 md:border-r md:pb-0 md:pr-4">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatCurrency(totals.subtotalPaise)}</span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Extra Bill Discount (₹)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={extraDiscount}
                onChange={(e) => setExtraDiscount(e.target.value)}
                className="w-24 rounded border border-slate-300 px-2 py-1 text-right text-xs"
              />
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Taxable Amount</span>
              <span>{formatCurrency(totals.taxableAmountPaise)}</span>
            </div>
            {taxType === 'INTER_STATE' ? (
              <div className="flex justify-between text-slate-600">
                <span>IGST</span>
                <span>{formatCurrency(totals.igstPaise)}</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between text-slate-600">
                  <span>CGST</span>
                  <span>{formatCurrency(totals.cgstPaise)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>SGST</span>
                  <span>{formatCurrency(totals.sgstPaise)}</span>
                </div>
              </>
            )}
            <label className="flex items-center justify-between text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={applyRoundOff}
                  onChange={(e) => setApplyRoundOff(e.target.checked)}
                />
                Round off to nearest ₹
              </span>
              <span>{formatCurrency(totals.roundOffPaise)}</span>
            </label>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-blue-700">
              <span>Grand Total</span>
              <span>{formatCurrency(totals.grandTotalPaise)}</span>
            </div>
          </div>

          {/* Payment Split */}
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setPaymentPreset('CASH')}
                className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                Full Cash
              </button>
              <button
                type="button"
                onClick={() => setPaymentPreset('UPI')}
                className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              >
                Full UPI
              </button>
              <button
                type="button"
                onClick={() => setPaymentPreset('CREDIT')}
                className="rounded-md bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-100"
              >
                Full Udhaar
              </button>
              {selectedCustomer?.advanceBalancePaise > 0 && (
                <button
                  type="button"
                  onClick={() => setPaymentPreset('USE_ADVANCE')}
                  className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  Apply Advance
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-600">Cash (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={cashPaid}
                  onChange={(e) => setCashPaid(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600">UPI (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={upiPaid}
                  onChange={(e) => setUpiPaid(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600">Advance (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={!selectedCustomer || selectedCustomer.advanceBalancePaise <= 0}
                  value={advanceUsed}
                  onChange={(e) => setAdvanceUsed(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm disabled:bg-slate-100"
                />
              </div>
            </div>

            {upiPaise > 0 && (
              <input
                type="text"
                value={upiReference}
                onChange={(e) => setUpiReference(e.target.value)}
                placeholder="UPI Transaction Ref (optional)"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            )}

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Invoice notes (optional)"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />

            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <span className="font-medium text-slate-600">Credit Remaining (Udhaar):</span>
              <span className={`font-bold ${duePaise > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                {formatCurrency(duePaise)}
              </span>
            </div>

            {overpaid && (
              <div className="flex items-center gap-1.5 text-xs font-medium text-red-600">
                <AlertTriangle className="h-4 w-4" /> Paid amount exceeds Grand Total
              </div>
            )}

            <button
              type="button"
              disabled={submitting || cart.length === 0 || overpaid}
              onClick={handleCompleteSale}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? 'Saving Invoice...' : 'Complete Sale & Generate Invoice'}
            </button>
          </div>
        </div>
      </div>

      {/* Quick Create Customer Modal */}
      {custModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-900">Quick Add Customer</h3>
            <form onSubmit={handleQuickCreateCustomer} className="mt-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-slate-700">Name *</label>
                <input
                  type="text"
                  required
                  value={newCust.name}
                  onChange={(e) => setNewCust({ ...newCust, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Mobile *</label>
                <input
                  type="text"
                  required
                  value={newCust.mobile}
                  onChange={(e) => setNewCust({ ...newCust, mobile: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Address</label>
                <input
                  type="text"
                  value={newCust.address}
                  onChange={(e) => setNewCust({ ...newCust, address: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">GSTIN</label>
                <input
                  type="text"
                  value={newCust.gstin}
                  onChange={(e) => setNewCust({ ...newCust, gstin: e.target.value.toUpperCase() })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCustModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCust}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white"
                >
                  {savingCust ? 'Saving...' : 'Create & Select'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
