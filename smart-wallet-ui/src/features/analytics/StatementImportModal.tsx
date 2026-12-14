import { useRef, useState, type ChangeEvent } from "react";
import { CheckSquare, FileSpreadsheet, FileUp, Sparkles, Square } from "lucide-react";
import { Badge, BottomSheet, Button } from "../../components/ui";
import { useTr } from "../../components/useTr";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { resolveCategoryLabel } from "../../core/categories";
import {
  useCategorizationRulesQuery,
  useCreateDepositMutation,
  useCreateExpenseMutation,
} from "../../core/query";
import { cn } from "../../lib/cn";
import { formatMoney } from "../../lib/format";
import { parseStatementFile, type ParsedStatementRow } from "../../lib/statementImport";

export interface StatementImportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

async function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === "function") {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read file"));
    reader.readAsText(file);
  });
}

function buildIsoTimestamp(dateStr: string): string {
  const candidate = new Date(`${dateStr}T12:00:00`);
  if (!Number.isNaN(candidate.getTime())) {
    return candidate.toISOString();
  }
  return new Date().toISOString();
}

export function StatementImportModal({ isOpen, onClose }: StatementImportModalProps) {
  const tr = useTr();

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={tr("import_modal_title", {
        fr: "Importer un relevé CSV / OFX",
        ar: "استيراد كشف حساب CSV / OFX",
        en: "Import CSV / OFX Statement",
      })}
      subtitle={tr("import_modal_subtitle", {
        fr: "Prévisualisez et catégorisez automatiquement vos opérations avant import",
        ar: "عاين العمليات وصنّفها تلقائياً قبل الاستيراد",
        en: "Preview and auto-categorize transactions before importing",
      })}
      headerIcon={<FileSpreadsheet className="h-5 w-5" aria-hidden />}
    >
      <StatementImportContent onClose={onClose} />
    </BottomSheet>
  );
}

function StatementImportContent({ onClose }: { onClose: () => void }) {
  const { refreshUserData } = useAuth();
  const { t, language } = useLanguage();
  const tr = useTr();
  const { currency, categories, discreetMode } = usePreferences();
  const { showToast } = useToast();

  const rulesQuery = useCategorizationRulesQuery();
  const createExpenseMutation = useCreateExpenseMutation();
  const createDepositMutation = useCreateDepositMutation();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("statement.csv");
  const [rawText, setRawText] = useState("");
  const [rows, setRows] = useState<ParsedStatementRow[]>([]);
  const [hasParsed, setHasParsed] = useState(false);
  const [importing, setImporting] = useState(false);

  const rules = rulesQuery.data ?? [];

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await readFileAsText(file);
      setFileName(file.name);
      setRawText(text);
      const parsed = parseStatementFile(file.name, text, rules);
      setRows(parsed);
      setHasParsed(true);
    } catch {
      showToast({
        type: "error",
        message: tr("import_read_error", {
          fr: "Impossible de lire ce fichier.",
          ar: "تعذر قراءة هذا الملف.",
          en: "Could not read this file.",
        }),
      });
    }
  };

  const handleParse = () => {
    const trimmed = rawText.trim();
    if (!trimmed) {
      setRows([]);
      setHasParsed(true);
      return;
    }
    const parsed = parseStatementFile(fileName || "statement.csv", trimmed, rules);
    setRows(parsed);
    setHasParsed(true);
  };

  const toggleRow = (id: string) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, selected: !r.selected } : r)));
  };

  const selectedCount = rows.filter((r) => r.selected).length;
  const allSelected = rows.length > 0 && selectedCount === rows.length;

  const toggleAll = () => {
    const next = !allSelected;
    setRows((prev) => prev.map((r) => ({ ...r, selected: next })));
  };

  const handleConfirmImport = async () => {
    const selectedRows = rows.filter((r) => r.selected);
    if (selectedRows.length === 0 || importing) return;

    setImporting(true);
    let imported = 0;
    let failed = 0;

    try {
      for (const row of selectedRows) {
        if (!Number.isFinite(row.amount) || row.amount <= 0) {
          failed += 1;
          continue;
        }
        const timestamp = buildIsoTimestamp(row.date);
        try {
          if (row.type === "CREDIT") {
            await createDepositMutation.mutateAsync({
              amount: row.amount,
              description:
                row.description ||
                tr("import_default_deposit", {
                  fr: "Dépôt importé",
                  ar: "إيداع مستورد",
                  en: "Imported deposit",
                }),
              timestamp,
            });
          } else {
            await createExpenseMutation.mutateAsync({
              amount: row.amount,
              category: row.category || "AUTRE",
              description:
                row.description ||
                tr("import_default_expense", {
                  fr: "Dépense importée",
                  ar: "مصروف مستورد",
                  en: "Imported expense",
                }),
              timestamp,
            });
          }
          imported += 1;
        } catch {
          failed += 1;
        }
      }

      await refreshUserData().catch(() => undefined);

      if (imported > 0 && failed === 0) {
        showToast({
          type: "success",
          message:
            language === "ar"
              ? `تم استيراد ${imported} عملية بنجاح.`
              : language === "en"
              ? `Imported ${imported} transaction(s) successfully.`
              : `${imported} opération(s) importée(s) avec succès.`,
        });
      } else if (imported > 0 && failed > 0) {
        showToast({
          type: "warning",
          message:
            language === "ar"
              ? `تم استيراد ${imported} عملية، وتم تخطي ${failed} (رصيد غير كافٍ أو خطأ).`
              : language === "en"
              ? `Imported ${imported} transaction(s); ${failed} skipped (insufficient balance or error).`
              : `${imported} importée(s), ${failed} ignorée(s) (solde insuffisant ou erreur).`,
        });
      } else {
        showToast({
          type: "error",
          message:
            language === "ar"
              ? `تعذر استيراد العمليات (${failed} فشل، تحقق من الرصيد).`
              : language === "en"
              ? `No transactions imported (${failed} failed; check available balance).`
              : `Aucune opération importée (${failed} échec(s), vérifiez votre solde).`,
        });
      }

      onClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* File Picker + Paste Area */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[var(--text)]">
              {tr("import_source_label", {
                fr: "Fichier ou texte du relevé",
                ar: "ملف أو نص كشف الحساب",
                en: "Statement file or pasted text",
              })}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--muted)]">
              {tr("import_formats_hint", {
                fr: "Formats supportés : .csv (; ou ,), .ofx, .qfx, .txt",
                ar: "الصيغ المدعومة: .csv و .ofx و .qfx و .txt",
                en: "Supported formats: .csv (, or ;), .ofx, .qfx, .txt",
              })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.ofx,.qfx,.txt"
              onChange={(e) => void handleFileChange(e)}
              aria-label={tr("import_choose_file", {
                fr: "Choisir un fichier CSV ou OFX",
                ar: "اختيار ملف CSV أو OFX",
                en: "Choose a CSV or OFX file",
              })}
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
            >
              <FileUp className="h-4 w-4" aria-hidden />
              {tr("import_upload_btn", {
                fr: "Charger un fichier",
                ar: "تحميل ملف",
                en: "Upload file",
              })}
            </Button>
          </div>
        </div>

        <label htmlFor="import-text-area" className="sr-only">
          {tr("import_textarea_label", {
            fr: "Contenu CSV ou OFX",
            ar: "محتوى CSV أو OFX",
            en: "CSV or OFX content",
          })}
        </label>
        <textarea
          id="import-text-area"
          data-testid="import-text-input"
          rows={5}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          disabled={importing}
          placeholder={`Date;Libellé;Débit;Crédit\n14/12/2026;STEG Facture;145,500;\n15/12/2026;Salaire Entreprise;;2500,000`}
          className="mt-3 w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3 font-mono text-xs text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="truncate text-[11px] text-[var(--muted)]">
            {fileName !== "statement.csv" ? fileName : ""}
          </span>
          <Button
            type="button"
            variant="subtle"
            size="sm"
            data-testid="import-parse-btn"
            onClick={handleParse}
            disabled={importing || rawText.trim().length === 0}
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden />
            {tr("import_parse_btn", {
              fr: "Analyser le relevé",
              ar: "تحليل الكشف",
              en: "Parse statement",
            })}
          </Button>
        </div>
      </div>

      {/* Preview List */}
      {hasParsed && rows.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[var(--line-strong)] px-4 py-6 text-center text-xs text-[var(--muted)]">
          {tr("import_no_rows", {
            fr: "Aucune opération valide détectée. Vérifiez les colonnes (Date, Description, Montant).",
            ar: "لم يتم العثور على عمليات صالحة. تحقق من الأعمدة.",
            en: "No valid transactions detected. Check columns (Date, Description, Amount).",
          })}
        </div>
      )}

      {rows.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={toggleAll}
              disabled={importing}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text)] hover:text-[var(--accent-text)] cursor-pointer"
            >
              {allSelected ? (
                <CheckSquare className="h-4 w-4 text-[var(--accent)]" aria-hidden />
              ) : (
                <Square className="h-4 w-4 text-[var(--muted)]" aria-hidden />
              )}
              <span>
                {selectedCount} / {rows.length}{" "}
                {tr("import_selected_count", {
                  fr: "sélectionnée(s)",
                  ar: "محددة",
                  en: "selected",
                })}
              </span>
            </button>
          </div>

          <ul className="max-h-64 divide-y divide-[var(--line)] overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)]">
            {rows.map((row) => {
              const catLabel = resolveCategoryLabel(row.category, categories, t, language);
              return (
                <li
                  key={row.id}
                  className={cn(
                    "flex items-center gap-3 px-3.5 py-2.5 transition",
                    !row.selected && "opacity-55"
                  )}
                >
                  <input
                    type="checkbox"
                    checked={row.selected}
                    onChange={() => toggleRow(row.id)}
                    disabled={importing}
                    aria-label={row.description || row.id}
                    className="h-4 w-4 shrink-0 cursor-pointer accent-[var(--accent)]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-[var(--text)]">
                        {row.description || "—"}
                      </span>
                      <Badge variant="accent">{catLabel}</Badge>
                      <Badge variant={row.type === "CREDIT" ? "positive" : "negative"}>
                        {row.type}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--muted)]">{row.date}</p>
                  </div>
                  <span
                    className={cn(
                      "tabular shrink-0 text-xs font-semibold",
                      row.type === "CREDIT" ? "text-[var(--positive)]" : "text-[var(--negative)]"
                    )}
                  >
                    {discreetMode
                      ? "••••"
                      : formatMoney(row.type === "CREDIT" ? row.amount : -row.amount, currency, undefined, {
                          signed: true,
                        })}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Footer Actions */}
      <div className="flex items-center justify-end gap-2.5 border-t border-[var(--line)] pt-3">
        <Button type="button" variant="subtle" size="md" onClick={onClose} disabled={importing}>
          {t("cancel")}
        </Button>
        <Button
          type="button"
          size="md"
          data-testid="import-confirm-btn"
          loading={importing}
          disabled={selectedCount === 0 || importing}
          onClick={() => void handleConfirmImport()}
        >
          {tr("import_confirm_btn", {
            fr: `Importer (${selectedCount})`,
            ar: `استيراد (${selectedCount})`,
            en: `Import (${selectedCount})`,
          })}
        </Button>
      </div>
    </div>
  );
}

export default StatementImportModal;
