import type { CategorizationRule } from '../api/types';

export const DEFAULT_TUNISIAN_RULES: Array<{ pattern: string; category: string; priority: number }> = [
  { pattern: 'STEG', category: 'FACTURES', priority: 10 },
  { pattern: 'SONEDE', category: 'FACTURES', priority: 10 },
  { pattern: 'TOPNET', category: 'FACTURES', priority: 10 },
  { pattern: 'OOREDOO', category: 'FACTURES', priority: 10 },
  { pattern: 'ORANGE', category: 'FACTURES', priority: 10 },
  { pattern: 'TUNISIE TELECOM', category: 'FACTURES', priority: 10 },

  { pattern: 'CARREFOUR', category: 'ALIMENTATION', priority: 20 },
  { pattern: 'MONOPRIX', category: 'ALIMENTATION', priority: 20 },
  { pattern: 'AZIZA', category: 'ALIMENTATION', priority: 20 },
  { pattern: 'MG', category: 'ALIMENTATION', priority: 20 },

  { pattern: 'BOLT', category: 'TRANSPORT', priority: 30 },
  { pattern: 'SHELL', category: 'TRANSPORT', priority: 30 },
  { pattern: 'AGIL', category: 'TRANSPORT', priority: 30 },
  { pattern: 'TOTAL', category: 'TRANSPORT', priority: 30 },

  { pattern: 'CAFE', category: 'CAFE', priority: 40 },
  { pattern: 'COSTA', category: 'CAFE', priority: 40 },
  { pattern: 'STARBUCKS', category: 'CAFE', priority: 40 },

  { pattern: 'PHARMACIE', category: 'SANTE', priority: 50 },
  { pattern: 'CLINIQUE', category: 'SANTE', priority: 50 },

  { pattern: 'SALAIRE', category: 'REVENUS', priority: 60 },
  { pattern: 'PAYROLL', category: 'REVENUS', priority: 60 },
  { pattern: 'VIREMENT SALAIRE', category: 'REVENUS', priority: 55 },
];

function foldText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Matches a transaction description against enabled categorization rules
 * ordered by lowest `priority` first using case-insensitive substring matching.
 */
export function matchCategorizationRule(
  description: string | null | undefined,
  rules: CategorizationRule[]
): string | null {
  if (!description || !description.trim() || !Array.isArray(rules) || rules.length === 0) {
    return null;
  }

  const foldedDesc = foldText(description);
  const rawLowerDesc = description.toLowerCase();

  const sorted = rules
    .map((rule, index) => ({ rule, index }))
    .filter(({ rule }) => rule.enabled !== false && rule.pattern.trim().length > 0)
    .sort((a, b) => (a.rule.priority ?? 100) - (b.rule.priority ?? 100) || a.index - b.index);

  for (const { rule } of sorted) {
    const pattern = rule.pattern.trim();
    if (rawLowerDesc.includes(pattern.toLowerCase()) || foldedDesc.includes(foldText(pattern))) {
      return rule.category;
    }
  }

  return null;
}
