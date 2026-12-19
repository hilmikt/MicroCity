import type { City } from '../../sim/City.ts';
import { EVENT_BUDGET } from '../../data/events.ts';
import { AD_CONFIG, type AdConfig, type RewardKind, type RewardOffer } from './AdConfig.ts';
import { NullAdProvider, PlayablesAdProvider, type AdProvider } from './AdProvider.ts';
import { RewardedAdService, type RewardedResult } from './RewardedAdService.ts';

/** Picks the only provider that is allowed here. There is deliberately no hook for third-party networks. */
export function selectProvider(): AdProvider {
  const playables = new PlayablesAdProvider();
  return playables.isSupported() ? playables : new NullAdProvider();
}

export function applyReward(city: City, kind: RewardKind): void {
  switch (kind) {
    case 'construction_boost': city.addModifier('Extra Crew', 'buildSpeed', 2, 12); break;
    case 'small_grant': city.addGrant(Math.round(EVENT_BUDGET[city.state.stage] * 0.5)); break;
    case 'production_boost':
      city.addModifier('Busy Season', 'commerce', 1.2, 12);
      city.addModifier('Busy Season', 'industry', 1.2, 12);
      break;
    case 'resource_package': city.state.food = city.metrics.food.storage; city.refresh(); break;
  }
}

/** Entry point for the rest of the game. Safe to use when ads are off: it offers nothing and does nothing. */
export class AdManager {
  private readonly service: RewardedAdService;

  constructor(getCity: () => City | null, config: AdConfig = AD_CONFIG, provider: AdProvider = selectProvider()) {
    this.service = new RewardedAdService(config, provider, (kind) => {
      const city = getCity();
      if (city) applyReward(city, kind);
    });
  }
  get available(): boolean { return this.service.eligibility().eligible; }
  offers(): readonly RewardOffer[] { return this.service.offers(); }
  watch(kind: RewardKind): Promise<RewardedResult> { return this.service.request(kind); }
}
