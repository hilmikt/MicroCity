/**
 * A source of rewarded ads. Only two kinds may ever exist in production: none,
 * or YouTube's own `ytgame.ads`. Third-party ad networks are forbidden in Playables.
 */
export interface AdProvider {
  readonly id: 'none' | 'playables' | 'mock';
  /** The host exposes a rewarded-ad API. Says nothing about whether an ad will fill. */
  isSupported(): boolean;
  /**
   * Asks the host for a rewarded ad. Resolves true only when the host reports
   * that the reward was earned. Rejects when the request failed.
   */
  requestRewarded(rewardId: string): Promise<boolean>;
}

export class NullAdProvider implements AdProvider {
  readonly id = 'none';
  isSupported(): boolean { return false; }
  requestRewarded(): Promise<boolean> { return Promise.reject(new Error('No ad provider.')); }
}

/** Official API: `ytgame.ads.requestRewardedAd(rewardId): Promise<boolean>`. */
export class PlayablesAdProvider implements AdProvider {
  readonly id = 'playables';
  isSupported(): boolean {
    return typeof ytgame !== 'undefined' && ytgame.IN_PLAYABLES_ENV === true && typeof ytgame.ads?.requestRewardedAd === 'function';
  }
  async requestRewarded(rewardId: string): Promise<boolean> {
    return (await ytgame.ads.requestRewardedAd(rewardId)) === true;
  }
}

export type MockOutcome = 'earned' | 'declined' | 'error';

/**
 * For automated tests and local development only. Shows nothing and, unless a
 * test asks for another outcome, reports that no reward was earned.
 */
export class MockAdProvider implements AdProvider {
  readonly id = 'mock';
  private readonly outcome: MockOutcome;
  constructor(outcome: MockOutcome = 'declined') { this.outcome = outcome; }
  isSupported(): boolean { return true; }
  requestRewarded(): Promise<boolean> {
    return this.outcome === 'error' ? Promise.reject(new Error('Mock ad failure.')) : Promise.resolve(this.outcome === 'earned');
  }
}
