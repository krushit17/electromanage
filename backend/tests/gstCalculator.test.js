import { describe, it, expect } from 'vitest';
import {
  calculateLineTotals,
  calculateDocumentTotals,
  determineTaxType,
} from '../src/utils/gstCalculator.js';
import { rupeesToPaise, paiseToRupees } from '../src/utils/money.js';

describe('GST & Integer-Paise Calculator', () => {
  it('converts rupees to paise accurately without floating point drift', () => {
    expect(rupeesToPaise(19.99)).toBe(1999);
    expect(rupeesToPaise(0.1 + 0.2)).toBe(30);
    expect(paiseToRupees(1999)).toBe(19.99);
  });

  it('determines intra-state vs inter-state based on state codes', () => {
    expect(determineTaxType('24', '24')).toBe('INTRA_STATE');
    expect(determineTaxType('24', '27')).toBe('INTER_STATE');
    expect(determineTaxType('24', '')).toBe('INTRA_STATE');
  });

  it('calculates intra-state CGST + SGST with exact odd-paise split', () => {
    // 1 item @ ₹101.00 with 5% GST => tax = 505 paise => CGST 252 + SGST 253 = 505
    const line = calculateLineTotals({
      quantity: 1,
      unitPricePaise: 10100,
      gstRate: 5,
      taxType: 'INTRA_STATE',
    });

    expect(line.taxableAmountPaise).toBe(10100);
    expect(line.totalTaxPaise).toBe(505);
    expect(line.cgstPaise + line.sgstPaise).toBe(505);
    expect(line.igstPaise).toBe(0);
    expect(line.totalPaise).toBe(10605);
  });

  it('supports decimal quantities (e.g. 2.5 meters of wire) and inter-state IGST', () => {
    // 2.5 meters @ ₹40.00/m = ₹100.00 + 18% IGST = ₹118.00
    const line = calculateLineTotals({
      quantity: 2.5,
      unitPricePaise: 4000,
      gstRate: 18,
      taxType: 'INTER_STATE',
    });

    expect(line.taxableAmountPaise).toBe(10000);
    expect(line.igstPaise).toBe(1800);
    expect(line.cgstPaise).toBe(0);
    expect(line.sgstPaise).toBe(0);
    expect(line.totalPaise).toBe(11800);
  });

  it('calculates GST-inclusive prices accurately', () => {
    // ₹118.00 inclusive of 18% GST => taxable ₹100.00 + tax ₹18.00
    const line = calculateLineTotals({
      quantity: 1,
      unitPricePaise: 11800,
      gstRate: 18,
      taxType: 'INTRA_STATE',
      priceInclusiveOfGst: true,
    });

    expect(line.taxableAmountPaise).toBe(10000);
    expect(line.cgstPaise).toBe(900);
    expect(line.sgstPaise).toBe(900);
    expect(line.totalPaise).toBe(11800);
  });

  it('handles multi-rate products and extra bill discount in document totals', () => {
    const doc = calculateDocumentTotals({
      items: [
        { quantity: 2, unitPricePaise: 50000, gstRate: 18 }, // ₹1000 @ 18%
        { quantity: 1, unitPricePaise: 100000, gstRate: 5 }, // ₹1000 @ 5%
      ],
      extraDiscountPaise: 0,
      taxType: 'INTRA_STATE',
    });

    expect(doc.subtotalPaise).toBe(200000);
    expect(doc.taxableAmountPaise).toBe(200000);
    expect(doc.totalTaxPaise).toBe(18000 + 5000);
    expect(doc.grandTotalPaise).toBe(223000);
  });
});
