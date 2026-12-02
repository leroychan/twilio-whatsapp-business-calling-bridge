// Phone-number masking for anything shown on the dashboard or written to logs.
// "+6591110001" -> "+65****0001" (also inside "whatsapp:+65..." and free text).
// Numbers in `keep` (the public WhatsApp sender) are left as-is.
// Also matches the URL-encoded form (%2B6591110001) found in raw webhook bodies.
const PHONE = /(\+|%2B)(\d{2})(\d{3,11})(\d{4})(?!\d)/gi;

export function maskText(text: string, keep: readonly string[] = []): string {
  return text.replace(PHONE, (match, plus: string, cc: string, mid: string, last: string) =>
    keep.includes(`+${cc}${mid}${last}`) ? match : `${plus}${cc}${"*".repeat(mid.length)}${last}`,
  );
}

export function maskDeep<T>(value: T, keep: readonly string[] = []): T {
  if (typeof value === "string") return maskText(value, keep) as T;
  if (Array.isArray(value)) return value.map((v) => maskDeep(v, keep)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, maskDeep(v, keep)])) as T;
  }
  return value;
}
