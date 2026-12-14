import type { DisplayTransaction } from "../api/types";
import type { TunisianCategory } from "../context/PreferencesContext";
import { DEMO_CONTACTS } from "../lib/demoData";
import type { Language, Translations } from "../lib/i18n";
import { isTransactionInflow } from "../services/analytics.service";

/** The part of a preference category needed to resolve its display label. */
export type CategoryConfig = Pick<TunisianCategory, "id" | "nameFr" | "nameEn" | "nameAr">;

/** Translation keys for categories that are not (or no longer) in the user's preferences. */
export const CATEGORY_KEYS: Record<string, keyof Translations> = {
  ALIMENTATION: "cat_food",
  CAFE: "cat_cafe",
  LOGEMENT: "cat_housing",
  FACTURES: "cat_bills",
  TRANSPORT: "cat_transport",
  SANTE: "cat_health",
  LOISIRS: "cat_leisure",
  SHOPPING: "cat_shopping",
  REVENUS: "cat_revenues",
  AUTRE: "cat_other",
};

const NAME_FIELDS: Record<Language, "nameFr" | "nameEn" | "nameAr"> = {
  fr: "nameFr",
  en: "nameEn",
  ar: "nameAr",
};

/**
 * Display label of a category: the user's own name for it, else the built-in
 * translation, else "Other".
 */
export function resolveCategoryLabel(
  categoryId: string | null | undefined,
  categories: CategoryConfig[],
  t: (key: keyof Translations) => string,
  language: Language
): string {
  if (!categoryId) return t("cat_other");

  const custom = categories.find((c) => c.id === categoryId);
  if (custom) {
    // Stored preferences are only guaranteed to hold `nameFr`
    const name = custom[NAME_FIELDS[language]] || custom.nameFr || custom.nameEn || custom.nameAr;
    if (name) return name;
  }

  return t(Object.hasOwn(CATEGORY_KEYS, categoryId) ? CATEGORY_KEYS[categoryId] : "cat_other");
}

export interface QuickContact {
  id: string;
  name: string;
  walletId: string;
}

const normalizeAcc = (v?: string | null) => (v ?? "").replace(/\s+/g, "").toUpperCase();

/** Up to three distinct counterparties, in the order they appear in `transactions`. */
export function extractQuickContacts(
  transactions: DisplayTransaction[],
  accountNumber?: string
): QuickContact[] {
  const contactsMap = new Map<string, QuickContact>();
  const myAcc = normalizeAcc(accountNumber);

  transactions.forEach((tx) => {
    const isCredit = isTransactionInflow(tx, accountNumber);
    const targetId = isCredit ? tx.senderAccountNumber : tx.recipientAccountNumber;
    const normTarget = normalizeAcc(targetId);

    if (targetId && normTarget !== myAcc && !contactsMap.has(normTarget)) {
      const known = DEMO_CONTACTS.find((c) => normalizeAcc(c.accountNumber) === normTarget);
      let cleanName = known?.name ?? "";

      if (!cleanName && tx.description) {
        const stripped = tx.description
          .replace(/^(virement\s+(vers|reçu\s+de|de|à|pour)|transfer\s+(to|from)|remboursement)\s+/i, "")
          .split(/\s+[—–-]\s+/)[0]
          .trim();
        if (stripped && stripped.length >= 2) {
          cleanName = stripped;
        }
      }

      if (!cleanName) {
        cleanName = `SW-…${normTarget.slice(-4)}`;
      }

      contactsMap.set(normTarget, {
        id: `c-${tx.id}`,
        name: cleanName,
        walletId: targetId,
      });
    }
  });

  return Array.from(contactsMap.values()).slice(0, 3);
}
