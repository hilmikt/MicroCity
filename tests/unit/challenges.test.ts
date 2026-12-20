import { describe, expect, it } from 'vitest';
import { BUILDINGS, buildingDef, hasBuildingDef } from '../../src/data/buildings.ts';
import { CHALLENGES, TWISTS, isBanned, starsFor } from '../../src/data/challenges.ts';
import { CITY_MEDALS, NEW_MAP_MEDALS, PERKS, PERK_COST } from '../../src/data/legacy.ts';
import { hasMap } from '../../src/data/maps.ts';
import { OPEN_DAYS, challengeCity, dailyFor, dateKey, dayNumber, keyOf, openDates } from '../../src/meta/daily.ts';
import { STARS_KEPT, buyPerk, emptyProfile, foundCity, perkPrice, recordStars, rewardCity } from '../../src/meta/profile.ts';
import { DEFAULT_SETTINGS, decodeSave, encodeSave, salvageProfile } from '../../src/platform/saveCodec.ts';
import { City, type CityEvent } from '../../src/sim/City.ts';
import { createState } from '../../src/sim/state.ts';
import { Bot, invariantErrors } from '../support/bot.ts';
import { hours } from './helpers.ts';

const of = (id: string, twist = 'moving_day') => challengeCity({ date: '2026-12-20', challenge: CHALLENGES.find((c) => c.id === id)!, twist: TWISTS.find((t) => t.id === twist)!, seed: 5 });

describe('the calendar', () => {
  it('gives everyone the same challenge on the same date', () => {
    for (const d of ['2026-12-20', '2027-02-28', '2028-02-29']) expect(dailyFor(d)).toEqual(dailyFor(d));
    expect(dateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(dayNumber('2026-02-30')).toBeNull();
    expect(keyOf(dayNumber('2027-12-31')! + 1)).toBe('2028-01-01');
  });
  it('never repeats a challenge two days in a row and uses all of them', () => {
    const start = dayNumber('2026-12-20')!;
    const ids = Array.from({ length: 800 }, (_, i) => dailyFor(keyOf(start + i)).challenge.id);
    ids.forEach((id, i) => { if (i > 0) expect(id, `day ${i}`).not.toBe(ids[i - 1]); });
    for (const c of CHALLENGES) expect(ids.filter((i) => i === c.id).length, c.id).toBeGreaterThan(40);
    expect(new Set(Array.from({ length: 60 }, (_, i) => dailyFor(keyOf(start + i)).twist.id)).size).toBe(TWISTS.length);
  });
  it('keeps a week open across months', () => {
    expect(openDates('2027-01-03')).toEqual(['2027-01-03', '2027-01-02', '2027-01-01', '2026-12-31', '2026-12-30', '2026-12-29', '2026-12-28']);
    expect(openDates('2027-01-03')).toHaveLength(OPEN_DAYS);
  });
});

describe('challenge rules', () => {
  it('are complete', () => {
    expect(new Set(CHALLENGES.map((c) => c.id)).size).toBe(CHALLENGES.length);
    for (const c of CHALLENGES) {
      expect(hasMap(c.map), c.id).toBe(true);
      expect(c.days[1], c.id).toBeGreaterThan(c.days[0]);
      expect(c.rules.length * c.goals.length, c.id).toBeGreaterThan(0);
      for (const b of c.bans?.buildings ?? []) expect(hasBuildingDef(b), b).toBe(true);
      // Nothing may be won on arrival.
      expect(new City(challengeCity({ ...dailyFor('2026-12-20'), challenge: c })).challengeProgress().every((g) => g.met), c.id).toBe(false);
    }
  });
  it('forbid buildings, land and high taxes', () => {
    const smoke = new City(of('no_smoke'));
    smoke.state.stage = 4;
    for (const d of BUILDINGS.filter((b) => b.category === 'industrial')) expect(smoke.isUnlocked(d), d.id).toBe(false);
    expect(isBanned(smoke.challenge!, buildingDef('small_house'))).toBe(false);
    const tight = new City(of('tight_fit'));
    tight.state.treasury = 1e6;
    expect(tight.map.zones.some((z) => tight.canUnlockZone(z.id).ok)).toBe(false);
    const tax = new City(of('tax_holiday'));
    tax.setTax(0.2);
    expect(tax.state.taxRate).toBe(0.06);
    const normal = new City(createState('x', 1));
    normal.setTax(0.2);
    expect(normal.state.taxRate).toBe(0.2);
  });
  it('apply the bonus of the day and leave missions and awards out', () => {
    expect(new City(of('cold_start', 'market_week')).modifier('commerce')).toBeCloseTo(new City(of('cold_start')).modifier('commerce') * 1.2);
    const c = new City(of('cold_start'));
    for (const x of [7, 8]) c.build('small_house', x, 10, 0);
    hours(c, 30);
    expect([c.openMissions(), c.state.missionsDone, c.state.achievements]).toEqual([[], [], []]);
  });
  it('give stars by day, once', () => {
    const c = new City(of('shoestring'));
    const rules = c.challenge!;
    expect([rules.days[0], rules.days[0] + 1, rules.days[1], rules.days[1] + 1, 999].map((d) => starsFor(rules, d))).toEqual([3, 2, 2, 1, 1]);
    const seen: CityEvent[] = [];
    c.on((e) => { if (e.type === 'challenge' || e.type === 'finished') seen.push(e); });
    c.state.population = 500;
    hours(c, 1);
    c.state.population = 500;
    hours(c, 2);
    expect(seen).toMatchObject([{ type: 'challenge', stars: 3 }]);
    expect(c.state.finished).toBe(true);
  });
  it('can all be won in time for at least two stars, whatever the bonus of the day is', () => {
    for (const c of CHALLENGES) for (const twist of TWISTS) {
      const s = of(c.id, twist.id);
      const bot = new Bot({ name: c.id, tax: c.maxTax ?? 0.1, everyHours: 6, upgrades: true, state: s, aim: c.id }, 1);
      bot.run(60, () => s.finished);
      expect(s.finished, `${c.id} with ${twist.id}`).toBe(true);
      // The automatic player looks for combos by chance. People can read the list.
      if (c.id !== 'good_neighbours') expect(bot.city.day, `${c.id} with ${twist.id}`).toBeLessThanOrEqual(c.days[1]);
      expect(invariantErrors(bot.city)).toEqual([]);
    }
  }, 300_000);
});

describe('medals and legacy', () => {
  it('pay for a finished city once, and more on a new map', () => {
    const p = emptyProfile();
    const s = createState('A', 1, 'island');
    expect(rewardCity(p, s)).toBe(0);
    s.finished = true;
    expect(rewardCity(p, s)).toBe(CITY_MEDALS + NEW_MAP_MEDALS);
    expect(rewardCity(p, s)).toBe(0);
    const again = { ...createState('B', 1, 'island'), finished: true };
    expect(rewardCity(p, again)).toBe(CITY_MEDALS);
    expect([p.cities, p.maps, p.medals]).toEqual([2, ['island'], CITY_MEDALS * 2 + NEW_MAP_MEDALS]);
    const trial = of('cold_start');
    trial.finished = true;
    expect(rewardCity(p, trial)).toBe(0);
  });
  it('pay for better stars only', () => {
    const p = emptyProfile();
    expect([2, 1, 2, 3, 3].map((n) => recordStars(p, '2026-12-20', n))).toEqual([2, 0, 0, 1, 0]);
    expect([p.medals, p.starsTotal]).toEqual([3, 3]);
    for (let i = 0; i < 100; i++) recordStars(p, keyOf(21_000 + i), 1);
    expect(Object.keys(p.stars)).toHaveLength(STARS_KEPT);
  });
  it('buy levels at rising prices until the last one', () => {
    const p = { ...emptyProfile(), medals: 20 };
    for (const cost of PERK_COST) { expect(perkPrice(p, 'good_name')).toBe(cost); expect(buyPerk(p, 'good_name')).toBe(true); }
    expect([p.medals, perkPrice(p, 'good_name'), buyPerk(p, 'good_name')]).toEqual([20 - 13, null, false]);
    expect(buyPerk({ ...emptyProfile(), medals: 1 }, 'head_start')).toBe(false);
  });
  it('make the next city stronger, but never a challenge or a running city', () => {
    const perks = Object.fromEntries(PERKS.map((p) => [p.id, 3]));
    const plain = new City(createState('x', 1));
    const s = foundCity('x', 1, 'valley', perks);
    const c = new City(s);
    expect(s.treasury - plain.state.treasury).toBe(18_000);
    for (const p of PERKS) if (p.key && p.values) {
      const change = p.key === 'happiness' ? c.modifier(p.key) - plain.modifier(p.key) : c.modifier(p.key) / plain.modifier(p.key);
      expect(change, p.id).toBeCloseTo(p.values[2]);
    }
    delete perks['good_name'];
    expect(s.legacy.good_name).toBe(3);
    expect(of('cold_start').legacy).toEqual({});
  });
});

describe('saves with challenges', () => {
  const settings = { ...DEFAULT_SETTINGS };
  it('keep the city, the challenge and the profile apart', () => {
    const city = foundCity('Mine', 1, 'snow', { head_start: 2 });
    const trial = of('tax_holiday');
    const profile = { medals: 4, perks: { head_start: 2 }, stars: { '2026-12-19': 3 }, starsTotal: 3, maps: ['valley' as const], cities: 1 };
    const back = decodeSave(encodeSave({ settings, city, trial, profile }));
    expect(back.city).toEqual(city);
    expect(back.trial).toEqual(trial);
    expect(back.profile).toEqual(profile);
  });
  it('from 1.2 and older start with an empty profile', () => {
    const file = JSON.parse(encodeSave({ settings, city: createState('Old', 1) }));
    for (const version of [1, 2, 3]) {
      const old = structuredClone(file);
      old.version = version;
      for (const k of ['rewarded', 'legacy', 'challenge']) delete old.city[k];
      const back = decodeSave(JSON.stringify(old));
      expect([back.trial, back.profile, back.city?.legacy, back.city?.challenge, back.city?.rewarded]).toEqual([null, emptyProfile(), {}, null, false]);
    }
  });
  it('survive damage to the challenge or the profile', () => {
    const file = JSON.parse(encodeSave({ settings, city: createState('Mine', 1), trial: of('cold_start') }));
    for (const trial of [5, {}, 'x', { ...file.trial, buildings: [] }, { ...file.trial, challenge: { id: 'nope', date: '2026-12-20', twist: 'moving_day' } }]) {
      const back = decodeSave(JSON.stringify({ ...file, trial, profile: { medals: -5, perks: { head_start: 99, hack: 3 }, stars: { 'not a date': 3, '2026-12-20': 9 }, maps: ['moon', 'snow'], cities: 'x' } }));
      expect(back.city?.name).toBe('Mine');
      expect(back.trial).toBeNull();
      expect(back.profile).toEqual({ medals: 0, perks: { head_start: 3 }, stars: { '2026-12-20': 3 }, starsTotal: 0, maps: ['snow'], cities: 0 });
    }
  });
  it('keep the medals when the city cannot be read', () => {
    const file = JSON.parse(encodeSave({ settings, city: createState('Mine', 1), profile: { ...emptyProfile(), medals: 7, perks: { good_name: 2 } } }));
    expect(salvageProfile(JSON.stringify({ ...file, city: { treasury: 'x' } }))).toMatchObject({ medals: 7, perks: { good_name: 2 } });
    for (const text of ['', 'null', '[]', '{"profile":5}', '{"profile":']) expect(salvageProfile(text)).toEqual(emptyProfile());
  });
  it('stay small enough for the last save before YouTube closes the game', () => {
    const big = (days: number, s = createState('Big', 7)) => { const b = new Bot({ name: 'b', tax: 0.1, everyHours: 4, upgrades: true, state: s }, 7); b.run(days); return b.city.state; };
    const profile = emptyProfile();
    for (let i = 0; i < STARS_KEPT; i++) recordStars(profile, keyOf(21_000 + i), 3);
    const text = encodeSave({ settings, city: big(100), trial: big(40, of('cold_start')), profile });
    expect(text.length * 2).toBeLessThan(64 * 1024);
  }, 60_000);
});
