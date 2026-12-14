import type { TransactionResponse } from '../api/types';
import { formatMoney } from './format';

export interface StatementReportOptions {
  holderName: string;
  accountNumber: string;
  currency: string;
  periodLabel: string;
  openingBalance: number;
  closingBalance: number;
  totalInflow: number;
  totalOutflow: number;
  transactions: TransactionResponse[];
  locale: string;
}

const HTML_ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(raw: unknown): string {
  const text = raw === null || raw === undefined ? '' : String(raw);
  return text.replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

function formatStatementDate(timestamp: string, locale: string): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return escapeHtml(timestamp);
  try {
    return new Intl.DateTimeFormat(locale || 'fr-TN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(parsed);
  } catch {
    return parsed.toISOString().slice(0, 10);
  }
}

/**
 * Builds a self-contained, XSS-safe, print-ready HTML bank statement (Relevé bancaire)
 * with inline `@media print` styling and zero external links or CDNs.
 */
export function buildStatementHtml(options: StatementReportOptions): string {
  const {
    holderName,
    accountNumber,
    currency,
    periodLabel,
    openingBalance,
    closingBalance,
    totalInflow,
    totalOutflow,
    transactions,
    locale,
  } = options;

  const isRtl = locale.toLowerCase().startsWith('ar');
  const safeLocale = escapeHtml(locale || 'fr-TN');
  const rowsHtml =
    transactions.length === 0
      ? `<tr><td colspan="5" class="empty">Aucune opération sur la période sélectionnée.</td></tr>`
      : transactions
          .map((tx) => {
            const isCredit = tx.type === 'CREDIT';
            const signedAmount = formatMoney(
              isCredit ? tx.amount : -tx.amount,
              currency,
              locale,
              { signed: true }
            );
            const desc = escapeHtml(tx.description || tx.category || 'Opération');
            const category = escapeHtml(tx.category || 'AUTRE');
            const txType = escapeHtml(tx.type);
            const txDate = escapeHtml(formatStatementDate(tx.timestamp, locale));
            return `<tr>
              <td>${txDate}</td>
              <td>${desc}</td>
              <td><span class="badge">${category}</span></td>
              <td>${txType}</td>
              <td class="num ${isCredit ? 'credit' : 'debit'}">${escapeHtml(signedAmount)}</td>
            </tr>`;
          })
          .join('\n');

  return `<!DOCTYPE html>
<html lang="${safeLocale}" dir="${isRtl ? 'rtl' : 'ltr'}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Relevé Vaultis — ${escapeHtml(accountNumber)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 13px;
      line-height: 1.5;
    }
    .sheet { max-width: 860px; margin: 0 auto; }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #059669;
      padding-bottom: 16px;
      margin-bottom: 20px;
    }
    .brand { font-size: 20px; font-weight: 700; color: #059669; margin: 0 0 4px; }
    .subtitle { color: #475569; margin: 0; font-size: 12px; }
    .meta { text-align: ${isRtl ? 'left' : 'right'}; font-size: 12px; color: #334155; }
    .summary {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      margin-bottom: 24px;
    }
    .card {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px;
      background: #f8fafc;
    }
    .card-label { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; }
    .card-value { font-size: 16px; font-weight: 700; margin-top: 4px; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; }
    th, td {
      padding: 10px 8px;
      border-bottom: 1px solid #e2e8f0;
      text-align: ${isRtl ? 'right' : 'left'};
    }
    th {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #475569;
      background: #f1f5f9;
    }
    .num { text-align: ${isRtl ? 'left' : 'right'}; font-variant-numeric: tabular-nums; font-weight: 600; }
    .credit { color: #059669; }
    .debit { color: #dc2626; }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      background: #e2e8f0;
      color: #334155;
    }
    .empty { text-align: center; color: #64748b; padding: 24px; }
    .footer {
      margin-top: 24px;
      padding-top: 12px;
      border-top: 1px solid #e2e8f0;
      font-size: 11px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body { padding: 0; }
      .card { background: #ffffff; }
      @page { size: A4; margin: 14mm; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <header class="header">
      <div>
        <h1 class="brand">Vaultis — Relevé bancaire</h1>
        <p class="subtitle">Titulaire : ${escapeHtml(holderName)}</p>
        <p class="subtitle">Compte : ${escapeHtml(accountNumber)} (${escapeHtml(currency)})</p>
      </div>
      <div class="meta">
        <div><strong>Période :</strong> ${escapeHtml(periodLabel)}</div>
        <div><strong>Opérations :</strong> ${transactions.length}</div>
      </div>
    </header>

    <section class="summary">
      <div class="card">
        <div class="card-label">Solde initial</div>
        <div class="card-value">${escapeHtml(formatMoney(openingBalance, currency, locale))}</div>
      </div>
      <div class="card">
        <div class="card-label">Total entrées</div>
        <div class="card-value credit">${escapeHtml(formatMoney(totalInflow, currency, locale, { signed: true }))}</div>
      </div>
      <div class="card">
        <div class="card-label">Total sorties</div>
        <div class="card-value debit">${escapeHtml(formatMoney(-Math.abs(totalOutflow), currency, locale, { signed: true }))}</div>
      </div>
      <div class="card">
        <div class="card-label">Solde final</div>
        <div class="card-value">${escapeHtml(formatMoney(closingBalance, currency, locale))}</div>
      </div>
    </section>

    <table>
      <thead>
        <tr>
          <th>Date</th>
          <th>Description</th>
          <th>Catégorie</th>
          <th>Type</th>
          <th class="num">Montant</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <footer class="footer">
      <span>Document généré localement par Vaultis</span>
      <span>${escapeHtml(accountNumber)}</span>
    </footer>
  </div>
</body>
</html>`;
}

/**
 * Generates the statement HTML and opens a print preview tab or downloads an `.html` file,
 * failing safely without throwing in headless/jsdom test environments.
 */
export function downloadStatementReport(options: StatementReportOptions): void {
  const html = buildStatementHtml(options);
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return;

  let url: string | null = null;
  try {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    url = URL.createObjectURL(blob);

    const anchor = document.createElement('a');
    anchor.href = url;
    const safeAcc = options.accountNumber.replace(/[^a-zA-Z0-9_-]+/g, '_');
    anchor.download = `vaultis-releve-${safeAcc || 'compte'}.html`;
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } catch {
    // Graceful no-op in restricted/headless environments
  } finally {
    if (url && typeof URL.revokeObjectURL === 'function') {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
  }
}
