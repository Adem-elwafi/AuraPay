import { describe, expect, it } from 'vitest';
import type { CategorizationRule } from '../../api/types';
import { DEFAULT_TUNISIAN_RULES } from '../categorizationRules';
import { parseCsvStatement, parseOfxStatement, parseStatementFile } from '../statementImport';

const rules: CategorizationRule[] = DEFAULT_TUNISIAN_RULES.map((r, i) => ({
  id: `rule_${i}`,
  pattern: r.pattern,
  category: r.category,
  priority: r.priority,
  enabled: true,
}));

describe('statementImport', () => {
  it('parses semicolon CSV with localized decimals, quotes, Credit/Debit columns, and formula sanitization', () => {
    const csv = [
      'Date;Libellé;Débit;Crédit',
      '14/12/2026;"=CMD(\'calc\') STEG Facture";"145,500";""',
      '15/12/2026;"+Salaire Entreprise";"";"3 200,000"',
      '16/12/2026;"-Carrefour Market; La Marsa";"89,250";""',
    ].join('\n');

    const rows = parseCsvStatement(csv, rules);
    expect(rows).toHaveLength(3);

    expect(rows[0]).toMatchObject({
      date: '2026-12-14',
      description: "CMD('calc') STEG Facture",
      amount: 145.5,
      type: 'DEBIT',
      category: 'FACTURES',
      selected: true,
    });
    expect(rows[1]).toMatchObject({
      date: '2026-12-15',
      description: 'Salaire Entreprise',
      amount: 3200,
      type: 'CREDIT',
      category: 'REVENUS',
    });
    expect(rows[2]).toMatchObject({
      date: '2026-12-16',
      description: 'Carrefour Market; La Marsa',
      amount: 89.25,
      type: 'DEBIT',
      category: 'ALIMENTATION',
    });
  });

  it('falls back to positional columns when no header row is present and strips @/tab/cr prefixes', () => {
    const csv = [
      '2026-12-01,"@SUM(A1) Bolt Ride",-18.500',
      '2026-12-02,"\tCosta Coffee",-12.000',
    ].join('\r\n');

    const rows = parseCsvStatement(csv, rules);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      date: '2026-12-01',
      description: 'SUM(A1) Bolt Ride',
      amount: 18.5,
      type: 'DEBIT',
      category: 'TRANSPORT',
    });
    expect(rows[1]).toMatchObject({
      date: '2026-12-02',
      description: 'Costa Coffee',
      amount: 12,
      type: 'DEBIT',
      category: 'CAFE',
    });
  });

  it('parses OFX STMTTRN blocks (SGML and XML style) and sanitizes formula prefixes', () => {
    const ofx = `
      <OFX>
        <BANKMSGSRSV1>
          <STMTTRNRS>
            <STMTRS>
              <BANKTRANLIST>
                <STMTTRN>
                  <TRNTYPE>DEBIT
                  <DTPOSTED>20261210120000
                  <TRNAMT>-59.900
                  <NAME>=Topnet Fibre
                  <MEMO>Abonnement mensuel
                </STMTTRN>
                <STMTTRN>
                  <TRNTYPE>CREDIT</TRNTYPE>
                  <DTPOSTED>20261211</DTPOSTED>
                  <TRNAMT>950.000</TRNAMT>
                  <NAME>Virement Salaire</NAME>
                </STMTTRN>
              </BANKTRANLIST>
            </STMTRS>
          </STMTTRNRS>
        </BANKMSGSRSV1>
      </OFX>
    `;

    const rows = parseOfxStatement(ofx, rules);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      date: '2026-12-10',
      description: 'Topnet Fibre — Abonnement mensuel',
      amount: 59.9,
      type: 'DEBIT',
      category: 'FACTURES',
      selected: true,
    });
    expect(rows[1]).toMatchObject({
      date: '2026-12-11',
      description: 'Virement Salaire',
      amount: 950,
      type: 'CREDIT',
      category: 'REVENUS',
    });
  });

  it('dispatches CSV vs OFX via parseStatementFile', () => {
    const ofx = `<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20261214</DTPOSTED><TRNAMT>-25.000</TRNAMT><NAME>Shell</NAME></STMTTRN>`;
    expect(parseStatementFile('releve.ofx', ofx, rules)[0].category).toBe('TRANSPORT');
    expect(parseStatementFile('export.csv', 'Date,Description,Amount\n2026-12-14,Pharmacie,-40', rules)[0].category).toBe('SANTE');
  });
});
