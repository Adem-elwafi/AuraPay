/** Leading characters that make spreadsheet software evaluate a cell as a formula. */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

/**
 * Formats one CSV field: always quoted (RFC 4180), with formula-like text neutralized by a leading `'`.
 * Finite numbers are left as they are, so negative amounts stay numeric in spreadsheets.
 */
export function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  const isNumber = typeof value === "number" && Number.isFinite(value);
  const safe = !isNumber && FORMULA_PREFIX.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Builds a CSV document with CRLF line breaks. Every header and cell goes through `csvCell`.
 * `delimiter` can be set to `;` for spreadsheet locales that use a decimal comma.
 */
export function buildCsv(headers: string[], rows: unknown[][], delimiter = ","): string {
  return [headers, ...rows].map((row) => row.map(csvCell).join(delimiter)).join("\r\n");
}
