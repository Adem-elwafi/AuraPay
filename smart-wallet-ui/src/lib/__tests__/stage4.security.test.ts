/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authenticateLocalAccount, registerLocalAccount } from '../localAuth';
import {
  MAX_AVATAR_BYTES,
  MAX_SOURCE_AVATAR_BYTES,
  compressAvatarImage,
  uploadAvatarMedia,
} from '../mediaStorage';
import {
  captureException,
  clearTelemetryEvents,
  getTelemetryEvents,
  initTelemetry,
} from '../telemetry';

interface VercelHeaderEntry {
  key: string;
  value: string;
}

interface VercelConfig {
  rewrites?: Array<{ source: string; destination: string }>;
  headers?: Array<{ source: string; headers: VercelHeaderEntry[] }>;
}

const originalCryptoDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto');

const restoreCrypto = () => {
  if (originalCryptoDescriptor) {
    Object.defineProperty(globalThis, 'crypto', originalCryptoDescriptor);
  }
};

describe('Stage 4 security — localAuth hardening', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    restoreCrypto();
  });

  it('refuses legacy plain: password hashes during authentication', async () => {
    localStorage.setItem(
      'vaultis_local_accounts',
      JSON.stringify([
        {
          id: 'legacy-1',
          username: 'plainuser',
          fullName: 'Plain User',
          email: 'plain@example.com',
          passwordHash: 'plain:supersecret',
          accountNumber: 'SW-1 2345 6789 0',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ])
    );

    await expect(authenticateLocalAccount('plainuser', 'supersecret')).resolves.toBeNull();
    await expect(authenticateLocalAccount('plain@example.com', 'supersecret')).resolves.toBeNull();
  });

  it('rejects registration when crypto.subtle is unavailable instead of storing plaintext', async () => {
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      value: {
        getRandomValues: (arr: Uint8Array) => arr,
      },
    });

    await expect(
      registerLocalAccount({
        username: 'insecure',
        email: 'insecure@example.com',
        password: 'Password123!',
      })
    ).rejects.toThrow('Secure context (HTTPS or localhost) with Web Crypto API is required for local credential storage.');

    expect(localStorage.getItem('vaultis_local_accounts')).toBeNull();
  });
});

describe('Stage 4 telemetry', () => {
  beforeEach(() => {
    clearTelemetryEvents();
  });

  it('captures exceptions with context and clears cleanly', () => {
    const evt = captureException(new Error('Network timeout'), { endpoint: '/api/v1/wallets' });

    expect(evt.kind).toBe('error');
    expect(evt.message).toBe('Network timeout');
    expect(evt.context).toEqual({ endpoint: '/api/v1/wallets' });
    expect(getTelemetryEvents()).toHaveLength(1);

    clearTelemetryEvents();
    expect(getTelemetryEvents()).toHaveLength(0);
  });

  it('enforces a bounded ring buffer of 50 events', () => {
    for (let i = 0; i < 65; i++) {
      captureException(new Error(`err-${i}`));
    }

    const recorded = getTelemetryEvents();
    expect(recorded).toHaveLength(50);
    expect(recorded[0]?.message).toBe('err-15');
    expect(recorded[49]?.message).toBe('err-64');
  });

  it('initializes safely and never throws even when PerformanceObserver is absent or DSN fetch fails', () => {
    vi.stubGlobal('PerformanceObserver', undefined);
    vi.stubEnv('VITE_SENTRY_DSN', 'https://publicKey123@o123.ingest.sentry.io/456');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));

    expect(() => initTelemetry()).not.toThrow();
    expect(() => initTelemetry()).not.toThrow();
    expect(() => captureException('non-fatal telemetry check')).not.toThrow();
    expect(getTelemetryEvents().length).toBeGreaterThanOrEqual(1);
  });
});

describe('Stage 4 mediaStorage', () => {
  it('exposes the 100 KB avatar limit constant', () => {
    expect(MAX_AVATAR_BYTES).toBe(100 * 1024);
  });

  it('rejects unsupported MIME types', async () => {
    const svgFile = new File(['<svg></svg>'], 'avatar.svg', { type: 'image/svg+xml' });
    const pdfFile = new File(['%PDF-1.4'], 'doc.pdf', { type: 'application/pdf' });

    await expect(compressAvatarImage(svgFile)).rejects.toThrow();
    await expect(uploadAvatarMedia(pdfFile, 'user-1')).rejects.toThrow();
  });

  it('rejects files larger than 8 MB', async () => {
    const oversized = new File(['x'], 'huge.png', { type: 'image/png' });
    Object.defineProperty(oversized, 'size', { value: MAX_SOURCE_AVATAR_BYTES + 1 });

    await expect(compressAvatarImage(oversized)).rejects.toThrow();
    await expect(uploadAvatarMedia(oversized, 'user-1')).rejects.toThrow();
  });

  it('compresses valid images via jsdom FileReader fallback and returns data URL', async () => {
    const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
    const validPng = new File([bytes], 'avatar.png', { type: 'image/png' });

    const compressed = await compressAvatarImage(validPng);
    expect(compressed.mimeType).toBe('image/png');
    expect(compressed.bytes).toBe(bytes.byteLength);
    expect(compressed.dataUrl).toMatch(/^data:image\/png;base64,/);

    const uploadedUrl = await uploadAvatarMedia(validPng, 'user-1');
    expect(uploadedUrl).toMatch(/^data:image\/png;base64,/);
  });
});

describe('Stage 4 vercel.json security headers', () => {
  it('configures SPA rewrite and strict security headers', () => {
    const vercelPath = path.resolve(process.cwd(), 'vercel.json');
    const raw = fs.readFileSync(vercelPath, 'utf8');
    const config = JSON.parse(raw) as VercelConfig;

    expect(config.rewrites).toContainEqual({
      source: '/(.*)',
      destination: '/index.html',
    });

    const catchAllRule = config.headers?.find((rule) => rule.source === '/(.*)');
    expect(catchAllRule).toBeDefined();

    const headerMap = new Map(catchAllRule!.headers.map((h) => [h.key, h.value]));

    const csp = headerMap.get('Content-Security-Policy');
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain('https://*.supabase.co');
    expect(csp).toContain('https://*.ingest.sentry.io');

    expect(headerMap.get('Strict-Transport-Security')).toBe(
      'max-age=63072000; includeSubDomains; preload'
    );
    expect(headerMap.get('X-Frame-Options')).toBe('DENY');
    expect(headerMap.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headerMap.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(headerMap.get('Permissions-Policy')).toBe(
      'camera=(self), microphone=(), geolocation=(), payment=()'
    );
  });
});
