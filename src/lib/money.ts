/** All money is handled as integer paise. No floating-point arithmetic on currency. */

export function inrToPaise(rupees: number): number {
  if (!Number.isSafeInteger(rupees) || rupees < 0) throw new RangeError("Rupees must be a non-negative integer");
  return rupees * 100;
}

/**
 * Parses a provider decimal ("499.00", 499, "499.1") into paise using string
 * arithmetic only. Returns null for anything that is not a plain non-negative
 * decimal with at most two fractional digits.
 */
export function decimalToPaise(value: unknown): number | null {
  let s: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    s = String(value);
  } else if (typeof value === "string") {
    s = value.trim();
  } else {
    return null;
  }
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const whole = Number(m[1]);
  const frac = Number((m[2] ?? "").padEnd(2, "0") || "0");
  return whole * 100 + frac;
}

export function formatPaise(paise: number): string {
  const rupees = Math.floor(paise / 100);
  const rest = paise % 100;
  const base = `₹${rupees.toLocaleString("en-IN")}`;
  return rest === 0 ? base : `${base}.${String(rest).padStart(2, "0")}`;
}

export function paiseToDecimalString(paise: number): string {
  return `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, "0")}`;
}
