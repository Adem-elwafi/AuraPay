import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type KeyboardEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  CreditCard,
  Eye,
  EyeOff,
  History,
  Languages,
  LayoutDashboard,
  PiggyBank,
  RefreshCw,
  Search,
  Send,
  Settings,
  SunMoon,
  Target,
  User,
  Wifi,
  WifiOff,
} from "lucide-react";
import { Kbd } from "./ui/primitives";
import { useDialog } from "./useDialog";
import { useTr } from "./useTr";
import { useLanguage } from "../context/LanguageContext";
import { usePreferences } from "../context/PreferencesContext";
import { useTheme } from "../theme/ThemeProvider";
import { resolveCategoryLabel } from "../core/categories";
import { useTransactionHistoryQuery } from "../core/query";
import { useUiStore, type QuickActionMode } from "../core/store";
import { formatMoney, formatShortDate } from "../lib/format";
import type { Language } from "../lib/i18n";
import { cn } from "../lib/cn";

const LANGUAGE_NAMES: Record<Language, string> = { fr: "Français", en: "English", ar: "العربية" };

interface PaletteItem {
  id: string;
  group: "actions" | "navigation" | "transactions";
  label: string;
  keywords?: string;
  hint?: string;
  trailing?: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  run: () => void;
}

/** Lowercase without accents, so "depot" finds "Dépôt". */
const normalize = (value: string) =>
  value.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export default function CommandPalette() {
  const isOpen = useUiStore((s) => s.commandPaletteOpen);
  const closeCommandPalette = useUiStore((s) => s.closeCommandPalette);
  const toggleCommandPalette = useUiStore((s) => s.toggleCommandPalette);
  const openQuickAction = useUiStore((s) => s.openQuickAction);
  const openSyncDrawer = useUiStore((s) => s.openSyncDrawer);

  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [prevOpen, setPrevOpen] = useState(isOpen);
  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen);
    if (isOpen) {
      setQuery("");
      setActiveIndex(0);
    }
  }

  const navigate = useNavigate();
  const location = useLocation();
  const { t, language, setLanguage } = useLanguage();
  const tr = useTr();
  const { toggleTheme } = useTheme();
  const { currency, categories, discreetMode, toggleDiscreetMode, simulateOffline, setSimulateOffline } =
    usePreferences();

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    setQuery("");
    setActiveIndex(0);
    closeCommandPalette();
  }, [closeCommandPalette]);
  const { panelRef, onKeyDown: onDialogKeyDown } = useDialog(isOpen, close, inputRef);

  // ⌘K / Ctrl+K toggles the palette in the UI store
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggleCommandPalette();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleCommandPalette]);

  const { data: transactionsData, isLoading: isLoadingTransactions } = useTransactionHistoryQuery({
    enabled: isOpen,
  });
  const transactions = useMemo(
    () => (isLoadingTransactions ? null : (transactionsData ?? [])),
    [isLoadingTransactions, transactionsData]
  );

  const categoryLabel = useCallback(
    (category: string | null) =>
      resolveCategoryLabel(category, Array.isArray(categories) ? categories : [], t, language),
    [categories, language, t]
  );

  const commands = useMemo<PaletteItem[]>(() => {
    const quick = (mode: QuickActionMode) => () => {
      openQuickAction(mode);
      if (location.pathname !== "/dashboard") {
        navigate("/dashboard", { state: { quickAction: mode } });
      }
    };
    const command = (
      id: string,
      label: string,
      keywords: string,
      icon: PaletteItem["icon"],
      run: () => void,
      group: PaletteItem["group"] = "actions"
    ): PaletteItem => ({ id, group, label, keywords, icon, run });

    return [
      command(
        "expense",
        tr("cmd_new_expense", { fr: "Nouvelle dépense", en: "New expense", ar: "مصروف جديد" }),
        `${t("mode_expense")} expense depense`,
        ArrowUpRight,
        quick("expense")
      ),
      command(
        "deposit",
        tr("cmd_new_deposit", { fr: "Nouveau dépôt", en: "New deposit", ar: "إيداع جديد" }),
        `${t("mode_deposit")} deposit depot`,
        ArrowDownLeft,
        quick("deposit")
      ),
      command(
        "p2p",
        tr("cmd_new_transfer", { fr: "Nouveau virement P2P", en: "New P2P transfer", ar: "تحويل جديد" }),
        `${t("mode_p2p")} transfer virement send`,
        Send,
        quick("p2p")
      ),
      command(
        "sync",
        tr("cmd_open_sync", { fr: "Ouvrir le centre de synchronisation", en: "Open sync center", ar: "فتح مركز المزامنة" }),
        "sync synchronisation queue offline",
        RefreshCw,
        openSyncDrawer
      ),
      command(
        "theme",
        tr("cmd_toggle_theme", {
          fr: "Basculer le thème clair / sombre",
          en: "Toggle dark / light theme",
          ar: "تبديل المظهر الفاتح / الداكن",
        }),
        `${t("nav_theme_toggle")} theme dark light sombre clair`,
        SunMoon,
        toggleTheme
      ),
      command(
        "discreet",
        tr("cmd_toggle_discreet", { fr: "Basculer le mode discret", en: "Toggle discreet mode", ar: "تبديل الوضع الخفي" }),
        "discreet privacy hide discret masquer",
        discreetMode ? Eye : EyeOff,
        toggleDiscreetMode
      ),
      command(
        "offline",
        simulateOffline
          ? tr("cmd_stop_offline", {
              fr: "Désactiver le simulateur hors-ligne",
              en: "Turn off offline simulator",
              ar: "إيقاف محاكي عدم الاتصال",
            })
          : tr("cmd_start_offline", {
              fr: "Activer le simulateur hors-ligne",
              en: "Turn on offline simulator",
              ar: "تشغيل محاكي عدم الاتصال",
            }),
        "offline hors-ligne network simulator",
        simulateOffline ? Wifi : WifiOff,
        () => setSimulateOffline(!simulateOffline)
      ),
      ...(Object.keys(LANGUAGE_NAMES) as Language[])
        .filter((code) => code !== language)
        .map((code) =>
          command(
            `lang-${code}`,
            `${t("nav_language")} : ${LANGUAGE_NAMES[code]}`,
            `language langue ${code}`,
            Languages,
            () => setLanguage(code)
          )
        ),
      command("go-dashboard", t("nav_dashboard"), "dashboard home accueil", LayoutDashboard, () => navigate("/dashboard"), "navigation"),
      command("go-transactions", t("nav_transactions"), "transactions history historique", History, () => navigate("/transactions"), "navigation"),
      command("go-transfers", t("mode_p2p"), "transfers transfert virements p2p", ArrowLeftRight, () => navigate("/transfers"), "navigation"),
      command("go-cards", t("nav_cards"), "cards cartes", CreditCard, () => navigate("/cards"), "navigation"),
      command(
        "go-budgets",
        tr("nav_budgets", { fr: "Budgets", en: "Budgets", ar: "الميزانيات" }),
        "budgets limits plafonds",
        Target,
        () => navigate("/budgets"),
        "navigation"
      ),
      command(
        "go-goals",
        tr("nav_goals", { fr: "Objectifs & Factures", en: "Goals & Bills", ar: "الأهداف والفواتير" }),
        "goals bills objectifs factures savings epargne",
        PiggyBank,
        () => navigate("/goals"),
        "navigation"
      ),
      command("go-analytics", t("nav_analytics"), "analytics analyses statistics statistiques", BarChart3, () => navigate("/analytics"), "navigation"),
      command("go-settings", t("nav_settings"), "settings reglages parametres", Settings, () => navigate("/settings"), "navigation"),
      command("go-profile", t("nav_profile"), "profile profil account compte", User, () => navigate("/profile"), "navigation"),
    ];
  }, [
    t,
    tr,
    language,
    setLanguage,
    location.pathname,
    navigate,
    openQuickAction,
    openSyncDrawer,
    toggleTheme,
    discreetMode,
    toggleDiscreetMode,
    simulateOffline,
    setSimulateOffline,
  ]);

  const items = useMemo<PaletteItem[]>(() => {
    const needle = normalize(query.trim());
    const amountNeedle = needle.replace(/\s/g, "").replace(",", ".").replace(/^[+-]/, "");
    const isAmount = /^\d+(\.\d*)?$/.test(amountNeedle);

    const matchedCommands = needle
      ? commands.filter((c) => normalize(`${c.label} ${c.keywords}`).includes(needle))
      : commands;

    const matchedTransactions = (transactions ?? [])
      .filter((tx) => {
        if (!needle) return true;
        if (isAmount) {
          const amount = Math.abs(tx.amount);
          if ([String(amount), amount.toFixed(3)].some((value) => value.includes(amountNeedle))) return true;
        }
        const haystack = [
          tx.description,
          tx.category,
          categoryLabel(tx.category),
          tx.senderAccountNumber,
          tx.recipientAccountNumber,
        ];
        return normalize(haystack.filter(Boolean).join(" ")).includes(needle);
      })
      .slice(0, needle ? 8 : 5)
      .map<PaletteItem>((tx) => {
        const isCredit = tx.type === "CREDIT";
        const counterpart = isCredit ? tx.senderAccountNumber : tx.recipientAccountNumber;
        return {
          id: `tx-${tx.id}`,
          group: "transactions",
          label: tx.description || categoryLabel(tx.category),
          hint: [categoryLabel(tx.category), formatShortDate(tx.timestamp), counterpart].filter(Boolean).join(" · "),
          trailing: discreetMode
            ? "••••"
            : formatMoney(isCredit ? tx.amount : -tx.amount, currency, undefined, { signed: true }),
          icon: isCredit ? ArrowDownLeft : ArrowUpRight,
          run: () => navigate("/transactions"),
        };
      });

    return [...matchedCommands, ...matchedTransactions];
  }, [query, commands, transactions, categoryLabel, discreetMode, currency, navigate]);

  const selected = Math.min(activeIndex, Math.max(items.length - 1, 0));

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [selected, isOpen]);

  const runItem = (item: PaletteItem) => {
    close();
    item.run();
  };

  const onInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (items.length === 0) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((selected + step + items.length) % items.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (items[selected]) runItem(items[selected]);
    }
  };

  if (!isOpen) return null;

  const title = tr("cmd_title", { fr: "Palette de commandes", en: "Command palette", ar: "لوحة الأوامر" });
  const groupLabels = {
    actions: tr("cmd_quick_actions", { fr: "Actions rapides", en: "Quick actions", ar: "إجراءات سريعة" }),
    navigation: tr("cmd_navigation", { fr: "Navigation", en: "Navigation", ar: "التنقل" }),
    transactions: t("nav_transactions"),
  };

  return (
    <div className="fixed inset-0 z-[var(--z-modal)] flex items-start justify-center px-3 pt-[min(12dvh,5rem)] pb-3">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={close} aria-hidden />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onKeyDown={onDialogKeyDown}
        className="sw-rise relative flex max-h-[min(78dvh,calc(100dvh-2.5rem))] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-[var(--line-strong)] bg-[var(--surface-overlay)] text-[var(--text)] shadow-[var(--shadow-elevated)] outline-none"
      >
        <div className="flex items-center gap-3 border-b border-[var(--line)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[var(--muted)]" aria-hidden />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-list"
            aria-activedescendant={items[selected] ? `cmd-${items[selected].id}` : undefined}
            aria-label={title}
            autoComplete="off"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={onInputKeyDown}
            placeholder={tr("cmd_placeholder", {
              fr: "Rechercher une transaction ou une action…",
              en: "Search a transaction or an action…",
              ar: "ابحث عن معاملة أو إجراء…",
            })}
            className="min-w-0 flex-1 bg-transparent text-start text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none"
          />
          <button type="button" onClick={close} className="cursor-pointer" aria-label={t("close")}>
            <Kbd>Esc</Kbd>
          </button>
        </div>

        <div
          ref={listRef}
          id="command-palette-list"
          role="listbox"
          aria-label={title}
          className="custom-scrollbar overflow-y-auto p-2"
        >
          {items.map((item, index) => {
            const Icon = item.icon;
            const active = index === selected;
            return (
              <div key={item.id} role="presentation">
                {item.group !== items[index - 1]?.group && (
                  <p className="eyebrow px-3 pb-1.5 pt-2 !text-[10px]" aria-hidden>
                    {groupLabels[item.group]}
                  </p>
                )}
                <button
                  type="button"
                  role="option"
                  id={`cmd-${item.id}`}
                  aria-selected={active}
                  tabIndex={-1}
                  onMouseMove={() => setActiveIndex(index)}
                  onClick={() => runItem(item)}
                  className={cn(
                    "flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-start",
                    active ? "bg-[var(--accent-soft)]" : "bg-transparent"
                  )}
                >
                  <Icon
                    className={cn("h-4 w-4 shrink-0", active ? "text-[var(--accent)]" : "text-[var(--muted)]")}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{item.label}</span>
                    {item.hint && <span className="block truncate text-[11px] text-[var(--muted)]">{item.hint}</span>}
                  </span>
                  {item.trailing && (
                    <span className="tabular shrink-0 text-end text-xs font-semibold" dir="ltr">
                      {item.trailing}
                    </span>
                  )}
                </button>
              </div>
            );
          })}

          {transactions === null && <p className="px-3 py-3 text-xs text-[var(--muted)]">{t("loading")}</p>}
          {transactions !== null && items.length === 0 && (
            <p className="px-3 py-8 text-center text-xs text-[var(--muted)]">
              {tr("cmd_no_results", { fr: "Aucun résultat.", en: "No results.", ar: "لا توجد نتائج." })}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
