import { describe, expect, it } from 'vitest';
import { buildQrSvgMatrix, decodeQrPaymentUri, encodeQrPaymentUri } from '../qrPayload';

describe('qrPayload', () => {
  it('encodes and decodes vaultis://pay URIs round-trip', () => {
    const uri = encodeQrPaymentUri({
      accountNumber: 'SW-8821904412',
      name: 'Yasmine Ben Ali',
      amount: 45.5,
      currency: 'tnd',
      note: 'Déjeuner café',
    });

    expect(uri.startsWith('vaultis://pay?')).toBe(true);
    expect(decodeQrPaymentUri(uri)).toEqual({
      accountNumber: 'SW-8821904412',
      name: 'Yasmine Ben Ali',
      amount: 45.5,
      currency: 'TND',
      note: 'Déjeuner café',
    });
  });

  it('decodes JSON payloads with accountNumber or account', () => {
    expect(
      decodeQrPaymentUri('{"account":"sw-5519032210","name":"Karim","amount":120}')
    ).toEqual({
      accountNumber: 'SW-5519032210',
      name: 'Karim',
      amount: 120,
    });

    expect(
      decodeQrPaymentUri('{"accountNumber":"SW-3 6395 5398 7","currency":"EUR","note":"Loyer"}')
    ).toEqual({
      accountNumber: 'SW-3 6395 5398 7',
      currency: 'EUR',
      note: 'Loyer',
    });
  });

  it('normalizes plain SW-... account identifiers', () => {
    expect(decodeQrPaymentUri('  sw-3   6395 5398 7  ')).toEqual({
      accountNumber: 'SW-3 6395 5398 7',
    });
    expect(decodeQrPaymentUri('SW-7740119822')).toEqual({
      accountNumber: 'SW-7740119822',
    });
  });

  it('returns null on empty or invalid payloads', () => {
    expect(decodeQrPaymentUri('')).toBeNull();
    expect(decodeQrPaymentUri('   ')).toBeNull();
    expect(decodeQrPaymentUri('vaultis://pay?name=NoAccount')).toBeNull();
    expect(decodeQrPaymentUri('vaultis://other?account=SW-1234')).toBeNull();
    expect(decodeQrPaymentUri('{"name":"missing"}')).toBeNull();
    expect(decodeQrPaymentUri('not-a-valid-qr')).toBeNull();
  });

  it('builds a deterministic 25x25 QR matrix with finder patterns, separators, and timing lines', () => {
    const m1 = buildQrSvgMatrix('vaultis://pay?account=SW-8821904412');
    const m2 = buildQrSvgMatrix('vaultis://pay?account=SW-8821904412');
    const m3 = buildQrSvgMatrix('vaultis://pay?account=SW-5519032210');

    expect(m1).toHaveLength(25);
    expect(m1.every((row) => row.length === 25)).toBe(true);
    expect(m1).toEqual(m2);
    expect(m1).not.toEqual(m3);

    // Top-left 7x7 finder outer ring & center
    expect(m1[0][0]).toBe(true);
    expect(m1[1][1]).toBe(false);
    expect(m1[3][3]).toBe(true);
    // Separator around top-left finder
    for (let i = 0; i < 8; i += 1) {
      expect(m1[7][i]).toBe(false);
      expect(m1[i][7]).toBe(false);
    }

    // Top-right 7x7 finder & separator
    expect(m1[0][24]).toBe(true);
    expect(m1[3][21]).toBe(true);
    expect(m1[7][17]).toBe(false);

    // Bottom-left 7x7 finder & separator
    expect(m1[24][0]).toBe(true);
    expect(m1[21][3]).toBe(true);
    expect(m1[17][7]).toBe(false);

    // Timing lines (row 6 and col 6 alternating from index 8..16)
    for (let i = 8; i <= 16; i += 1) {
      expect(m1[6][i]).toBe(i % 2 === 0);
      expect(m1[i][6]).toBe(i % 2 === 0);
    }
  });
});
