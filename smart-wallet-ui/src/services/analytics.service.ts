/**
 * Compatibility facade over the repository layer (`core/repository`).
 */
import type { ChartDataPoint, DashboardStatsResponse } from '../api/types';
import { getRepository, type DashboardAnalyticsBundle } from '../core/repository';

export {
  computeAnalyticsFromTransactions,
  isTransactionInflow,
  type AnalyticsTransactionInput,
} from '../core/repository/analyticsMath';

const repo = () => getRepository().analytics;

export const getDashboardStats = (): Promise<DashboardStatsResponse> => repo().getDashboardStats();

export const getDashboardChart = (): Promise<ChartDataPoint[]> => repo().getDashboardChart();

export const getDashboardBundle = (): Promise<DashboardAnalyticsBundle> => repo().getDashboardBundle();
