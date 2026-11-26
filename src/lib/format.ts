/** Client-safe paise formatting (no server imports). */
export function formatPaiseClient(paise: number): string {
  const rupees = Math.floor(paise / 100);
  const rest = paise % 100;
  const base = `₹${rupees.toLocaleString("en-IN")}`;
  return rest === 0 ? base : `${base}.${String(rest).padStart(2, "0")}`;
}
