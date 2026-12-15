import PDFDocument from 'pdfkit';
import { Sale } from '../models/Sale.js';
import { SaleItem } from '../models/SaleItem.js';
import { Payment } from '../models/Payment.js';
import { Customer } from '../models/Customer.js';
import { Supplier } from '../models/Supplier.js';
import { Purchase } from '../models/Purchase.js';
import { Product } from '../models/Product.js';
import { Expense } from '../models/Expense.js';
import { ApiError } from '../utils/ApiError.js';
import { formatINR } from '../utils/money.js';

function buildDateMatch(field, startDate, endDate) {
  if (!startDate && !endDate) return {};
  const range = {};
  if (startDate) range.$gte = new Date(startDate);
  if (endDate) {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    range.$lte = end;
  }
  return { [field]: range };
}

function getDefaultRangeForPeriod(type, startDate, endDate) {
  if (startDate || endDate) {
    return { startDate, endDate };
  }
  const now = new Date();
  if (type === 'daily-sales') {
    const s = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30);
    return { startDate: s.toISOString(), endDate: now.toISOString() };
  }
  if (type === 'weekly-sales') {
    const s = new Date(now.getFullYear(), now.getMonth() - 3, 1);
    return { startDate: s.toISOString(), endDate: now.toISOString() };
  }
  if (type === 'monthly-sales') {
    const s = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    return { startDate: s.toISOString(), endDate: now.toISOString() };
  }
  if (type === 'yearly-sales') {
    const s = new Date(now.getFullYear() - 4, 0, 1);
    return { startDate: s.toISOString(), endDate: now.toISOString() };
  }
  return { startDate, endDate };
}

async function generateGroupedSalesReport(groupFormat, title, startDate, endDate) {
  const dateFilter = buildDateMatch('invoiceDate', startDate, endDate);
  const rows = await Sale.aggregate([
    { $match: { status: { $ne: 'CANCELLED' }, ...dateFilter } },
    {
      $group: {
        _id: { $dateToString: { format: groupFormat, date: '$invoiceDate' } },
        invoices: { $sum: 1 },
        taxablePaise: { $sum: '$taxableAmountPaise' },
        taxPaise: { $sum: '$totalTaxPaise' },
        totalSalesPaise: { $sum: '$grandTotalPaise' },
        cashPaidPaise: { $sum: '$cashPaidPaise' },
        upiPaidPaise: { $sum: '$upiPaidPaise' },
        creditPaise: { $sum: '$dueAmountPaise' },
      },
    },
    { $sort: { _id: -1 } },
  ]);

  const totals = rows.reduce(
    (acc, r) => ({
      invoices: acc.invoices + r.invoices,
      totalSalesPaise: acc.totalSalesPaise + r.totalSalesPaise,
      cashPaidPaise: acc.cashPaidPaise + r.cashPaidPaise,
      upiPaidPaise: acc.upiPaidPaise + r.upiPaidPaise,
      creditPaise: acc.creditPaise + r.creditPaise,
    }),
    { invoices: 0, totalSalesPaise: 0, cashPaidPaise: 0, upiPaidPaise: 0, creditPaise: 0 }
  );

  return {
    title,
    columns: [
      { key: 'period', label: 'Period' },
      { key: 'invoices', label: 'Invoices' },
      { key: 'taxable', label: 'Taxable', isMoney: true },
      { key: 'tax', label: 'GST', isMoney: true },
      { key: 'totalSales', label: 'Total Sales Revenue', isMoney: true },
      { key: 'posCollected', label: 'POS Collected', isMoney: true },
      { key: 'outstanding', label: 'Credit / Due', isMoney: true },
    ],
    rows: rows.map((r) => ({
      period: r._id,
      invoices: r.invoices,
      taxable: r.taxablePaise,
      tax: r.taxPaise,
      totalSales: r.totalSalesPaise,
      posCollected: r.cashPaidPaise + r.upiPaidPaise,
      outstanding: r.creditPaise,
    })),
    summary: [
      { label: 'Total Invoices', value: String(totals.invoices) },
      { label: 'Sales Revenue', value: formatINR(totals.totalSalesPaise) },
      { label: 'Cash + UPI at POS', value: formatINR(totals.cashPaidPaise + totals.upiPaidPaise) },
      { label: 'Unpaid Credit', value: formatINR(totals.creditPaise) },
    ],
  };
}

export async function generateReport(type, { startDate = '', endDate = '' } = {}) {
  const range = getDefaultRangeForPeriod(type, startDate, endDate);

  switch (type) {
    case 'daily-sales':
      return generateGroupedSalesReport('%Y-%m-%d', 'Daily Sales Report', range.startDate, range.endDate);
    case 'weekly-sales':
      return generateGroupedSalesReport('%Y-W%V', 'Weekly Sales Report', range.startDate, range.endDate);
    case 'monthly-sales':
      return generateGroupedSalesReport('%Y-%m', 'Monthly Sales Report', range.startDate, range.endDate);
    case 'yearly-sales':
      return generateGroupedSalesReport('%Y', 'Yearly Sales Report', range.startDate, range.endDate);

    case 'product-sales': {
      const dateMatch = buildDateMatch('saleDoc.invoiceDate', startDate, endDate);
      const rows = await SaleItem.aggregate([
        {
          $lookup: {
            from: 'sales',
            localField: 'sale',
            foreignField: '_id',
            as: 'saleDoc',
          },
        },
        { $unwind: '$saleDoc' },
        { $match: { 'saleDoc.status': { $ne: 'CANCELLED' }, ...dateMatch } },
        {
          $group: {
            _id: '$product',
            name: { $first: '$productSnapshot.name' },
            sku: { $first: '$productSnapshot.sku' },
            unit: { $first: '$productSnapshot.unit' },
            qtySold: { $sum: '$quantity' },
            taxablePaise: { $sum: '$taxableAmountPaise' },
            totalRevenuePaise: { $sum: '$totalPaise' },
            estimatedCostPaise: {
              $sum: { $multiply: ['$quantity', '$productSnapshot.purchasePricePaise'] },
            },
          },
        },
        { $sort: { totalRevenuePaise: -1 } },
      ]);

      return {
        title: 'Product-wise Sales Report',
        columns: [
          { key: 'name', label: 'Product' },
          { key: 'sku', label: 'SKU' },
          { key: 'qtySold', label: 'Qty Sold' },
          { key: 'taxable', label: 'Taxable Sales', isMoney: true },
          { key: 'revenue', label: 'Total Revenue', isMoney: true },
          { key: 'estProfit', label: 'Est. Margin (Excl. GST)', isMoney: true },
        ],
        rows: rows.map((r) => ({
          name: r.name,
          sku: r.sku,
          qtySold: `${Number(r.qtySold.toFixed(3))} ${r.unit}`,
          taxable: r.taxablePaise,
          revenue: r.totalRevenuePaise,
          estProfit: r.taxablePaise - Math.round(r.estimatedCostPaise),
        })),
        summary: [
          { label: 'Products Sold', value: String(rows.length) },
          {
            label: 'Total Revenue',
            value: formatINR(rows.reduce((s, r) => s + r.totalRevenuePaise, 0)),
          },
        ],
      };
    }

    case 'customer-sales': {
      const dateFilter = buildDateMatch('invoiceDate', startDate, endDate);
      const rows = await Sale.aggregate([
        { $match: { status: { $ne: 'CANCELLED' }, ...dateFilter } },
        {
          $group: {
            _id: '$customer',
            name: { $first: '$customerSnapshot.name' },
            mobile: { $first: '$customerSnapshot.mobile' },
            invoices: { $sum: 1 },
            totalPurchasedPaise: { $sum: '$grandTotalPaise' },
            paidPaise: { $sum: '$paidAmountPaise' },
            duePaise: { $sum: '$dueAmountPaise' },
          },
        },
        { $sort: { totalPurchasedPaise: -1 } },
      ]);

      return {
        title: 'Customer-wise Sales Report',
        columns: [
          { key: 'name', label: 'Customer' },
          { key: 'mobile', label: 'Mobile' },
          { key: 'invoices', label: 'Invoices' },
          { key: 'totalPurchased', label: 'Total Sales', isMoney: true },
          { key: 'paid', label: 'Paid / Settled', isMoney: true },
          { key: 'due', label: 'Unpaid Due', isMoney: true },
        ],
        rows: rows.map((r) => ({
          name: r.name,
          mobile: r.mobile,
          invoices: r.invoices,
          totalPurchased: r.totalPurchasedPaise,
          paid: r.paidPaise,
          due: r.duePaise,
        })),
        summary: [
          { label: 'Customers Billed', value: String(rows.length) },
          {
            label: 'Total Sales',
            value: formatINR(rows.reduce((s, r) => s + r.totalPurchasedPaise, 0)),
          },
          { label: 'Total Due', value: formatINR(rows.reduce((s, r) => s + r.duePaise, 0)) },
        ],
      };
    }

    case 'outstanding-credit': {
      const customers = await Customer.find({
        isActive: true,
        outstandingBalancePaise: { $gt: 0 },
      })
        .sort({ outstandingBalancePaise: -1 })
        .lean();

      return {
        title: 'Outstanding Customer Credit (Udhaar) Report',
        columns: [
          { key: 'name', label: 'Customer' },
          { key: 'mobile', label: 'Mobile' },
          { key: 'openingDue', label: 'Opening Due', isMoney: true },
          { key: 'outstanding', label: 'Total Outstanding', isMoney: true },
          { key: 'advance', label: 'Advance Credit', isMoney: true },
        ],
        rows: customers.map((c) => ({
          name: c.name,
          mobile: c.mobile,
          openingDue: c.openingBalanceDuePaise,
          outstanding: c.outstandingBalancePaise,
          advance: c.advanceBalancePaise,
        })),
        summary: [
          { label: 'Customers with Udhaar', value: String(customers.length) },
          {
            label: 'Total Receivable',
            value: formatINR(customers.reduce((s, c) => s + c.outstandingBalancePaise, 0)),
          },
        ],
      };
    }

    case 'payment-collections': {
      const dateFilter = buildDateMatch('paymentDate', startDate, endDate);
      const payments = await Payment.find(dateFilter)
        .populate('customer', 'name mobile')
        .sort({ paymentDate: -1 })
        .lean();

      const totalCash = payments.reduce((s, p) => s + (p.cashAmountPaise || 0), 0);
      const totalUpi = payments.reduce((s, p) => s + (p.upiAmountPaise || 0), 0);

      return {
        title: 'Payment Collection Report (Cash & UPI)',
        columns: [
          { key: 'date', label: 'Date' },
          { key: 'receiptNumber', label: 'Receipt No' },
          { key: 'customer', label: 'Customer' },
          { key: 'method', label: 'Method' },
          { key: 'cash', label: 'Cash', isMoney: true },
          { key: 'upi', label: 'UPI', isMoney: true },
          { key: 'total', label: 'Total Collected', isMoney: true },
        ],
        rows: payments.map((p) => ({
          date: new Date(p.paymentDate).toISOString().slice(0, 10),
          receiptNumber: p.receiptNumber,
          customer: p.customer?.name || '-',
          method: p.paymentMethod,
          cash: p.cashAmountPaise || 0,
          upi: p.upiAmountPaise || 0,
          total: p.amountPaise,
        })),
        summary: [
          { label: 'Receipts Count', value: String(payments.length) },
          { label: 'Cash Collected', value: formatINR(totalCash) },
          { label: 'UPI Collected', value: formatINR(totalUpi) },
          { label: 'Total Collections', value: formatINR(totalCash + totalUpi) },
        ],
      };
    }

    case 'purchases': {
      const dateFilter = buildDateMatch('purchaseDate', startDate, endDate);
      const purchases = await Purchase.find(dateFilter)
        .populate('supplier', 'name')
        .sort({ purchaseDate: -1 })
        .lean();

      return {
        title: 'Purchase Report',
        columns: [
          { key: 'date', label: 'Date' },
          { key: 'purchaseNumber', label: 'Purchase No' },
          { key: 'supplierInvoice', label: 'Supplier Bill' },
          { key: 'supplier', label: 'Supplier' },
          { key: 'total', label: 'Grand Total', isMoney: true },
          { key: 'paid', label: 'Paid', isMoney: true },
          { key: 'due', label: 'Payable Due', isMoney: true },
        ],
        rows: purchases.map((p) => ({
          date: new Date(p.purchaseDate).toISOString().slice(0, 10),
          purchaseNumber: p.purchaseNumber,
          supplierInvoice: p.supplierInvoiceNumber,
          supplier: p.supplier?.name || '-',
          total: p.grandTotalPaise,
          paid: p.paidAmountPaise,
          due: p.dueAmountPaise,
        })),
        summary: [
          { label: 'Total Bills', value: String(purchases.length) },
          {
            label: 'Total Purchase Value',
            value: formatINR(purchases.reduce((s, p) => s + p.grandTotalPaise, 0)),
          },
          {
            label: 'Total Payable Due',
            value: formatINR(purchases.reduce((s, p) => s + p.dueAmountPaise, 0)),
          },
        ],
      };
    }

    case 'supplier-outstanding': {
      const suppliers = await Supplier.find({
        isActive: true,
        outstandingBalancePaise: { $gt: 0 },
      })
        .sort({ outstandingBalancePaise: -1 })
        .lean();

      return {
        title: 'Supplier Outstanding Payable Report',
        columns: [
          { key: 'name', label: 'Supplier' },
          { key: 'mobile', label: 'Mobile' },
          { key: 'gstin', label: 'GSTIN' },
          { key: 'outstanding', label: 'Payable Balance', isMoney: true },
        ],
        rows: suppliers.map((s) => ({
          name: s.name,
          mobile: s.mobile,
          gstin: s.gstin || '-',
          outstanding: s.outstandingBalancePaise,
        })),
        summary: [
          { label: 'Suppliers with Payable', value: String(suppliers.length) },
          {
            label: 'Total Payable',
            value: formatINR(suppliers.reduce((s, x) => s + x.outstandingBalancePaise, 0)),
          },
        ],
      };
    }

    case 'stock': {
      const products = await Product.find({ isArchived: false })
        .populate('category', 'name')
        .sort({ name: 1 })
        .lean();

      const totalStockCost = products.reduce(
        (s, p) => s + Math.round(Math.max(p.stockQty, 0) * p.purchasePricePaise),
        0
      );
      const totalStockRetail = products.reduce(
        (s, p) => s + Math.round(Math.max(p.stockQty, 0) * p.sellingPricePaise),
        0
      );

      return {
        title: 'Stock Valuation Report',
        columns: [
          { key: 'sku', label: 'SKU' },
          { key: 'name', label: 'Product' },
          { key: 'category', label: 'Category' },
          { key: 'stock', label: 'Stock Qty' },
          { key: 'costPrice', label: 'Cost Rate', isMoney: true },
          { key: 'stockValue', label: 'Stock Cost Value', isMoney: true },
        ],
        rows: products.map((p) => ({
          sku: p.sku,
          name: p.name,
          category: p.category?.name || '-',
          stock: `${p.stockQty} ${p.unit}`,
          costPrice: p.purchasePricePaise,
          stockValue: Math.round(Math.max(p.stockQty, 0) * p.purchasePricePaise),
        })),
        summary: [
          { label: 'Active Products', value: String(products.length) },
          { label: 'Total Stock Value (Cost)', value: formatINR(totalStockCost) },
          { label: 'Total Stock Value (Retail)', value: formatINR(totalStockRetail) },
        ],
      };
    }

    case 'low-stock': {
      const products = await Product.find({
        isArchived: false,
        $expr: { $lte: ['$stockQty', '$minStockLevel'] },
      })
        .populate('category', 'name')
        .sort({ stockQty: 1 })
        .lean();

      return {
        title: 'Low-Stock & Out-of-Stock Report',
        columns: [
          { key: 'sku', label: 'SKU' },
          { key: 'name', label: 'Product' },
          { key: 'category', label: 'Category' },
          { key: 'stock', label: 'Available' },
          { key: 'minLevel', label: 'Min Level' },
          { key: 'status', label: 'Status' },
        ],
        rows: products.map((p) => ({
          sku: p.sku,
          name: p.name,
          category: p.category?.name || '-',
          stock: `${p.stockQty} ${p.unit}`,
          minLevel: `${p.minStockLevel} ${p.unit}`,
          status: p.stockQty <= 0 ? 'OUT OF STOCK' : 'LOW STOCK',
        })),
        summary: [
          { label: 'Items Needing Restock', value: String(products.length) },
          {
            label: 'Out of Stock',
            value: String(products.filter((p) => p.stockQty <= 0).length),
          },
        ],
      };
    }

    case 'expenses': {
      const dateFilter = buildDateMatch('expenseDate', startDate, endDate);
      const expenses = await Expense.find(dateFilter).sort({ expenseDate: -1 }).lean();

      return {
        title: 'Expense Report',
        columns: [
          { key: 'date', label: 'Date' },
          { key: 'title', label: 'Title' },
          { key: 'category', label: 'Category' },
          { key: 'method', label: 'Payment Method' },
          { key: 'amount', label: 'Amount', isMoney: true },
        ],
        rows: expenses.map((e) => ({
          date: new Date(e.expenseDate).toISOString().slice(0, 10),
          title: e.title,
          category: e.category,
          method: e.paymentMethod,
          amount: e.amountPaise,
        })),
        summary: [
          { label: 'Expense Entries', value: String(expenses.length) },
          {
            label: 'Total Expenses',
            value: formatINR(expenses.reduce((s, e) => s + e.amountPaise, 0)),
          },
        ],
      };
    }

    case 'profit-estimation': {
      const saleDateFilter = buildDateMatch('invoiceDate', startDate, endDate);
      const payDateFilter = buildDateMatch('paymentDate', startDate, endDate);
      const expDateFilter = buildDateMatch('expenseDate', startDate, endDate);
      const itemDateMatch = buildDateMatch('saleDoc.invoiceDate', startDate, endDate);

      const [salesAgg, paymentsAgg, cogsAgg, expensesAgg] = await Promise.all([
        Sale.aggregate([
          { $match: { status: { $ne: 'CANCELLED' }, ...saleDateFilter } },
          {
            $group: {
              _id: null,
              grossSalesRevenuePaise: { $sum: '$grandTotalPaise' },
              taxableSalesPaise: { $sum: '$taxableAmountPaise' },
              gstCollectedPaise: { $sum: '$totalTaxPaise' },
              creditOutstandingFromSalesPaise: { $sum: '$dueAmountPaise' },
            },
          },
        ]),
        Payment.aggregate([
          { $match: payDateFilter },
          {
            $group: {
              _id: null,
              totalCashAndUpiCollectedPaise: { $sum: '$amountPaise' },
              cashCollectedPaise: { $sum: '$cashAmountPaise' },
              upiCollectedPaise: { $sum: '$upiAmountPaise' },
            },
          },
        ]),
        SaleItem.aggregate([
          {
            $lookup: {
              from: 'sales',
              localField: 'sale',
              foreignField: '_id',
              as: 'saleDoc',
            },
          },
          { $unwind: '$saleDoc' },
          { $match: { 'saleDoc.status': { $ne: 'CANCELLED' }, ...itemDateMatch } },
          {
            $group: {
              _id: null,
              totalCogsPaise: {
                $sum: {
                  $multiply: [
                    { $subtract: ['$quantity', '$returnedQty'] },
                    '$productSnapshot.purchasePricePaise',
                  ],
                },
              },
            },
          },
        ]),
        Expense.aggregate([
          { $match: expDateFilter },
          { $group: { _id: null, totalExpensesPaise: { $sum: '$amountPaise' } } },
        ]),
      ]);

      const sales = salesAgg[0] || {};
      const pay = paymentsAgg[0] || {};
      const cogsPaise = Math.round(cogsAgg[0]?.totalCogsPaise || 0);
      const expensesPaise = expensesAgg[0]?.totalExpensesPaise || 0;
      const taxableSalesPaise = sales.taxableSalesPaise || 0;
      const grossProfitPaise = taxableSalesPaise - cogsPaise;
      const netEstimatedProfitPaise = grossProfitPaise - expensesPaise;

      return {
        title: 'Profit Estimation & Cashflow Distinction Report',
        columns: [
          { key: 'metric', label: 'Financial Metric' },
          { key: 'category', label: 'Classification' },
          { key: 'amount', label: 'Amount', isMoney: true },
        ],
        rows: [
          {
            metric: 'Total Sales Revenue (Incl. GST, Cash + UPI + Credit)',
            category: 'Accrual Revenue',
            amount: sales.grossSalesRevenuePaise || 0,
          },
          {
            metric: 'Taxable Sales Revenue (Excl. GST)',
            category: 'Accrual Revenue',
            amount: taxableSalesPaise,
          },
          {
            metric: 'Actual Cash + UPI Collections (POS + Udhaar Payments)',
            category: 'Cashflow Received',
            amount: pay.totalCashAndUpiCollectedPaise || 0,
          },
          {
            metric: 'Uncollected Credit Sales (Pending Udhaar from Period)',
            category: 'Receivable (Not Cash)',
            amount: sales.creditOutstandingFromSalesPaise || 0,
          },
          {
            metric: 'Estimated Cost of Goods Sold (COGS)',
            category: 'Direct Cost',
            amount: cogsPaise,
          },
          {
            metric: 'Estimated Gross Profit (Taxable Sales - COGS)',
            category: 'Profitability',
            amount: grossProfitPaise,
          },
          {
            metric: 'Total Operating Expenses',
            category: 'Operating Cost',
            amount: expensesPaise,
          },
          {
            metric: 'Estimated Net Profit (Gross Profit - Expenses)',
            category: 'Net Profitability',
            amount: netEstimatedProfitPaise,
          },
        ],
        summary: [
          { label: 'Sales Revenue', value: formatINR(sales.grossSalesRevenuePaise || 0) },
          { label: 'Actual Collections', value: formatINR(pay.totalCashAndUpiCollectedPaise || 0) },
          { label: 'Gross Profit', value: formatINR(grossProfitPaise) },
          { label: 'Net Estimated Profit', value: formatINR(netEstimatedProfitPaise) },
        ],
      };
    }

    case 'gst-summary': {
      const itemDateMatch = buildDateMatch('saleDoc.invoiceDate', startDate, endDate);
      const rows = await SaleItem.aggregate([
        {
          $lookup: {
            from: 'sales',
            localField: 'sale',
            foreignField: '_id',
            as: 'saleDoc',
          },
        },
        { $unwind: '$saleDoc' },
        { $match: { 'saleDoc.status': { $ne: 'CANCELLED' }, ...itemDateMatch } },
        {
          $group: {
            _id: '$gstRate',
            lineItems: { $sum: 1 },
            taxablePaise: { $sum: '$taxableAmountPaise' },
            cgstPaise: { $sum: '$cgstPaise' },
            sgstPaise: { $sum: '$sgstPaise' },
            igstPaise: { $sum: '$igstPaise' },
            totalValuePaise: { $sum: '$totalPaise' },
          },
        },
        { $sort: { _id: 1 } },
      ]);

      const totalTaxable = rows.reduce((s, r) => s + r.taxablePaise, 0);
      const totalGst = rows.reduce(
        (s, r) => s + r.cgstPaise + r.sgstPaise + r.igstPaise,
        0
      );

      return {
        title: 'GSTR-1 Tax-Slab Summary Report',
        columns: [
          { key: 'slab', label: 'GST Rate' },
          { key: 'items', label: 'Line Items' },
          { key: 'taxable', label: 'Taxable Value', isMoney: true },
          { key: 'cgst', label: 'CGST', isMoney: true },
          { key: 'sgst', label: 'SGST', isMoney: true },
          { key: 'igst', label: 'IGST', isMoney: true },
          { key: 'totalTax', label: 'Total GST', isMoney: true },
          { key: 'invoiceValue', label: 'Total Incl. GST', isMoney: true },
        ],
        rows: rows.map((r) => ({
          slab: `${r._id}% GST`,
          items: r.lineItems,
          taxable: r.taxablePaise,
          cgst: r.cgstPaise,
          sgst: r.sgstPaise,
          igst: r.igstPaise,
          totalTax: r.cgstPaise + r.sgstPaise + r.igstPaise,
          invoiceValue: r.totalValuePaise,
        })),
        summary: [
          { label: 'Taxable Sales', value: formatINR(totalTaxable) },
          { label: 'Total GST Output', value: formatINR(totalGst) },
          { label: 'Gross Tax Value', value: formatINR(totalTaxable + totalGst) },
        ],
      };
    }

    default:
      throw new ApiError(400, `Unknown report type: ${type}`);
  }
}

export function reportToCsv(report) {
  const headers = report.columns.map((c) => `"${c.label.replace(/"/g, '""')}"`).join(',');
  const lines = report.rows.map((row) =>
    report.columns
      .map((col) => {
        const val = col.isMoney ? (Number(row[col.key] || 0) / 100).toFixed(2) : row[col.key] ?? '';
        return `"${String(val).replace(/"/g, '""')}"`;
      })
      .join(',')
  );
  return [headers, ...lines].join('\n');
}

export function reportToPdfBuffer(report, settings) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 32 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(15).font('Helvetica-Bold').fillColor('#0f172a').text(settings.shopName || 'ElectroManage');
    doc.fontSize(12).font('Helvetica-Bold').fillColor('#1d4ed8').text(report.title);
    doc.fontSize(8).font('Helvetica').fillColor('#64748b').text(`Generated on ${new Date().toLocaleString('en-IN')}`);
    doc.moveDown(0.8);

    if (report.summary?.length) {
      doc.fontSize(9).font('Helvetica-Bold').fillColor('#0f172a');
      doc.text(report.summary.map((s) => `${s.label}: ${s.value}`).join('   |   '));
      doc.moveDown(0.8);
    }

    const colWidth = (doc.page.width - 64) / report.columns.length;
    let y = doc.y;
    doc.rect(32, y, doc.page.width - 64, 18).fill('#0f172a');
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8);
    report.columns.forEach((col, i) => {
      doc.text(col.label, 35 + i * colWidth, y + 5, {
        width: colWidth - 6,
        align: col.isMoney ? 'right' : 'left',
      });
    });

    y += 20;
    doc.font('Helvetica').fontSize(8).fillColor('#0f172a');

    report.rows.slice(0, 120).forEach((row, idx) => {
      if (y > 530) {
        doc.addPage();
        y = 32;
      }
      if (idx % 2 === 1) {
        doc.rect(32, y - 2, doc.page.width - 64, 16).fill('#f8fafc');
        doc.fillColor('#0f172a');
      }
      report.columns.forEach((col, i) => {
        const val = col.isMoney ? formatINR(row[col.key] || 0) : String(row[col.key] ?? '');
        doc.text(val, 35 + i * colWidth, y + 2, {
          width: colWidth - 6,
          align: col.isMoney ? 'right' : 'left',
        });
      });
      y += 16;
    });

    doc.end();
  });
}
