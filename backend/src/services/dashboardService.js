import { Sale } from '../models/Sale.js';
import { SaleItem } from '../models/SaleItem.js';
import { Payment } from '../models/Payment.js';
import { Customer } from '../models/Customer.js';
import { Product } from '../models/Product.js';

export async function getDashboardData() {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  // Last 6 months window for monthly chart
  const startOfChart = new Date(now.getFullYear(), now.getMonth() - 5, 1, 0, 0, 0, 0);

  const [
    todaySalesAgg,
    todayPaymentsAgg,
    customerCreditAgg,
    productCountsAgg,
    totalCustomers,
    recentSales,
    recentPayments,
    monthlySalesAgg,
    monthlyPaymentsAgg,
    paymentMethodAgg,
    topProductsAgg,
  ] = await Promise.all([
    Sale.aggregate([
      {
        $match: {
          status: { $ne: 'CANCELLED' },
          invoiceDate: { $gte: startOfToday, $lte: endOfToday },
        },
      },
      {
        $group: {
          _id: null,
          totalSalesPaise: { $sum: '$grandTotalPaise' },
          creditSalesPaise: { $sum: '$dueAmountPaise' },
          invoiceCount: { $sum: 1 },
        },
      },
    ]),
    Payment.aggregate([
      {
        $match: {
          paymentDate: { $gte: startOfToday, $lte: endOfToday },
        },
      },
      {
        $group: {
          _id: null,
          cashCollectionPaise: { $sum: '$cashAmountPaise' },
          upiCollectionPaise: { $sum: '$upiAmountPaise' },
          totalCollectionPaise: { $sum: '$amountPaise' },
        },
      },
    ]),
    Customer.aggregate([
      { $match: { isActive: true } },
      {
        $group: {
          _id: null,
          totalOutstandingPaise: { $sum: '$outstandingBalancePaise' },
          totalAdvancePaise: { $sum: '$advanceBalancePaise' },
        },
      },
    ]),
    Product.aggregate([
      { $match: { isArchived: false } },
      {
        $group: {
          _id: null,
          totalProducts: { $sum: 1 },
          lowStockProducts: {
            $sum: {
              $cond: [
                { $and: [{ $gt: ['$stockQty', 0] }, { $lte: ['$stockQty', '$minStockLevel'] }] },
                1,
                0,
              ],
            },
          },
          outOfStockProducts: {
            $sum: { $cond: [{ $lte: ['$stockQty', 0] }, 1, 0] },
          },
        },
      },
    ]),
    Customer.countDocuments({ isActive: true }),
    Sale.find({ status: { $ne: 'CANCELLED' } })
      .sort({ invoiceDate: -1, createdAt: -1 })
      .limit(6)
      .lean(),
    Payment.find()
      .populate('customer', 'name mobile')
      .sort({ paymentDate: -1, createdAt: -1 })
      .limit(6)
      .lean(),
    Sale.aggregate([
      {
        $match: {
          status: { $ne: 'CANCELLED' },
          invoiceDate: { $gte: startOfChart },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: '$invoiceDate' },
            month: { $month: '$invoiceDate' },
          },
          salesPaise: { $sum: '$grandTotalPaise' },
          creditPaise: { $sum: '$dueAmountPaise' },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]),
    Payment.aggregate([
      { $match: { paymentDate: { $gte: startOfChart } } },
      {
        $group: {
          _id: {
            year: { $year: '$paymentDate' },
            month: { $month: '$paymentDate' },
          },
          collectedPaise: { $sum: '$amountPaise' },
        },
      },
    ]),
    Sale.aggregate([
      {
        $match: {
          status: { $ne: 'CANCELLED' },
          invoiceDate: { $gte: startOfChart },
        },
      },
      {
        $group: {
          _id: null,
          cashPaise: { $sum: '$cashPaidPaise' },
          upiPaise: { $sum: '$upiPaidPaise' },
          advancePaise: { $sum: '$advanceAdjustedPaise' },
          creditPaise: { $sum: '$dueAmountPaise' },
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
      { $match: { 'saleDoc.status': { $ne: 'CANCELLED' } } },
      {
        $group: {
          _id: '$product',
          name: { $first: '$productSnapshot.name' },
          sku: { $first: '$productSnapshot.sku' },
          unit: { $first: '$productSnapshot.unit' },
          totalQty: { $sum: '$quantity' },
          totalRevenuePaise: { $sum: '$totalPaise' },
        },
      },
      { $sort: { totalRevenuePaise: -1 } },
      { $limit: 5 },
    ]),
  ]);

  // Build continuous 6-month series
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const salesMap = new Map(
    monthlySalesAgg.map((m) => [`${m._id.year}-${m._id.month}`, m])
  );
  const payMap = new Map(
    monthlyPaymentsAgg.map((m) => [`${m._id.year}-${m._id.month}`, m])
  );

  const monthlySalesChart = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${d.getMonth() + 1}`;
    const s = salesMap.get(key);
    const p = payMap.get(key);
    monthlySalesChart.push({
      label: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(-2)}`,
      sales: Math.round((s?.salesPaise || 0) / 100),
      collections: Math.round((p?.collectedPaise || 0) / 100),
      credit: Math.round((s?.creditPaise || 0) / 100),
    });
  }

  const pm = paymentMethodAgg[0] || {
    cashPaise: 0,
    upiPaise: 0,
    advancePaise: 0,
    creditPaise: 0,
  };
  const paymentMethodChart = [
    { name: 'Cash', value: Math.round(pm.cashPaise / 100) },
    { name: 'UPI', value: Math.round(pm.upiPaise / 100) },
    { name: 'Credit (Udhaar)', value: Math.round(pm.creditPaise / 100) },
    { name: 'Advance Adj.', value: Math.round(pm.advancePaise / 100) },
  ].filter((item) => item.value > 0);

  const prodStats = productCountsAgg[0] || {
    totalProducts: 0,
    lowStockProducts: 0,
    outOfStockProducts: 0,
  };

  return {
    metrics: {
      todayTotalSalesPaise: todaySalesAgg[0]?.totalSalesPaise || 0,
      todayInvoiceCount: todaySalesAgg[0]?.invoiceCount || 0,
      todayCashCollectionPaise: todayPaymentsAgg[0]?.cashCollectionPaise || 0,
      todayUpiCollectionPaise: todayPaymentsAgg[0]?.upiCollectionPaise || 0,
      todayCreditSalesPaise: todaySalesAgg[0]?.creditSalesPaise || 0,
      totalOutstandingCreditPaise: customerCreditAgg[0]?.totalOutstandingPaise || 0,
      totalCustomerAdvancePaise: customerCreditAgg[0]?.totalAdvancePaise || 0,
      totalProducts: prodStats.totalProducts,
      lowStockProducts: prodStats.lowStockProducts + prodStats.outOfStockProducts,
      outOfStockProducts: prodStats.outOfStockProducts,
      totalCustomers,
    },
    recentSales,
    recentPayments,
    monthlySalesChart,
    paymentMethodChart,
    topSellingProducts: topProductsAgg,
  };
}
