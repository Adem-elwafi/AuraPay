import { describe, expect, it } from 'vitest';
import type { CategorizationRule } from '../../api/types';
import { DEFAULT_TUNISIAN_RULES, matchCategorizationRule } from '../categorizationRules';

const toRules = (items: typeof DEFAULT_TUNISIAN_RULES): CategorizationRule[] =>
  items.map((r, i) => ({
    id: `r_${i}`,
    pattern: r.pattern,
    category: r.category,
    priority: r.priority,
    enabled: true,
  }));

describe('categorizationRules', () => {
  it('matches default Tunisian merchants and utilities case-insensitively', () => {
    const rules = toRules(DEFAULT_TUNISIAN_RULES);

    expect(matchCategorizationRule('Paiement facture steg janvier', rules)).toBe('FACTURES');
    expect(matchCategorizationRule('SONEDE Eau Trimestre', rules)).toBe('FACTURES');
    expect(matchCategorizationRule('Topnet Fibre Optique', rules)).toBe('FACTURES');
    expect(matchCategorizationRule('Carrefour Market La Marsa', rules)).toBe('ALIMENTATION');
    expect(matchCategorizationRule('Course Bolt Lac 2', rules)).toBe('TRANSPORT');
    expect(matchCategorizationRule('Café des Délices', rules)).toBe('CAFE');
    expect(matchCategorizationRule('Pharmacie Centrale Tunis', rules)).toBe('SANTE');
    expect(matchCategorizationRule('Virement Salaire Décembre', rules)).toBe('REVENUS');
  });

  it('respects lowest priority first and ignores disabled rules', () => {
    const rules: CategorizationRule[] = [
      { id: '1', pattern: 'CARREFOUR', category: 'ALIMENTATION', priority: 20, enabled: true },
      { id: '2', pattern: 'CARREFOUR', category: 'SHOPPING', priority: 5, enabled: false },
      { id: '3', pattern: 'CARREFOUR VOYAGE', category: 'LOISIRS', priority: 10, enabled: true },
    ];

    expect(matchCategorizationRule('Carrefour Voyage Tunis', rules)).toBe('LOISIRS');
    expect(matchCategorizationRule('Carrefour Market', rules)).toBe('ALIMENTATION');
  });

  it('returns null for empty descriptions or unmatched patterns', () => {
    const rules = toRules(DEFAULT_TUNISIAN_RULES);
    expect(matchCategorizationRule(null, rules)).toBeNull();
    expect(matchCategorizationRule('   ', rules)).toBeNull();
    expect(matchCategorizationRule('Librairie Al Kitab', rules)).toBeNull();
  });
});
