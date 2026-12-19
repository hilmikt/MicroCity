import type { AdConfig } from './AdConfig.ts';
import type { AdProvider } from './AdProvider.ts';

export interface AdContext {
  now: number;
  /** When the last ad request finished. */
  lastFinishedAt: number;
  shownThisSession: number;
  busy: boolean;
}
export type Eligibility = { eligible: true } | { eligible: false; reason: 'disabled' | 'unsupported' | 'busy' | 'cooldown' | 'session_limit' };

/** Whether an offer may be shown. When this says no, the game shows nothing at all about ads. */
export function checkEligibility(config: AdConfig, provider: AdProvider, ctx: AdContext): Eligibility {
  if (!config.enabled) return { eligible: false, reason: 'disabled' };
  if (!provider.isSupported()) return { eligible: false, reason: 'unsupported' };
  if (ctx.busy) return { eligible: false, reason: 'busy' };
  if (ctx.shownThisSession >= config.maxPerSession) return { eligible: false, reason: 'session_limit' };
  if (ctx.now - ctx.lastFinishedAt < config.cooldownMs) return { eligible: false, reason: 'cooldown' };
  return { eligible: true };
}
