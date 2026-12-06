/** Pretty-prints a JS value as indented JSON text for display/editing in a textarea
 * or read-only block - always valid JSON (e.g. a plain string becomes `"text"`),
 * so it round-trips cleanly through JSON.parse. */
export function prettyJson(value: unknown): string {
  if (value === undefined) return "";
  return JSON.stringify(value, null, 2);
}
