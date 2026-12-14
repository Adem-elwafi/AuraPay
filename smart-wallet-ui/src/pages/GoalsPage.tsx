import { useEffect, useMemo } from "react";
import axios from "axios";
import { ArrowRight } from "lucide-react";
import { Button, PageHeader } from "../components/ui";
import { useTr } from "../components/useTr";
import { useAuth } from "../context/AuthContext";
import { useRecurringBillsQuery, useSavingsGoalsQuery } from "../core/query";
import { RecurringBillsPanel } from "../features/goals/RecurringBillsPanel";
import { SafeToSpendCard } from "../features/goals/SafeToSpendCard";
import { SavingsGoalsPanel } from "../features/goals/SavingsGoalsPanel";

export default function GoalsPage() {
  const { logout } = useAuth();
  const tr = useTr();

  const billsQuery = useRecurringBillsQuery();
  const goalsQuery = useSavingsGoalsQuery();

  const bills = useMemo(
    () => (Array.isArray(billsQuery.data) ? billsQuery.data : []),
    [billsQuery.data]
  );

  const isUnauthorized =
    ((axios.isAxiosError(billsQuery.error) && billsQuery.error.response?.status === 401) ||
      (axios.isAxiosError(goalsQuery.error) && goalsQuery.error.response?.status === 401)) &&
    localStorage.getItem("token") !== "sw-demo-session";

  useEffect(() => {
    if (isUnauthorized) {
      logout();
    }
  }, [isUnauthorized, logout]);

  return (
    <div className="flex min-w-0 flex-col gap-5 text-[var(--text)]">
      <PageHeader
        title={tr("goals_page_title", {
          fr: "Objectifs & Factures",
          en: "Goals & Bills",
          ar: "الأهداف والفواتير",
        })}
        subtitle={tr("goals_page_subtitle", {
          fr: "Poches d'épargne, échéances tunisiennes et reste à dépenser",
          en: "Savings pockets, Tunisian recurring bills & safe-to-spend",
          ar: "حصالات الادخار والفواتير الدورية التونسية والمتاح للإنفاق",
        })}
        actions={
          <Button variant="outline" size="sm" to="/budgets">
            {tr("nav_budgets", { fr: "Budgets", en: "Budgets", ar: "الميزانيات" })}{" "}
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
          </Button>
        }
      />

      <SafeToSpendCard
        bills={bills}
        loading={billsQuery.isPending && !billsQuery.data}
      />

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-6">
          <SavingsGoalsPanel />
        </div>
        <div className="min-w-0 lg:col-span-6">
          <RecurringBillsPanel />
        </div>
      </div>
    </div>
  );
}
