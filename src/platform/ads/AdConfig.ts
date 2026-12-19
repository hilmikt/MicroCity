export type RewardKind = 'construction_boost' | 'small_grant' | 'production_boost' | 'resource_package';

export interface RewardOffer {
  kind: RewardKind;
  /** Sent to YouTube. Must be unique per reward, never change, and contain no player data. */
  rewardId: string;
  name: string;
  description: string;
}

export interface AdConfig {
  /** Master switch. Off until the channel is accepted for Playables monetization. See docs/ADVERTISING.md. */
  enabled: boolean;
  /** Real-time gap between two rewarded ads. */
  cooldownMs: number;
  maxPerSession: number;
  offers: readonly RewardOffer[];
}

export const AD_CONFIG: AdConfig = {
  enabled: false,
  cooldownMs: 5 * 60_000,
  maxPerSession: 6,
  offers: [
    { kind: 'construction_boost', rewardId: 'microcity-construction-boost-v1', name: 'Extra Crew', description: 'Construction is twice as fast for 12 hours.' },
    { kind: 'small_grant', rewardId: 'microcity-small-grant-v1', name: 'Sponsor Grant', description: 'A small cash payment.' },
    { kind: 'production_boost', rewardId: 'microcity-production-boost-v1', name: 'Busy Season', description: 'Shops and industry earn 20% more for 12 hours.' },
    { kind: 'resource_package', rewardId: 'microcity-resource-package-v1', name: 'Supply Drop', description: 'Fills the food stores.' },
  ],
};
