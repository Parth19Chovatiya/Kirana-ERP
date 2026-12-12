/**
 * Convert an INR decimal string or number into integer paise without JS floating-point drift.
 */
export function inrToPaise(value: string | number): number {
  const normalized = String(value).trim();
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    throw new Error(`Invalid INR amount: "${normalized}"`);
  }

  const isNegative = normalized.startsWith('-');
  const unsigned = isNegative ? normalized.slice(1) : normalized;
  const [wholePart, fracPartRaw = ''] = unsigned.split('.');
  const fracPadded = (fracPartRaw + '000').slice(0, 3);
  const paiseBase = Number(wholePart) * 100 + Number(fracPadded.slice(0, 2));
  const roundUp = Number(fracPadded[2]) >= 5 ? 1 : 0;
  const total = paiseBase + roundUp;

  return isNegative ? -total : total;
}

/**
 * Format integer paise as a canonical two-decimal INR string (e.g. 4375 -> "43.75").
 */
export function paiseToInrString(paise: number): string {
  const rounded = Math.round(paise);
  const isNegative = rounded < 0;
  const abs = Math.abs(rounded);
  const rupees = Math.floor(abs / 100);
  const remainder = String(abs % 100).padStart(2, '0');
  return `${isNegative ? '-' : ''}${rupees}.${remainder}`;
}

/**
 * Format integer paise for Indian UI display (e.g. 123450 -> "₹1,234.50").
 */
export function formatInr(paise: number): string {
  const rounded = Math.round(paise);
  const isNegative = rounded < 0;
  const abs = Math.abs(rounded);
  const rupees = Math.floor(abs / 100);
  const remainder = String(abs % 100).padStart(2, '0');
  const formattedRupees = new Intl.NumberFormat('en-IN').format(rupees);
  return `${isNegative ? '-' : ''}₹${formattedRupees}.${remainder}`;
}
