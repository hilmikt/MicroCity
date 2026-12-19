import { describe, expect, it, vi } from 'vitest';
import { AD_CONFIG, type AdConfig } from '../../src/platform/ads/AdConfig.ts';
import { AdManager, selectProvider } from '../../src/platform/ads/AdManager.ts';
import { MockAdProvider, PlayablesAdProvider, type AdProvider } from '../../src/platform/ads/AdProvider.ts';
import { RewardedAdService } from '../../src/platform/ads/RewardedAdService.ts';
import { newCity } from './helpers.ts';

const on: AdConfig = { ...AD_CONFIG, enabled: true, cooldownMs: 1000, maxPerSession: 2 };

describe('advertising', () => {
  it('ships disabled and offers nothing', async () => {
    expect(AD_CONFIG.enabled).toBe(false);
    expect(selectProvider().id).toBe('none');
    const city = newCity();
    const ads = new AdManager(() => city, AD_CONFIG, new MockAdProvider('earned'));
    expect(ads.available).toBe(false);
    expect(ads.offers()).toEqual([]);
    const before = JSON.stringify(city.state);
    expect(await ads.watch('small_grant')).toEqual({ status: 'unavailable', reason: 'disabled' });
    expect(JSON.stringify(city.state)).toBe(before);
  });
  it('the mock grants nothing unless a test asks for it', async () => {
    const grant = vi.fn();
    expect((await new RewardedAdService(on, new MockAdProvider(), grant).request('small_grant')).status).toBe('not_earned');
    expect((await new RewardedAdService(on, new MockAdProvider('error'), grant).request('small_grant')).status).toBe('failed');
    expect(grant).not.toHaveBeenCalled();
  });
  it('grants once per earned ad and blocks parallel requests', async () => {
    let finish: (v: boolean) => void = () => {};
    const slow: AdProvider = { id: 'mock', isSupported: () => true, requestRewarded: () => new Promise((r) => { finish = r; }) };
    const grant = vi.fn();
    const s = new RewardedAdService(on, slow, grant, () => 0);
    const first = s.request('construction_boost');
    expect(await s.request('construction_boost')).toEqual({ status: 'unavailable', reason: 'busy' });
    finish(true);
    finish(true);
    expect((await first).status).toBe('rewarded');
    expect(grant).toHaveBeenCalledTimes(1);
  });
  it('enforces the cooldown and session limit', async () => {
    let t = 0;
    const s = new RewardedAdService(on, new MockAdProvider('earned'), () => {}, () => t);
    await s.request('small_grant');
    expect(s.eligibility()).toEqual({ eligible: false, reason: 'cooldown' });
    t = 2000;
    await s.request('small_grant');
    t = 9000;
    expect(s.eligibility()).toEqual({ eligible: false, reason: 'session_limit' });
  });
  it('passes the stable reward id to the official API and trusts only `true`', async () => {
    const requestRewardedAd = vi.fn(async (_id: string): Promise<unknown> => 'yes');
    vi.stubGlobal('ytgame', { IN_PLAYABLES_ENV: true, ads: { requestRewardedAd } });
    expect(selectProvider()).toBeInstanceOf(PlayablesAdProvider);
    const grant = vi.fn();
    const s = new RewardedAdService(on, selectProvider(), grant);
    expect((await s.request('small_grant')).status).toBe('not_earned');
    expect(requestRewardedAd).toHaveBeenCalledWith('microcity-small-grant-v1');
    expect(grant).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
