import type { CategorizationRule } from '../api/types';
import { matchCategorizationRule } from './categorizationRules';
import { parseLocalizedAmount } from './money';

export interface ParsedStatementRow {
  id: string;
  date: string;
  description: string;
  amount: number;
  type: 'DEBIT' | 'CREDIT';
  category: string;
  selected: boolean;
}

/** Leading characters that make spreadsheet software evaluate a cell as a formula. */
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]+/;

export function sanitizeImportedText(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.replace(FORMULA_PREFIX_RE, '').trim();
}

function normalizeDate(raw: string | undefined): string {
  const today = new Date().toISOString().slice(0, 10);
  if (!raw) return today;
  const trimmed = raw.trim();
  if (!trimmed) return today;

  // ISO YYYY-MM-DD (or timestamp starting with it)
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(trimmed);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    return `${year}-${month}-${day}`;
  }

  // OFX YYYYMMDD...
  const ofxMatch = /^(\d{4})(\d{2})(\d{2})/.exec(trimmed);
  if (ofxMatch) {
    return `${ofxMatch[1]}-${ofxMatch[2]}-${ofxMatch[3]}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return today;
}

function detectCsvDelimiter(firstLine: string): ',' | ';' {
  let commas = 0;
  let semis = 0;
  let inQuotes = false;
  for (let i = 0; i < firstLine.length; i += 1) {
    const ch = firstLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ',') commas += 1;
      else if (ch === ';') semis += 1;
    }
  }
  return semis > commas ? ';' : ',';
}

function parseCsvRows(text: string, delimiter: ',' | ';'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

function normalizeHeader(header: string): string {
  return header
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function findHeaderIndex(headers: string[], candidates: string[]): number {
  return headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));
}

function parseTypeCell(raw: string | undefined): 'DEBIT' | 'CREDIT' | null {
  if (!raw) return null;
  const val = normalizeHeader(raw);
  if (!val) return null;
  if (['credit', 'cr', 'revenu', 'depot', 'deposit', 'in', '+'].some((k) => val === k || val.includes(k))) {
    return 'CREDIT';
  }
  if (['debit', 'dr', 'depense', 'expense', 'out', '-'].some((k) => val === k || val.includes(k))) {
    return 'DEBIT';
  }
  return null;
}

/**
 * Parses CSV bank statements with `,` or `;` delimiters, quoted fields,
 * localized decimals, formula-prefix neutralization, and rule-based auto-categorization.
 */
export function parseCsvStatement(text: string, rules: CategorizationRule[]): ParsedStatementRow[] {
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];

  const firstLine = cleaned.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = detectCsvDelimiter(firstLine);
  const rawRows = parseCsvRows(cleaned, delimiter);
  if (rawRows.length === 0) return [];

  const headerNorms = rawRows[0].map(normalizeHeader);
  const dateIdxHeader = findHeaderIndex(headerNorms, ['date', 'timestamp', 'jour', 'dt']);
  const descIdxHeader = findHeaderIndex(headerNorms, ['description', 'libelle', 'label', 'memo', 'name', 'motif', 'details']);
  const amountIdxHeader = findHeaderIndex(headerNorms, ['amount', 'montant', 'valeur', 'value']);
  const creditIdxHeader = findHeaderIndex(headerNorms, ['credit', 'entree', 'inflow']);
  const debitIdxHeader = findHeaderIndex(headerNorms, ['debit', 'sortie', 'outflow']);
  const typeIdxHeader = findHeaderIndex(headerNorms, ['type', 'sens', 'direction']);

  const hasHeader =
    dateIdxHeader !== -1 ||
    descIdxHeader !== -1 ||
    amountIdxHeader !== -1 ||
    creditIdxHeader !== -1 ||
    debitIdxHeader !== -1;

  const dateIdx = hasHeader ? (dateIdxHeader !== -1 ? dateIdxHeader : 0) : 0;
  const descIdx = hasHeader ? (descIdxHeader !== -1 ? descIdxHeader : 1) : 1;
  const amountIdx = hasHeader ? amountIdxHeader : 2;
  const creditIdx = hasHeader ? creditIdxHeader : -1;
  const debitIdx = hasHeader ? debitIdxHeader : -1;
  const typeIdx = hasHeader ? typeIdxHeader : 3;

  const dataRows = hasHeader ? rawRows.slice(1) : rawRows;
  const results: ParsedStatementRow[] = [];

  dataRows.forEach((cols, idx) => {
    const rawDesc = cols[descIdx] ?? '';
    const description = sanitizeImportedText(rawDesc);
    const date = normalizeDate(cols[dateIdx]);

    let amount = 0;
    let type: 'DEBIT' | 'CREDIT' = 'DEBIT';

    if (creditIdx !== -1 || debitIdx !== -1) {
      const creditVal = creditIdx !== -1 ? Math.abs(parseLocalizedAmount(cols[creditIdx] ?? '')) : 0;
      const debitVal = debitIdx !== -1 ? Math.abs(parseLocalizedAmount(cols[debitIdx] ?? '')) : 0;
      if (creditVal > 0) {
        amount = creditVal;
        type = 'CREDIT';
      } else if (debitVal > 0) {
        amount = debitVal;
        type = 'DEBIT';
      }
    } else {
      const targetAmountIdx = amountIdx !== -1 ? amountIdx : 2;
      const rawAmount = parseLocalizedAmount(cols[targetAmountIdx] ?? '');
      amount = Math.abs(rawAmount);
      const explicitType = typeIdx !== -1 ? parseTypeCell(cols[typeIdx]) : null;
      if (explicitType) {
        type = explicitType;
      } else {
        type = rawAmount < 0 ? 'DEBIT' : 'CREDIT';
      }
    }

    if (!Number.isFinite(amount) || amount <= 0) return;

    const category =
      matchCategorizationRule(description, rules) ?? (type === 'CREDIT' ? 'REVENUS' : 'AUTRE');

    results.push({
      id: `csv_${idx + 1}`,
      date,
      description,
      amount,
      type,
      category,
      selected: true,
    });
  });

  return results;
}

function extractOfxTag(block: string, tag: string): string {
  const xmlRe = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i');
  const xmlMatch = xmlRe.exec(block);
  if (xmlMatch) return xmlMatch[1].trim();

  const sgmlRe = new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i');
  const sgmlMatch = sgmlRe.exec(block);
  return sgmlMatch ? sgmlMatch[1].trim() : '';
}

/**
 * Parses OFX/QFX `<STMTTRN>` transaction blocks, sanitizing formula prefixes
 * and applying categorization rules.
 */
export function parseOfxStatement(text: string, rules: CategorizationRule[]): ParsedStatementRow[] {
  if (!text || !text.trim()) return [];
  const blockRe = /<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi;
  const results: ParsedStatementRow[] = [];

  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = blockRe.exec(text)) !== null) {
    index += 1;
    const block = match[1];
    const trnType = extractOfxTag(block, 'TRNTYPE').toUpperCase();
    const dtPosted = extractOfxTag(block, 'DTPOSTED');
    const trnAmt = extractOfxTag(block, 'TRNAMT');
    const name = sanitizeImportedText(extractOfxTag(block, 'NAME'));
    const memo = sanitizeImportedText(extractOfxTag(block, 'MEMO'));

    const description =
      name && memo && name.toLowerCase() !== memo.toLowerCase()
        ? `${name} — ${memo}`
        : name || memo || 'Opération OFX';

    const rawAmount = parseLocalizedAmount(trnAmt);
    const amount = Math.abs(rawAmount);
    if (!Number.isFinite(amount) || amount <= 0) continue;

    let type: 'DEBIT' | 'CREDIT';
    if (rawAmount < 0) {
      type = 'DEBIT';
    } else if (trnType === 'DEBIT' || trnType === 'POS' || trnType === 'ATM' || trnType === 'FEE') {
      type = 'DEBIT';
    } else {
      type = 'CREDIT';
    }

    const category =
      matchCategorizationRule(description, rules) ?? (type === 'CREDIT' ? 'REVENUS' : 'AUTRE');

    results.push({
      id: `ofx_${index}`,
      date: normalizeDate(dtPosted),
      description,
      amount,
      type,
      category,
      selected: true,
    });
  }

  return results;
}

/**
 * Dispatches statement parsing to OFX or CSV based on filename extension or content markers.
 */
export function parseStatementFile(
  fileName: string,
  content: string,
  rules: CategorizationRule[]
): ParsedStatementRow[] {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.ofx') || lower.endsWith('.qfx') || /<STMTTRN>/i.test(content)) {
    return parseOfxStatement(content, rules);
  }
  return parseCsvStatement(content, rules);
}
