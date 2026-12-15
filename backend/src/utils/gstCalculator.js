/**
 * Pure integer-paise GST and line-item calculation engine.
 * Prevents floating-point arithmetic errors across invoices and purchases.
 */

export function determineTaxType(shopStateCode, partyStateCode, defaultTaxType = 'INTRA_STATE') {
  const shopCode = (shopStateCode || '').trim();
  const partyCode = (partyStateCode || '').trim();
  if (shopCode && partyCode) {
    return shopCode === partyCode ? 'INTRA_STATE' : 'INTER_STATE';
  }
  return defaultTaxType === 'INTER_STATE' ? 'INTER_STATE' : 'INTRA_STATE';
}

export function calculateLineTotals({
  quantity,
  unitPricePaise,
  discountPaise = 0,
  gstRate = 0,
  taxType = 'INTRA_STATE',
  gstEnabled = true,
  priceInclusiveOfGst = false,
}) {
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('Quantity must be greater than zero');
  }

  const rate = Math.round(Number(unitPricePaise));
  const grossPaise = Math.round(qty * rate);
  const lineDiscountPaise = Math.min(Math.max(0, Math.round(Number(discountPaise || 0))), grossPaise);
  const netLinePaise = grossPaise - lineDiscountPaise;

  const effectiveGstRate = gstEnabled ? Math.max(0, Number(gstRate || 0)) : 0;

  let taxableAmountPaise;
  let totalTaxPaise;
  let totalPaise;

  if (effectiveGstRate === 0) {
    taxableAmountPaise = netLinePaise;
    totalTaxPaise = 0;
    totalPaise = netLinePaise;
  } else if (priceInclusiveOfGst) {
    taxableAmountPaise = Math.round((netLinePaise * 100) / (100 + effectiveGstRate));
    totalTaxPaise = netLinePaise - taxableAmountPaise;
    totalPaise = netLinePaise;
  } else {
    taxableAmountPaise = netLinePaise;
    totalTaxPaise = Math.round((taxableAmountPaise * effectiveGstRate) / 100);
    totalPaise = taxableAmountPaise + totalTaxPaise;
  }

  let cgstRate = 0;
  let sgstRate = 0;
  let igstRate = 0;
  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  if (effectiveGstRate > 0) {
    if (taxType === 'INTER_STATE') {
      igstRate = effectiveGstRate;
      igstPaise = totalTaxPaise;
    } else {
      cgstRate = effectiveGstRate / 2;
      sgstRate = effectiveGstRate / 2;
      cgstPaise = Math.floor(totalTaxPaise / 2);
      sgstPaise = totalTaxPaise - cgstPaise;
    }
  }

  return {
    grossPaise,
    discountPaise: lineDiscountPaise,
    taxableAmountPaise,
    gstRate: effectiveGstRate,
    cgstRate,
    sgstRate,
    igstRate,
    cgstPaise,
    sgstPaise,
    igstPaise,
    totalTaxPaise,
    totalPaise,
  };
}

/**
 * Computes full invoice totals from line items, optional extra invoice-level discount,
 * and optional nearest-rupee round-off.
 */
export function calculateDocumentTotals({
  items,
  extraDiscountPaise = 0,
  taxType = 'INTRA_STATE',
  gstEnabled = true,
  priceInclusiveOfGst = false,
  applyRoundOff = false,
}) {
  const computedLines = items.map((item) => {
    const line = calculateLineTotals({
      quantity: item.quantity,
      unitPricePaise: item.unitPricePaise,
      discountPaise: item.discountPaise || 0,
      gstRate: item.gstRate,
      taxType,
      gstEnabled,
      priceInclusiveOfGst,
    });
    return { ...item, ...line };
  });

  const subtotalPaise = computedLines.reduce((sum, l) => sum + l.grossPaise, 0);
  const itemDiscountSum = computedLines.reduce((sum, l) => sum + l.discountPaise, 0);
  const preExtraTaxable = computedLines.reduce((sum, l) => sum + l.taxableAmountPaise, 0);

  const sanitizedExtraDiscount = Math.min(
    Math.max(0, Math.round(Number(extraDiscountPaise || 0))),
    preExtraTaxable
  );

  // If invoice-level discount is provided, scale taxable and tax amounts proportionally
  let finalLines = computedLines;
  if (sanitizedExtraDiscount > 0 && preExtraTaxable > 0) {
    const ratio = (preExtraTaxable - sanitizedExtraDiscount) / preExtraTaxable;
    finalLines = computedLines.map((line) => {
      const scaledTaxable = Math.round(line.taxableAmountPaise * ratio);
      const scaledTotalTax =
        line.gstRate > 0 ? Math.round((scaledTaxable * line.gstRate) / 100) : 0;
      const cgstPaise =
        line.gstRate > 0 && taxType === 'INTRA_STATE' ? Math.floor(scaledTotalTax / 2) : 0;
      const sgstPaise =
        line.gstRate > 0 && taxType === 'INTRA_STATE' ? scaledTotalTax - cgstPaise : 0;
      const igstPaise = line.gstRate > 0 && taxType === 'INTER_STATE' ? scaledTotalTax : 0;

      return {
        ...line,
        taxableAmountPaise: scaledTaxable,
        cgstPaise,
        sgstPaise,
        igstPaise,
        totalTaxPaise: scaledTotalTax,
        totalPaise: scaledTaxable + scaledTotalTax,
      };
    });
  }

  const discountPaise = itemDiscountSum + sanitizedExtraDiscount;
  const taxableAmountPaise = finalLines.reduce((sum, l) => sum + l.taxableAmountPaise, 0);
  const cgstPaise = finalLines.reduce((sum, l) => sum + l.cgstPaise, 0);
  const sgstPaise = finalLines.reduce((sum, l) => sum + l.sgstPaise, 0);
  const igstPaise = finalLines.reduce((sum, l) => sum + l.igstPaise, 0);
  const totalTaxPaise = cgstPaise + sgstPaise + igstPaise;
  const rawGrandTotal = taxableAmountPaise + totalTaxPaise;

  let roundOffPaise = 0;
  let grandTotalPaise = rawGrandTotal;
  if (applyRoundOff) {
    const roundedRupees = Math.round(rawGrandTotal / 100) * 100;
    roundOffPaise = roundedRupees - rawGrandTotal;
    grandTotalPaise = roundedRupees;
  }

  return {
    lines: finalLines,
    subtotalPaise,
    discountPaise,
    taxableAmountPaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    totalTaxPaise,
    roundOffPaise,
    grandTotalPaise,
  };
}
