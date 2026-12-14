import { isLocalToken } from '../../lib/localAuth';
import { isSupabaseConfigured } from '../../lib/supabase';
import { createDemoRepository } from './adapters/demo.adapter';
import { createLocalRepository } from './adapters/local.adapter';
import { createSpringRepository } from './adapters/spring.adapter';
import { createSupabaseRepository } from './adapters/supabase.adapter';
import type { IRepositoryBundle, SessionMode } from './types';

export type * from './types';
export {
  computeAnalyticsFromTransactions,
  EMPTY_STATS,
  isTransactionInflow,
  type AnalyticsTransactionInput,
} from './analyticsMath';

export function resolveSessionMode(): SessionMode {
  const token = localStorage.getItem('token');
  if (token === 'sw-demo-session' || new URLSearchParams(window.location.search).get('demo') === 'true') {
    return 'demo';
  }
  if (isLocalToken(token)) return 'local';
  return isSupabaseConfigured ? 'supabase' : 'spring';
}

const factories: Record<SessionMode, () => IRepositoryBundle> = {
  demo: createDemoRepository,
  local: createLocalRepository,
  supabase: createSupabaseRepository,
  spring: createSpringRepository,
};

let cached: IRepositoryBundle | null = null;

export function getRepository(mode: SessionMode = resolveSessionMode()): IRepositoryBundle {
  if (cached?.mode !== mode) {
    cached = factories[mode]();
  }
  return cached;
}

export function resetRepositoryCache(): void {
  cached = null;
}
