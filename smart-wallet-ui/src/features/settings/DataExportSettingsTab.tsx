import { Database, Download, FileSpreadsheet, FileJson, FlaskConical, RotateCcw, ShieldAlert, Sliders, Trash2 } from "lucide-react";
import { Card, CardHeader } from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import { isDemoSession } from "../../components/appEvents";
import { useTr } from "../../components/useTr";
import { useLanguage } from "../../context/LanguageContext";
import { useAuth } from "../../context/AuthContext";
import { usePreferences } from "../../context/PreferencesContext";
import { useToast } from "../../context/ToastContext";
import { syncEngine } from "../../services/syncEngine";
import { getTransactionHistory } from "../../services/transaction.service";
import { db, getCurrentOwnerId } from "../../lib/db";
import { resetDemoData } from "../../lib/demoData";
import { getCurrencyDecimals } from "../../lib/money";
import { buildCsv } from "../../lib/csv";

function downloadFile(content: string, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const today = () => new Date().toISOString().slice(0, 10);

export default function DataExportSettingsTab() {
  const { t } = useLanguage();
  const tr = useTr();
  const { wallet, refreshUserData } = useAuth();
  const { currency, monthlyBudget, alertThreshold, discreetMode, categories, resetPreferences } = usePreferences();
  const { showToast, confirm } = useToast();
  const demo = isDemoSession();

  const notifyError = (message: string) => showToast({ type: "error", message });

  const noTransactions = () =>
    showToast({
      type: "info",
      message: tr("settings_export_empty", {
        fr: "Aucune transaction enregistrée à exporter.",
        ar: "لا توجد معاملات لتصديرها.",
        en: "There are no transactions to export.",
      }),
    });

  const exportFailed = (err: unknown) => {
    console.error("Export error:", err);
    notifyError(
      tr("settings_export_failed", { fr: "Erreur lors de l'exportation.", ar: "تعذر تصدير البيانات.", en: "The export failed." })
    );
  };

  const resetFailed = () =>
    notifyError(tr("settings_reset_failed", { fr: "Erreur lors de la réinitialisation.", ar: "تعذرت إعادة التعيين.", en: "The reset failed." }));

  const handleExportCSV = async () => {
    try {
      const txs = await getTransactionHistory();
      if (!txs.length) {
        noTransactions();
        return;
      }
      const decimals = getCurrencyDecimals(currency);
      const headers = ["ID", "Date", "Type", "Amount", "Currency", "Category", "Description", "Sender", "Recipient"];
      const rows = txs.map((tx) => [
        tx.id,
        tx.timestamp,
        tx.type,
        Number(tx.amount).toFixed(decimals),
        currency,
        tx.category,
        tx.description,
        tx.senderAccountNumber,
        tx.recipientAccountNumber,
      ]);
      const csv = "\uFEFF" + buildCsv(headers, rows, ";");
      downloadFile(csv, "text/csv;charset=utf-8;", `smartwallet-export-${today()}.csv`);
    } catch (err) {
      exportFailed(err);
    }
  };

  const handleExportJSON = async () => {
    try {
      const txs = await getTransactionHistory();
      const decimals = getCurrencyDecimals(currency);
      const backup = {
        app: "SmartWallet",
        version: "2.0",
        exportedAt: new Date().toISOString(),
        currency,
        wallet: wallet ? { ...wallet, balance: Number(wallet.balance).toFixed(decimals) } : null,
        transactions: txs.map((tx) => ({ ...tx, amount: Number(tx.amount).toFixed(decimals) })),
        categories,
        settings: { currency, monthlyBudget, alertThreshold, discreetMode },
      };
      downloadFile(JSON.stringify(backup, null, 2), "application/json", `smartwallet-backup-${today()}.json`);
    } catch (err) {
      exportFailed(err);
    }
  };

  const handleResetDemo = async () => {
    const accepted = await confirm({
      title: t("settings_reset_demo"),
      message: t("settings_reset_demo_confirm"),
      variant: "danger",
    });
    if (!accepted) return;
    try {
      await resetDemoData();
      await refreshUserData();
      showToast({
        type: "success",
        message: tr("settings_demo_restored", { fr: "Bac à sable Démo restauré.", ar: "تمت استعادة الوضع التجريبي.", en: "Demo sandbox restored." }),
      });
    } catch (err) {
      console.error("Demo reset error:", err);
      resetFailed();
    }
  };

  const handleResetPreferences = async () => {
    const accepted = await confirm({
      title: t("settings_reset_prefs"),
      message: t("settings_reset_prefs_confirm"),
    });
    if (!accepted) return;
    resetPreferences();
    showToast({ type: "success", message: t("settings_saved") });
  };

  const handleResetData = async () => {
    const accepted = await confirm({
      title: tr("settings_clear_title", { fr: "Réinitialiser les données", ar: "إعادة تعيين البيانات", en: "Reset data" }),
      message: tr("settings_clear_confirm", {
        fr: "Les transactions de cette session stockées dans ce navigateur, y compris celles non synchronisées, seront supprimées. Cette action est irréversible.",
        ar: "سيتم حذف معاملات هذه الجلسة المخزنة في المتصفح، بما فيها غير المتزامنة. لا يمكن التراجع عن هذا الإجراء.",
        en: "This session's transactions stored in this browser, including unsynced ones, will be deleted. This cannot be undone.",
      }),
      confirmLabel: t("delete"),
      variant: "danger",
    });
    if (!accepted) return;
    try {
      const ownerId = getCurrentOwnerId();
      await db.transactions.where("ownerId").equals(ownerId).delete();
      await db.sync_queue.where("ownerId").equals(ownerId).delete();
      await syncEngine.refreshPendingCount();
      await refreshUserData();
      showToast({
        type: "success",
        message: tr("settings_cleared", { fr: "Données locales réinitialisées.", ar: "تمت إعادة تعيين البيانات المحلية.", en: "Local data has been reset." }),
      });
    } catch (err) {
      console.error("Reset error:", err);
      resetFailed();
    }
  };

  return (
    <div className="space-y-6">
      {demo && (
        <Card>
          <CardHeader
            title={tr("settings_sandbox_title", { fr: "Bac à sable Démo & Simulateur hors-ligne", ar: "الوضع التجريبي ومحاكي عدم الاتصال", en: "Demo Sandbox & Offline Simulator" })}
            description={t("sync_demo_mode")}
            icon={FlaskConical}
          />
          <Button size="sm" variant="outline" className="mt-4" onClick={() => void handleResetDemo()}>
            <RotateCcw className="h-3.5 w-3.5" /> {t("settings_reset_demo")}
          </Button>
        </Card>
      )}

      <Card>
        <CardHeader
          title={tr("settings_data_title", { fr: "Données, export & statut cloud", ar: "البيانات والتصدير وحالة السحابة", en: "Data, Export & Cloud Status" })}
          description={t("settings_demo_section")}
          icon={Database}
        />

        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="min-w-0 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4 flex flex-col justify-between shadow-none">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <FileSpreadsheet className="h-4 w-4 text-[var(--accent-text)]" />
                <span className="text-xs font-bold text-[var(--text)]">CSV / Excel</span>
              </div>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                {tr("settings_csv_hint", {
                  fr: "Relevé de toutes vos transactions avec montants et catégories.",
                  ar: "كشف بجميع معاملاتك مع المبالغ والتصنيفات.",
                  en: "A statement of all your transactions with amounts and categories.",
                })}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--line)]">
              <Button size="sm" className="w-full text-xs" onClick={() => void handleExportCSV()}>
                <Download className="h-3.5 w-3.5 me-1.5" /> {t("export_csv")}
              </Button>
            </div>
          </div>

          <div className="min-w-0 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4 flex flex-col justify-between shadow-none">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <FileJson className="h-4 w-4 text-[var(--info)]" />
                <span className="text-xs font-bold text-[var(--text)]">JSON</span>
              </div>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                {tr("settings_json_hint", {
                  fr: "Solde, historique d'opérations, catégories et préférences.",
                  ar: "الرصيد وسجل العمليات والتصنيفات والتفضيلات.",
                  en: "Balance, transaction history, categories and preferences.",
                })}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--line)]">
              <Button size="sm" variant="outline" className="w-full text-xs" onClick={() => void handleExportJSON()}>
                <Download className="h-3.5 w-3.5 me-1.5" />
                {tr("settings_json_button", { fr: "Sauvegarde JSON", ar: "نسخة JSON", en: "JSON backup" })}
              </Button>
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <Button size="sm" variant="outline" onClick={() => void handleResetPreferences()}>
            <Sliders className="h-3.5 w-3.5" /> {t("settings_reset_prefs")}
          </Button>
        </div>

        {/* Danger Zone */}
        <div className="mt-6 rounded-2xl border border-[var(--negative-soft)] bg-[var(--negative-soft)]/40 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[var(--negative)] font-bold text-xs uppercase tracking-wider">
              <ShieldAlert className="h-4 w-4" />
              {tr("settings_danger_zone", { fr: "Zone Critique", ar: "منطقة حساسة", en: "Danger Zone" })}
            </div>
            <p className="text-xs text-[var(--muted)] mt-1">
              {tr("settings_clear_hint", {
                fr: "Vider les transactions de cette session stockées dans ce navigateur.",
                ar: "مسح معاملات هذه الجلسة المخزنة في المتصفح.",
                en: "Clear this session's transactions stored in this browser.",
              })}
            </p>
          </div>
          <Button size="sm" variant="danger" onClick={() => void handleResetData()} className="shrink-0 text-xs">
            <Trash2 className="h-3.5 w-3.5 me-1.5" />
            {tr("settings_clear_title", { fr: "Réinitialiser les données", ar: "إعادة تعيين البيانات", en: "Reset data" })}
          </Button>
        </div>
      </Card>
    </div>
  );
}
