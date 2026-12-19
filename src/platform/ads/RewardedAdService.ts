import type { AdConfig, RewardKind, RewardOffer } from './AdConfig.ts';
import { checkEligibility, type Eligibility } from './AdEligibility.ts';
import type { AdProvider } from './AdProvider.ts';

export type RewardedResult =
  | { status: 'rewarded'; kind: RewardKind }
  /** The host says the conditions for the reward were not met. */
  | { status: 'not_earned' }
  | { status: 'failed' }
  | { status: 'unavailable'; reason: string };

/** One rewarded-ad request from start to finish. Grants at most one reward per request. */
export class RewardedAdService {
  private readonly config: AdConfig;
  private readonly provider: AdProvider;
  private readonly grant: (kind: RewardKind) => void;
  private readonly now: () => number;
  private busy = false;
  private lastFinishedAt = -Infinity;
  private shown = 0;
  private requestSeq = 0;
  private readonly settled = new Set<number>();

  constructor(config: AdConfig, provider: AdProvider, grant: (kind: RewardKind) => void, now: () => number = () => Date.now()) {
    this.config = config;
    this.provider = provider;
    this.grant = grant;
    this.now = now;
  }

  eligibility(): Eligibility {
    return checkEligibility(this.config, this.provider, {
      now: this.now(), lastFinishedAt: this.lastFinishedAt, shownThisSession: this.shown, busy: this.busy,
    });
  }
  offers(): readonly RewardOffer[] { return this.eligibility().eligible ? this.config.offers : []; }

  /** Call only from a direct player action on a clearly labelled button. */
  async request(kind: RewardKind): Promise<RewardedResult> {
    const e = this.eligibility();
    if (!e.eligible) return { status: 'unavailable', reason: e.reason };
    const offer = this.config.offers.find((o) => o.kind === kind);
    if (!offer) return { status: 'unavailable', reason: 'unknown_offer' };
    const id = ++this.requestSeq;
    this.busy = true;
    try {
      const earned = await this.provider.requestRewarded(offer.rewardId);
      this.shown++;
      if (!earned) return { status: 'not_earned' };
      if (this.settled.has(id)) return { status: 'failed' };
      this.settled.add(id);
      this.grant(kind);
      return { status: 'rewarded', kind };
    } catch {
      return { status: 'failed' };
    } finally {
      this.busy = false;
      this.lastFinishedAt = this.now();
    }
  }
}
