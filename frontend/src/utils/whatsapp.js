export function normalizeIndianPhone(mobile) {
  const digits = String(mobile || '').replace(/\D/g, '');
  if (!digits || digits === '0000000000') return null;
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith('91') && digits.length === 12) return digits;
  return digits;
}

export function buildWhatsAppUrl(mobile, message) {
  const phone = normalizeIndianPhone(mobile);
  if (!phone) return null;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
