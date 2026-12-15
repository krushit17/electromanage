import { Customer } from '../models/Customer.js';
import { Sale } from '../models/Sale.js';
import { Payment } from '../models/Payment.js';
import { Return } from '../models/Return.js';
import { ApiError } from '../utils/ApiError.js';
import { rupeesToPaise } from '../utils/money.js';
import { recordAuditLog } from '../utils/auditLogger.js';

export async function listCustomers({
  search = '',
  hasOutstanding = false,
  page = 1,
  limit = 25,
} = {}) {
  const filter = { isActive: true };
  if (hasOutstanding) {
    filter.outstandingBalancePaise = { $gt: 0 };
  }
  if (search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { mobile: regex }, { gstin: regex }];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 25));
  const skip = (pageNum - 1) * limitNum;

  const [items, total] = await Promise.all([
    Customer.find(filter).sort({ updatedAt: -1, name: 1 }).skip(skip).limit(limitNum).lean(),
    Customer.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      pages: Math.ceil(total / limitNum) || 1,
    },
  };
}

export async function createCustomer(data, userId, ipAddress) {
  const existing = await Customer.findOne({ mobile: data.mobile.trim() });
  if (existing) {
    throw new ApiError(409, `A customer with mobile "${data.mobile}" already exists`);
  }

  const openingPaise = rupeesToPaise(data.openingBalance || 0);
  const openingBalanceDuePaise = openingPaise > 0 ? openingPaise : 0;
  const outstandingBalancePaise = openingPaise > 0 ? openingPaise : 0;
  const advanceBalancePaise = openingPaise < 0 ? Math.abs(openingPaise) : 0;

  const customer = await Customer.create({
    name: data.name,
    mobile: data.mobile.trim(),
    address: data.address || '',
    email: data.email || '',
    gstin: (data.gstin || '').toUpperCase(),
    state: data.state || '',
    stateCode: data.stateCode || '',
    openingBalancePaise: openingPaise,
    openingBalanceDuePaise,
    outstandingBalancePaise,
    advanceBalancePaise,
    notes: data.notes || '',
  });

  await recordAuditLog({
    actor: userId,
    action: 'CUSTOMER_CREATED',
    entityType: 'Customer',
    entityId: customer._id,
    summary: `Created customer "${customer.name}" (${customer.mobile})`,
    metadata: { openingBalancePaise: openingPaise },
    ipAddress,
  });

  return customer.toObject();
}

export async function updateCustomer(id, data, userId, ipAddress) {
  const customer = await Customer.findById(id);
  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  if (data.mobile !== undefined) {
    const dup = await Customer.findOne({ mobile: data.mobile.trim(), _id: { $ne: id } });
    if (dup) {
      throw new ApiError(409, `Another customer already uses mobile "${data.mobile}"`);
    }
    customer.mobile = data.mobile.trim();
  }

  if (data.name !== undefined) customer.name = data.name;
  if (data.address !== undefined) customer.address = data.address;
  if (data.email !== undefined) customer.email = data.email;
  if (data.gstin !== undefined) customer.gstin = data.gstin.toUpperCase();
  if (data.state !== undefined) customer.state = data.state;
  if (data.stateCode !== undefined) customer.stateCode = data.stateCode;
  if (data.notes !== undefined) customer.notes = data.notes;
  if (data.isActive !== undefined) customer.isActive = data.isActive;

  await customer.save();

  await recordAuditLog({
    actor: userId,
    action: 'CUSTOMER_UPDATED',
    entityType: 'Customer',
    entityId: customer._id,
    summary: `Updated customer "${customer.name}"`,
    ipAddress,
  });

  return customer.toObject();
}

export async function getCustomerDetails(id) {
  const customer = await Customer.findById(id).lean();
  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  const [sales, payments, unpaidSales] = await Promise.all([
    Sale.find({ customer: id }).sort({ invoiceDate: -1 }).limit(50).lean(),
    Payment.find({ customer: id }).sort({ paymentDate: -1 }).limit(50).lean(),
    Sale.find({
      customer: id,
      status: { $ne: 'CANCELLED' },
      dueAmountPaise: { $gt: 0 },
    })
      .sort({ invoiceDate: 1 })
      .lean(),
  ]);

  const activeSales = sales.filter((s) => s.status !== 'CANCELLED');
  const totalPurchasedPaise = activeSales.reduce((sum, s) => sum + s.grandTotalPaise, 0);
  const totalPaidPaise = payments.reduce((sum, p) => sum + p.amountPaise, 0);

  return {
    customer,
    stats: {
      totalInvoices: activeSales.length,
      totalPurchasedPaise,
      totalPaidPaise,
      outstandingBalancePaise: customer.outstandingBalancePaise,
      advanceBalancePaise: customer.advanceBalancePaise,
    },
    sales,
    payments,
    unpaidSales,
  };
}

export async function getCustomerLedger(id, { startDate, endDate } = {}) {
  const customer = await Customer.findById(id).lean();
  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }

  const [sales, payments, returns] = await Promise.all([
    Sale.find({ customer: id }).sort({ invoiceDate: 1, createdAt: 1 }).lean(),
    Payment.find({ customer: id })
      .populate('linkedSale', 'invoiceNumber')
      .sort({ paymentDate: 1, createdAt: 1 })
      .lean(),
    Return.find({ customer: id })
      .populate('originalSale', 'invoiceNumber')
      .sort({ returnDate: 1, createdAt: 1 })
      .lean(),
  ]);

  const events = [];

  if (customer.openingBalancePaise !== 0) {
    events.push({
      id: `opening-${customer._id}`,
      date: customer.createdAt,
      sortOrder: 0,
      type: 'OPENING_BALANCE',
      description:
        customer.openingBalancePaise > 0
          ? 'Previous Outstanding (Opening Balance)'
          : 'Opening Advance Balance',
      invoiceNumber: '-',
      debitPaise: customer.openingBalancePaise > 0 ? customer.openingBalancePaise : 0,
      creditPaise:
        customer.openingBalancePaise < 0 ? Math.abs(customer.openingBalancePaise) : 0,
    });
  }

  for (const sale of sales) {
    events.push({
      id: `sale-${sale._id}`,
      date: sale.invoiceDate || sale.createdAt,
      sortOrder: 1,
      type: 'SALE',
      description:
        sale.dueAmountPaise > 0
          ? `Credit/Partial Sale (${sale.paymentSummary})`
          : `Sale Invoice (${sale.paymentSummary})`,
      invoiceNumber: sale.invoiceNumber,
      saleId: sale._id,
      debitPaise: sale.grandTotalPaise,
      creditPaise: 0,
    });

    if (sale.status === 'CANCELLED') {
      events.push({
        id: `cancel-${sale._id}`,
        date: sale.cancelledAt || sale.updatedAt,
        sortOrder: 3,
        type: 'SALE_CANCELLATION',
        description: `Invoice Cancelled (${sale.cancellationReason || 'Reversal'})`,
        invoiceNumber: sale.invoiceNumber,
        saleId: sale._id,
        debitPaise: 0,
        creditPaise: sale.grandTotalPaise,
      });
    }
  }

  for (const payment of payments) {
    const allocatedInvoices =
      payment.allocations?.map((a) => a.invoiceNumber).join(', ') ||
      payment.linkedSale?.invoiceNumber ||
      (payment.advanceAddedPaise > 0 ? 'Advance / Account' : '-');

    const methodText =
      payment.paymentMethod === 'MIXED'
        ? `Cash + UPI`
        : payment.paymentMethod;

    const descPrefix =
      payment.source === 'POS_SALE'
        ? `Payment at Billing (${methodText})`
        : payment.advanceAddedPaise > 0 && payment.advanceAddedPaise === payment.amountPaise
          ? `Advance Payment Received (${methodText})`
          : `Payment Received (${methodText})`;

    events.push({
      id: `payment-${payment._id}`,
      date: payment.paymentDate || payment.createdAt,
      sortOrder: 2,
      type: 'PAYMENT',
      description: `${descPrefix} • ${payment.receiptNumber}`,
      invoiceNumber: allocatedInvoices,
      receiptNumber: payment.receiptNumber,
      debitPaise: 0,
      creditPaise: payment.amountPaise,
    });
  }

  for (const ret of returns) {
    const origInv = ret.originalSale?.invoiceNumber || '-';
    events.push({
      id: `return-${ret._id}`,
      date: ret.returnDate || ret.createdAt,
      sortOrder: 2,
      type: 'RETURN',
      description: `Sales Return (${ret.returnNumber}) - ${ret.reason}`,
      invoiceNumber: origInv,
      debitPaise: 0,
      creditPaise: ret.totalReturnValuePaise,
    });

    if (ret.totalExchangeValuePaise > 0) {
      events.push({
        id: `exchange-${ret._id}`,
        date: ret.returnDate || ret.createdAt,
        sortOrder: 3,
        type: 'EXCHANGE',
        description: `Exchange Items Issued (${ret.returnNumber})`,
        invoiceNumber: origInv,
        debitPaise: ret.totalExchangeValuePaise,
        creditPaise: 0,
      });
    }

    const cashUpiRefund = (ret.cashRefundedPaise || 0) + (ret.upiRefundedPaise || 0);
    if (cashUpiRefund > 0) {
      events.push({
        id: `refund-${ret._id}`,
        date: ret.returnDate || ret.createdAt,
        sortOrder: 4,
        type: 'REFUND_PAID',
        description: `Refund Paid to Customer (${ret.settlementType.replace('_', ' ')})`,
        invoiceNumber: origInv,
        debitPaise: cashUpiRefund,
        creditPaise: 0,
      });
    }

    const extraPaid = (ret.additionalCashPaidPaise || 0) + (ret.additionalUpiPaidPaise || 0);
    if (extraPaid > 0) {
      events.push({
        id: `exchange-pay-${ret._id}`,
        date: ret.returnDate || ret.createdAt,
        sortOrder: 4,
        type: 'EXCHANGE_PAYMENT',
        description: `Additional Payment on Exchange (${ret.returnNumber})`,
        invoiceNumber: origInv,
        debitPaise: 0,
        creditPaise: extraPaid,
      });
    }
  }

  // Sort chronologically
  events.sort((a, b) => {
    const diff = new Date(a.date).getTime() - new Date(b.date).getTime();
    if (diff !== 0) return diff;
    return a.sortOrder - b.sortOrder;
  });

  // Compute running balance across full history first
  let runningBalancePaise = 0;
  const fullEntries = events.map((ev) => {
    runningBalancePaise += ev.debitPaise - ev.creditPaise;
    return {
      ...ev,
      runningBalancePaise,
    };
  });

  // Optional date filter while preserving accurate opening brought-forward balance
  const start = startDate ? new Date(startDate) : null;
  const end = endDate ? new Date(endDate) : null;
  if (end) end.setHours(23, 59, 59, 999);

  let broughtForwardBalancePaise = 0;
  const filteredEntries = fullEntries.filter((entry) => {
    const d = new Date(entry.date);
    if (start && d < start) {
      broughtForwardBalancePaise = entry.runningBalancePaise;
      return false;
    }
    if (end && d > end) {
      return false;
    }
    return true;
  });

  return {
    customer,
    broughtForwardBalancePaise,
    entries: filteredEntries,
    summary: {
      openingBalancePaise: customer.openingBalancePaise,
      totalDebitPaise: filteredEntries.reduce((s, e) => s + e.debitPaise, 0),
      totalCreditPaise: filteredEntries.reduce((s, e) => s + e.creditPaise, 0),
      currentOutstandingPaise: customer.outstandingBalancePaise,
      currentAdvancePaise: customer.advanceBalancePaise,
      netBalancePaise: customer.outstandingBalancePaise - customer.advanceBalancePaise,
    },
  };
}
