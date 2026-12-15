/**
 * Integer paise helpers (1 INR = 100 paise) to prevent floating-point rounding bugs.
 */
export function rupeesToPaise(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) {
    throw new Error(`Invalid monetary amount: ${amount}`);
  }
  return Math.round(num * 100);
}

export function paiseToRupees(paise) {
  const num = Number(paise);
  if (!Number.isFinite(num)) {
    return 0;
  }
  return Math.round(num) / 100;
}

export function formatINR(paise) {
  const rupees = paiseToRupees(paise);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}
