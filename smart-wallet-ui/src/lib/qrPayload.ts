export interface QrPaymentPayload {
  accountNumber: string;
  name?: string;
  amount?: number;
  note?: string;
  currency?: string;
}

const PLAIN_SW_ACCOUNT_RE = /^SW-[A-Z0-9][A-Z0-9\s-]{2,}$/i;

function normalizeAccount(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ').toUpperCase();
}

function parsePositiveAmount(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  const num = typeof raw === 'number' ? raw : Number(String(raw).trim().replace(',', '.'));
  return Number.isFinite(num) && num > 0 ? num : undefined;
}

function cleanOptionalText(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Encodes a Vaultis P2P payment payload into a `vaultis://pay?...` deep link URI.
 */
export function encodeQrPaymentUri(payload: QrPaymentPayload): string {
  const accountNumber = normalizeAccount(payload.accountNumber);
  if (!accountNumber) {
    throw new Error('Account number is required to encode QR payment URI.');
  }

  const params = new URLSearchParams();
  params.set('account', accountNumber);

  const name = cleanOptionalText(payload.name);
  if (name) params.set('name', name);

  const amount = parsePositiveAmount(payload.amount);
  if (amount !== undefined) params.set('amount', String(amount));

  const currency = cleanOptionalText(payload.currency)?.toUpperCase();
  if (currency) params.set('currency', currency);

  const note = cleanOptionalText(payload.note);
  if (note) params.set('note', note);

  return `vaultis://pay?${params.toString()}`;
}

/**
 * Decodes `vaultis://pay?...` URIs, JSON objects (`accountNumber`/`account`),
 * or plain `SW-...` account identifiers. Returns `null` if invalid or empty.
 */
export function decodeQrPaymentUri(raw: string): QrPaymentPayload | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1. vaultis://pay?... deep link
  if (/^vaultis:\/\//i.test(trimmed)) {
    const match = /^vaultis:\/\/pay(?:\?(.*))?$/i.exec(trimmed);
    if (!match) return null;
    const params = new URLSearchParams(match[1] ?? '');
    const accountNumber = normalizeAccount(params.get('account') ?? params.get('accountNumber'));
    if (!accountNumber) return null;

    const result: QrPaymentPayload = { accountNumber };
    const name = cleanOptionalText(params.get('name'));
    const amount = parsePositiveAmount(params.get('amount'));
    const note = cleanOptionalText(params.get('note'));
    const currency = cleanOptionalText(params.get('currency'))?.toUpperCase();

    if (name) result.name = name;
    if (amount !== undefined) result.amount = amount;
    if (note) result.note = note;
    if (currency) result.currency = currency;
    return result;
  }

  // 2. JSON object payload
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      const accountNumber = normalizeAccount(parsed.accountNumber ?? parsed.account);
      if (!accountNumber) return null;

      const result: QrPaymentPayload = { accountNumber };
      const name = cleanOptionalText(parsed.name);
      const amount = parsePositiveAmount(parsed.amount);
      const note = cleanOptionalText(parsed.note);
      const currency = cleanOptionalText(parsed.currency)?.toUpperCase();

      if (name) result.name = name;
      if (amount !== undefined) result.amount = amount;
      if (note) result.note = note;
      if (currency) result.currency = currency;
      return result;
    } catch {
      return null;
    }
  }

  // 3. Plain SW-... account identifier
  if (PLAIN_SW_ACCOUNT_RE.test(trimmed)) {
    return { accountNumber: normalizeAccount(trimmed) };
  }

  return null;
}

const QR_SIZE = 25;

function writeFinderPattern(matrix: boolean[][], startRow: number, startCol: number): void {
  for (let r = 0; r < 7; r += 1) {
    for (let c = 0; c < 7; c += 1) {
      const isOuter = r === 0 || r === 6 || c === 0 || c === 6;
      const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
      matrix[startRow + r][startCol + c] = isOuter || isCenter;
    }
  }
}

function isReservedModule(row: number, col: number): boolean {
  // Top-left finder (7x7) + 1px separator
  if (row <= 7 && col <= 7) return true;
  // Top-right finder (7x7) + 1px separator
  if (row <= 7 && col >= QR_SIZE - 8) return true;
  // Bottom-left finder (7x7) + 1px separator
  if (row >= QR_SIZE - 8 && col <= 7) return true;
  // Horizontal & vertical timing lines
  if (row === 6 || col === 6) return true;
  return false;
}

function fnv1a32(input: string, seed = 0x811c9dc5): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Generates a deterministic 25×25 QR-style matrix with standard 7×7 finder patterns,
 * 1-module white separator borders, alternating timing lines, and deterministic data modules.
 * Pure JS with zero external dependencies.
 */
export function buildQrSvgMatrix(data: string): boolean[][] {
  const matrix: boolean[][] = Array.from({ length: QR_SIZE }, () =>
    Array.from({ length: QR_SIZE }, () => false)
  );

  // Three 7x7 finder patterns (separator borders are already false)
  writeFinderPattern(matrix, 0, 0);
  writeFinderPattern(matrix, 0, QR_SIZE - 7);
  writeFinderPattern(matrix, QR_SIZE - 7, 0);

  // Timing patterns on row 6 and column 6
  for (let i = 8; i <= QR_SIZE - 9; i += 1) {
    const bit = i % 2 === 0;
    matrix[6][i] = bit;
    matrix[i][6] = bit;
  }

  // Deterministic data bit stream derived from input string
  const payload = String(data ?? '');
  let state = fnv1a32(payload, 0x811c9dc5) ^ (payload.length * 0x9e3779b9);
  if (state === 0) state = 0x6c078965;

  const bytes: number[] = [];
  for (let i = 0; i < payload.length; i += 1) {
    bytes.push(payload.charCodeAt(i) & 0xff);
  }

  let bitIndex = 0;
  for (let row = 0; row < QR_SIZE; row += 1) {
    for (let col = 0; col < QR_SIZE; col += 1) {
      if (isReservedModule(row, col)) continue;
      // Xorshift32 mixed with payload bytes for full-matrix sensitivity to any input change
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      const byteMix = bytes.length > 0 ? bytes[bitIndex % bytes.length] : 0xa5;
      const mixed = (state ^ Math.imul(byteMix + bitIndex + 1, 0x45d9f3b)) >>> 0;
      matrix[row][col] = (mixed & 1) === 1;
      bitIndex += 1;
    }
  }

  return matrix;
}
