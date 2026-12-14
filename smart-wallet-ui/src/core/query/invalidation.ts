import type { QueryClient } from '@tanstack/react-query';
import { queryClient } from './queryClient';
import { queryKeys } from './queryKeys';

/** Refetch everything derived from the ledger after a write. */
export async function invalidateLedgerQueries(client: QueryClient = queryClient): Promise<void> {
  await Promise.all([
    client.invalidateQueries({ queryKey: queryKeys.transactions.all }),
    client.invalidateQueries({ queryKey: queryKeys.analytics.all }),
    client.invalidateQueries({ queryKey: queryKeys.budgets.all }),
    client.invalidateQueries({ queryKey: queryKeys.cards.all }),
    client.invalidateQueries({ queryKey: queryKeys.wallets.all }),
    client.invalidateQueries({ queryKey: queryKeys.beneficiaries.all }),
    client.invalidateQueries({ queryKey: queryKeys.moneyRequests.all }),
    client.invalidateQueries({ queryKey: queryKeys.savingsGoals.all }),
    client.invalidateQueries({ queryKey: queryKeys.recurringBills.all }),
    client.invalidateQueries({ queryKey: queryKeys.rules.all }),
  ]);
}

/** Drop all cached ledger data, on logout or session mode change. */
export function clearLedgerCache(client: QueryClient = queryClient): void {
  void client.cancelQueries({ queryKey: queryKeys.all });
  client.removeQueries({ queryKey: queryKeys.all });
}
