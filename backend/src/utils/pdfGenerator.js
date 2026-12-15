import PDFDocument from 'pdfkit';
import { formatINR } from './money.js';

function formatPdfDate(dateInput) {
  const d = new Date(dateInput);
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

/**
 * Generates a GST Tax Invoice PDF buffer using PDFKit.
 */
export function generateInvoicePdfBuffer({ sale, items, settings }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 36 });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - 72;

    // Header banner
    doc.fontSize(18).font('Helvetica-Bold').fillColor('#0f172a').text(settings.shopName || 'ElectroManage');
    doc.fontSize(9).font('Helvetica').fillColor('#334155');
    if (settings.address) doc.text(settings.address);
    const contactLine = [
      settings.mobile ? `Ph: ${settings.mobile}` : '',
      settings.email ? `Email: ${settings.email}` : '',
    ]
      .filter(Boolean)
      .join(' | ');
    if (contactLine) doc.text(contactLine);
    if (settings.gstin) {
      doc.font('Helvetica-Bold').text(`GSTIN: ${settings.gstin}  |  State: ${settings.state || ''} (${settings.stateCode || ''})`);
    }

    // Invoice Title & Meta (Right side)
    doc
      .fontSize(15)
      .font('Helvetica-Bold')
      .fillColor('#1d4ed8')
      .text(sale.gstEnabled ? 'TAX INVOICE' : 'RETAIL INVOICE', 350, 36, { align: 'right', width: 205 });
    doc.fontSize(9).font('Helvetica').fillColor('#0f172a');
    doc.text(`Invoice No: ${sale.invoiceNumber}`, 350, 58, { align: 'right', width: 205 });
    doc.text(`Date: ${formatPdfDate(sale.invoiceDate)}`, 350, 72, { align: 'right', width: 205 });
    doc.text(`Payment: ${sale.paymentStatus} (${sale.paymentSummary})`, 350, 86, {
      align: 'right',
      width: 205,
    });
    if (sale.status === 'CANCELLED') {
      doc.fillColor('#dc2626').font('Helvetica-Bold').text('STATUS: CANCELLED', 350, 100, {
        align: 'right',
        width: 205,
      });
    }

    doc.moveDown(1.5);
    const topAfterHeader = Math.max(doc.y, 118);
    doc
      .moveTo(36, topAfterHeader)
      .lineTo(36 + pageWidth, topAfterHeader)
      .strokeColor('#cbd5e1')
      .stroke();

    // Bill To section
    const billToY = topAfterHeader + 10;
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#475569').text('BILL TO:', 36, billToY);
    doc.fontSize(10).font('Helvetica-Bold').fillColor('#0f172a').text(sale.customerSnapshot.name, 36, billToY + 13);
    doc.fontSize(9).font('Helvetica').fillColor('#334155');
    if (sale.customerSnapshot.mobile) doc.text(`Mobile: ${sale.customerSnapshot.mobile}`);
    if (sale.customerSnapshot.address) doc.text(sale.customerSnapshot.address, { width: 280 });
    if (sale.customerSnapshot.gstin) doc.text(`Customer GSTIN: ${sale.customerSnapshot.gstin}`);

    // Table Header
    let y = Math.max(doc.y + 14, billToY + 68);
    const cols = {
      idx: { x: 36, w: 20 },
      item: { x: 56, w: 155 },
      hsn: { x: 211, w: 46 },
      qty: { x: 257, w: 46 },
      rate: { x: 303, w: 56 },
      taxable: { x: 359, w: 62 },
      gst: { x: 421, w: 68 },
      total: { x: 489, w: 70 },
    };

    doc.rect(36, y, pageWidth, 20).fill('#0f172a');
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8);
    doc.text('#', cols.idx.x + 3, y + 6, { width: cols.idx.w });
    doc.text('Product / SKU', cols.item.x + 2, y + 6, { width: cols.item.w });
    doc.text('HSN', cols.hsn.x, y + 6, { width: cols.hsn.w });
    doc.text('Qty', cols.qty.x, y + 6, { width: cols.qty.w, align: 'right' });
    doc.text('Rate', cols.rate.x, y + 6, { width: cols.rate.w, align: 'right' });
    doc.text('Taxable', cols.taxable.x, y + 6, { width: cols.taxable.w, align: 'right' });
    doc.text(sale.taxType === 'INTER_STATE' ? 'IGST' : 'CGST+SGST', cols.gst.x, y + 6, {
      width: cols.gst.w,
      align: 'right',
    });
    doc.text('Amount', cols.total.x, y + 6, { width: cols.total.w - 3, align: 'right' });

    y += 22;
    doc.font('Helvetica').fontSize(8).fillColor('#0f172a');

    items.forEach((item, index) => {
      if (y > 700) {
        doc.addPage();
        y = 40;
      }

      const rowHeight = 24;
      if (index % 2 === 1) {
        doc.rect(36, y - 2, pageWidth, rowHeight).fill('#f8fafc');
        doc.fillColor('#0f172a');
      }

      const gstAmt = (item.cgstPaise || 0) + (item.sgstPaise || 0) + (item.igstPaise || 0);
      const itemLabel = `${item.productSnapshot.name}\n(${item.productSnapshot.sku})`;

      doc.text(String(index + 1), cols.idx.x + 3, y + 2, { width: cols.idx.w });
      doc.text(itemLabel, cols.item.x + 2, y + 1, { width: cols.item.w - 4, lineBreak: true });
      doc.text(item.productSnapshot.hsnCode || '-', cols.hsn.x, y + 4, { width: cols.hsn.w });
      doc.text(`${item.quantity} ${item.productSnapshot.unit}`, cols.qty.x, y + 4, {
        width: cols.qty.w,
        align: 'right',
      });
      doc.text(formatINR(item.unitPricePaise), cols.rate.x, y + 4, {
        width: cols.rate.w,
        align: 'right',
      });
      doc.text(formatINR(item.taxableAmountPaise), cols.taxable.x, y + 4, {
        width: cols.taxable.w,
        align: 'right',
      });
      doc.text(`${formatINR(gstAmt)} (${item.gstRate}%)`, cols.gst.x, y + 4, {
        width: cols.gst.w,
        align: 'right',
      });
      doc.font('Helvetica-Bold').text(formatINR(item.totalPaise), cols.total.x, y + 4, {
        width: cols.total.w - 3,
        align: 'right',
      });
      doc.font('Helvetica');

      y += rowHeight;
    });

    // Summary Box
    if (y > 630) {
      doc.addPage();
      y = 40;
    }
    y += 10;
    doc.moveTo(36, y).lineTo(36 + pageWidth, y).strokeColor('#cbd5e1').stroke();
    y += 10;

    const summaryX = 340;
    const labelW = 120;
    const valW = 95;
    const drawSummaryRow = (label, value, bold = false, color = '#0f172a') => {
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 10 : 9).fillColor(color);
      doc.text(label, summaryX, y, { width: labelW });
      doc.text(value, summaryX + labelW, y, { width: valW, align: 'right' });
      y += bold ? 16 : 14;
    };

    drawSummaryRow('Subtotal', formatINR(sale.subtotalPaise));
    if (sale.discountPaise > 0) {
      drawSummaryRow('Discount', `- ${formatINR(sale.discountPaise)}`);
    }
    drawSummaryRow('Taxable Amount', formatINR(sale.taxableAmountPaise));
    if (sale.taxType === 'INTER_STATE') {
      drawSummaryRow('IGST', formatINR(sale.igstPaise));
    } else {
      drawSummaryRow('CGST', formatINR(sale.cgstPaise));
      drawSummaryRow('SGST', formatINR(sale.sgstPaise));
    }
    if (sale.roundOffPaise !== 0) {
      drawSummaryRow('Round Off', formatINR(sale.roundOffPaise));
    }
    drawSummaryRow('Grand Total', formatINR(sale.grandTotalPaise), true, '#1d4ed8');
    drawSummaryRow('Paid Amount', formatINR(sale.paidAmountPaise));
    if (sale.advanceAdjustedPaise > 0) {
      drawSummaryRow('  (Advance Adjusted)', formatINR(sale.advanceAdjustedPaise), false, '#475569');
    }
    drawSummaryRow(
      'Balance Due',
      formatINR(sale.dueAmountPaise),
      true,
      sale.dueAmountPaise > 0 ? '#dc2626' : '#059669'
    );

    // Notes & Terms on left side
    const footerY = Math.max(y + 16, 680);
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#334155').text('Terms & Conditions:', 36, footerY - 70);
    doc.font('Helvetica').fillColor('#475569').text(settings.termsAndConditions || '', 36, footerY - 58, {
      width: 280,
    });
    if (sale.notes) {
      doc.moveDown(0.5);
      doc.font('Helvetica-Bold').text('Notes: ', { continued: true }).font('Helvetica').text(sale.notes);
    }

    doc
      .fontSize(8)
      .font('Helvetica-Bold')
      .fillColor('#0f172a')
      .text(`For ${settings.shopName || 'ElectroManage'}`, 390, footerY - 10, {
        align: 'right',
        width: 165,
      });
    doc
      .font('Helvetica')
      .fillColor('#64748b')
      .text('Authorized Signatory', 390, footerY + 18, { align: 'right', width: 165 });

    doc.end();
  });
}

/**
 * Generates a Payment Receipt PDF buffer using PDFKit.
 */
export function generatePaymentReceiptPdfBuffer({ payment, customer, settings }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A5', layout: 'landscape', margin: 32 });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(16).font('Helvetica-Bold').fillColor('#0f172a').text(settings.shopName || 'ElectroManage');
    doc.fontSize(9).font('Helvetica').fillColor('#475569').text(settings.address || '');
    if (settings.mobile) doc.text(`Ph: ${settings.mobile}`);

    doc
      .fontSize(14)
      .font('Helvetica-Bold')
      .fillColor('#059669')
      .text('PAYMENT RECEIPT', 360, 32, { align: 'right', width: 200 });
    doc.fontSize(9).font('Helvetica').fillColor('#0f172a');
    doc.text(`Receipt No: ${payment.receiptNumber}`, 360, 52, { align: 'right', width: 200 });
    doc.text(`Date: ${formatPdfDate(payment.paymentDate)}`, 360, 66, { align: 'right', width: 200 });

    doc.moveDown(1.5);
    doc.moveTo(32, 95).lineTo(563, 95).strokeColor('#cbd5e1').stroke();

    doc.fontSize(10).font('Helvetica-Bold').text('Received From:', 32, 110);
    doc.font('Helvetica').text(`${customer.name} (${customer.mobile})`, 130, 110);

    doc.font('Helvetica-Bold').text('Amount Received:', 32, 132);
    doc.font('Helvetica-Bold').fillColor('#059669').text(formatINR(payment.amountPaise), 130, 132);

    doc.fillColor('#0f172a').font('Helvetica-Bold').text('Payment Method:', 32, 154);
    doc.font('Helvetica').text(
      `${payment.paymentMethod}${payment.referenceNumber ? ` (Ref: ${payment.referenceNumber})` : ''}`,
      130,
      154
    );

    if (payment.allocations?.length > 0) {
      doc.font('Helvetica-Bold').text('Allocated Invoices:', 32, 180);
      let ay = 198;
      payment.allocations.forEach((a) => {
        doc.font('Helvetica').fontSize(9).text(`• ${a.invoiceNumber}: ${formatINR(a.allocatedPaise)}`, 44, ay);
        ay += 14;
      });
    }

    if (payment.advanceAddedPaise > 0) {
      doc
        .fontSize(9)
        .font('Helvetica-Bold')
        .fillColor('#1d4ed8')
        .text(`Advance Credit Added: ${formatINR(payment.advanceAddedPaise)}`, 32, doc.y + 8);
    }

    doc
      .fillColor('#0f172a')
      .fontSize(9)
      .font('Helvetica-Bold')
      .text(
        `Current Outstanding: ${formatINR(customer.outstandingBalancePaise)}   |   Available Advance: ${formatINR(
          customer.advanceBalancePaise
        )}`,
        32,
        320
      );

    doc
      .fontSize(8)
      .font('Helvetica')
      .fillColor('#64748b')
      .text(`For ${settings.shopName || 'ElectroManage'}`, 400, 355, { align: 'right', width: 163 });

    doc.end();
  });
}
