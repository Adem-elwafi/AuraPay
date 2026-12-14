/**
 * Lightweight client telemetry: Web Vitals PerformanceObserver, global error listeners,
 * bounded ring buffer (50 events), and optional Sentry envelope dispatch when VITE_SENTRY_DSN is set.
 */

export type TelemetryEventKind = 'error' | 'vital' | 'message';

export interface TelemetryEvent {
  id: string;
  kind: TelemetryEventKind;
  name: string;
  timestamp: string;
  message?: string;
  stack?: string;
  value?: number;
  context?: Record<string, unknown>;
}

const MAX_TELEMETRY_EVENTS = 50;
const events: TelemetryEvent[] = [];

let initialized = false;
const activeObservers: PerformanceObserver[] = [];

const createEventId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 18)}`.padEnd(32, '0').slice(0, 32);
};

const pushEvent = (event: TelemetryEvent): void => {
  events.push(event);
  while (events.length > MAX_TELEMETRY_EVENTS) {
    events.shift();
  }
};

const safeStringify = (value: unknown): string => {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
};

interface ParsedDsn {
  envelopeUrl: string;
  publicKey: string;
  dsn: string;
}

const parseSentryDsn = (rawDsn: string | undefined): ParsedDsn | null => {
  if (!rawDsn) return null;
  const trimmed = rawDsn.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed);
    const publicKey = url.username;
    const pathParts = url.pathname.split('/').filter(Boolean);
    const projectId = pathParts[pathParts.length - 1];
    if (!publicKey || !projectId || !url.host) return null;

    const basePath = pathParts.slice(0, -1).join('/');
    const prefix = basePath ? `/${basePath}` : '';
    const envelopeUrl = `${url.protocol}//${url.host}${prefix}/api/${projectId}/envelope/?sentry_key=${encodeURIComponent(publicKey)}&sentry_version=7`;
    return { envelopeUrl, publicKey, dsn: trimmed };
  } catch {
    return null;
  }
};

const dispatchSentryEnvelope = (event: TelemetryEvent): void => {
  try {
    const dsn = parseSentryDsn(import.meta.env?.VITE_SENTRY_DSN as string | undefined);
    if (!dsn || typeof fetch !== 'function') return;

    const sentAt = new Date().toISOString();
    const header = JSON.stringify({
      event_id: event.id,
      sent_at: sentAt,
      dsn: dsn.dsn,
    });
    const itemHeader = JSON.stringify({
      type: 'event',
      content_type: 'application/json',
    });
    const payload = JSON.stringify({
      event_id: event.id,
      timestamp: event.timestamp,
      platform: 'javascript',
      level: event.kind === 'error' ? 'error' : 'info',
      message: event.message ?? event.name,
      exception:
        event.kind === 'error'
          ? {
              values: [
                {
                  type: event.name,
                  value: event.message ?? event.name,
                  stacktrace: event.stack ? { frames: [{ filename: 'app', function: event.stack.slice(0, 1024) }] } : undefined,
                },
              ],
            }
          : undefined,
      extra: {
        value: event.value,
        ...(event.context ?? {}),
      },
    });

    const body = `${header}\n${itemHeader}\n${payload}\n`;
    void fetch(dsn.envelopeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
      },
      body,
      keepalive: true,
    }).catch(() => {
      // Telemetry must never throw or trigger unhandled rejections
    });
  } catch {
    // Telemetry must never throw
  }
};

export const captureException = (
  error: unknown,
  context?: Record<string, unknown>
): TelemetryEvent => {
  let name = 'Error';
  let message = 'Unknown error';
  let stack: string | undefined;

  if (error instanceof Error) {
    name = error.name || 'Error';
    message = error.message || name;
    stack = error.stack;
  } else if (typeof error === 'string') {
    message = error;
  } else if (error !== undefined && error !== null) {
    name = 'UnknownError';
    message = safeStringify(error);
  }

  const event: TelemetryEvent = {
    id: createEventId(),
    kind: 'error',
    name,
    timestamp: new Date().toISOString(),
    message,
    stack,
    context,
  };

  pushEvent(event);
  dispatchSentryEnvelope(event);
  return event;
};

const observeWebVitals = (): void => {
  if (typeof PerformanceObserver === 'undefined') return;

  const supported = Array.isArray(PerformanceObserver.supportedEntryTypes)
    ? PerformanceObserver.supportedEntryTypes
    : [];

  const targetTypes = ['largest-contentful-paint', 'layout-shift', 'event'] as const;

  for (const entryType of targetTypes) {
    if (supported.length > 0 && !supported.includes(entryType)) continue;
    try {
      const observer = new PerformanceObserver((list) => {
        try {
          for (const entry of list.getEntries()) {
            const rawValue =
              'value' in entry && typeof (entry as { value?: unknown }).value === 'number'
                ? (entry as { value: number }).value
                : typeof entry.duration === 'number' && entry.duration > 0
                  ? entry.duration
                  : entry.startTime;

            pushEvent({
              id: createEventId(),
              kind: 'vital',
              name: entryType,
              timestamp: new Date().toISOString(),
              value: rawValue,
              context: {
                entryName: entry.name,
                startTime: entry.startTime,
              },
            });
          }
        } catch {
          // Ignore malformed performance entries
        }
      });

      observer.observe({ type: entryType, buffered: true } as PerformanceObserverInit);
      activeObservers.push(observer);
    } catch {
      // Entry type not supported in this runtime
    }
  }
};

export const initTelemetry = (): void => {
  if (initialized) return;
  initialized = true;

  if (typeof window === 'undefined') return;

  try {
    window.addEventListener('error', (event: ErrorEvent) => {
      captureException(event.error ?? event.message ?? 'Unhandled window error', {
        source: 'window.error',
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
      });
    });

    window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
      captureException(event.reason ?? 'Unhandled promise rejection', {
        source: 'window.unhandledrejection',
      });
    });

    observeWebVitals();
  } catch {
    // Telemetry initialization must never break app startup
  }
};

export const getTelemetryEvents = (): TelemetryEvent[] => [...events];

export const clearTelemetryEvents = (): void => {
  events.length = 0;
};
