import { describe, expect, it } from 'vitest';
import { BUILDINGS, buildingDef } from '../../src/data/buildings.ts';
import { COMBOS, COMBO_CAP, COMBO_REWARD } from '../../src/data/combos.ts';
import { REQUESTS, requestDef } from '../../src/data/requests.ts';
import { CLIMATES, FAIR_HOURS, WEATHER } from '../../src/data/weather.ts';
import { decodeSave, DEFAULT_SETTINGS, encodeSave } from '../../src/platform/saveCodec.ts';
import { City, type CityEvent } from '../../src/sim/City.ts';
import { comboBonuses, findCombos, type Lot } from '../../src/sim/combos.ts';
import { modifier } from '../../src/sim/metrics.ts';
import { TICKS_PER_HOUR, createState } from '../../src/sim/state.ts';
import { seasonOn, weatherAt, weatherNow } from '../../src/sim/weather.ts';
import { Bot, invariantErrors } from '../support/bot.ts';
import { days, hours, newCity, place, starterCity } from './helpers.ts';

const lots = (...l: [def: string, x: number, y: number][]): Lot[] => l.map(([def, x, y], i) => ({ id: i + 1, def, x, y, rot: 0 }));
const heard = (c: City): CityEvent[] => { const out: CityEvent[] = []; c.on((e) => out.push(e)); return out; };

describe('combos', () => {
  it('only name buildings that exist and can be built in the stage they are listed under', () => {
    for (const c of COMBOS) {
      for (const id of [...c.anchor, ...c.needs.flatMap((n) => n.of)]) expect(BUILDINGS.some((b) => b.id === id), `${c.id}: ${id}`).toBe(true);
      const earliest = (ids: readonly string[]): number => Math.min(...ids.map((id) => buildingDef(id).stage));
      expect(c.stage, c.id).toBe(Math.max(earliest(c.anchor), ...c.needs.map((n) => earliest(n.of))));
    }
    expect(new Set(COMBOS.map((c) => c.id)).size).toBe(COMBOS.length);
  });
  it('need every part within reach', () => {
    expect([...findCombos(lots(['restaurant', 0, 0], ['restaurant', 2, 0], ['restaurant', 0, 2])).get('food_street') ?? []].sort()).toEqual([1, 2, 3]);
    expect(findCombos(lots(['restaurant', 0, 0], ['restaurant', 2, 0])).has('food_street')).toBe(false);
    expect(findCombos(lots(['restaurant', 0, 0], ['restaurant', 2, 0], ['restaurant', 9, 9])).has('food_street')).toBe(false);
  });
  it('measure from the edge of big buildings', () => {
    const [w] = buildingDef('school').size;
    expect(findCombos(lots(['school', 0, 0], ['grocery_store', w + 1, 0])).has('cozy_corner')).toBe(true);
    expect(findCombos(lots(['school', 0, 0], ['grocery_store', w + 2, 0])).has('cozy_corner')).toBe(false);
  });
  it('add up, but never past the cap', () => {
    const found = new Map(COMBOS.map((c) => [c.id, new Set([1])]));
    expect(comboBonuses(found).get(1)).toBe(1 + COMBO_CAP);
  });
  it('raise output, pay once and stop when a part closes', () => {
    const c = newCity(50_000);
    const farm = place(c, 'small_farm', 8, 12);
    const alone = c.metrics.reports.get(farm)!;
    const events = heard(c);
    const tech = c.state.tech;
    const shop = place(c, 'grocery_store', 10, 12);
    expect(c.state.combos).toEqual(['farm_to_table']);
    const found = events.filter((e) => e.type === 'combo');
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ reward: COMBO_REWARD[1] });
    expect(c.state.tech).toBeGreaterThan(tech);
    expect(c.metrics.reports.get(farm)!.comboBonus / alone.comboBonus).toBeCloseTo(1.1);
    expect(c.combosOf(shop).map((x) => x.id)).toEqual(['farm_to_table']);
    c.toggleOpen(shop);
    expect(c.metrics.reports.get(farm)!.comboBonus).toBe(1);
    c.toggleOpen(shop);
    hours(c, 2);
    expect(events.filter((e) => e.type === 'combo')).toHaveLength(1);
  });
  it('can be foreseen while placing', () => {
    const c = newCity(50_000);
    place(c, 'small_farm', 8, 12);
    expect(c.combosAt(buildingDef('grocery_store'), 10, 12, 0).map((x) => x.id)).toEqual(['farm_to_table']);
    expect(c.combosAt(buildingDef('grocery_store'), 14, 5, 0)).toEqual([]);
  });
});

describe('requests', () => {
  const asking = (id: string): { c: City; home: number; events: CityEvent[] } => {
    const c = newCity(50_000);
    const home = place(c, 'small_house', 8, 10);
    c.state.request = { id, building: home, hours: requestDef(id)!.hours, x: 8, y: 13 };
    return { c, home, events: heard(c) };
  };
  it('are granted by building what was asked for, near the home', () => {
    const { c, events } = asking('park');
    place(c, 'small_park', 12, 10);
    expect(c.state.request, 'too far away').not.toBeNull();
    expect(c.grantsRequest(buildingDef('small_park'), 7, 10, 0)).toBe(true);
    const before = c.state.treasury;
    place(c, 'small_park', 7, 10);
    expect(c.state.request).toBeNull();
    expect(c.state.stats.requestsDone).toBe(1);
    expect(events.filter((e) => e.type === 'request').map((e) => e.phase)).toEqual(['done']);
    expect(c.state.treasury).toBeGreaterThan(before - c.priceOf(buildingDef('small_park')));
    expect(c.state.modifiers.some((m) => m.key === 'happiness' && m.value > 0)).toBe(true);
  });
  it('are granted by an upgrade that finishes', () => {
    const { c, home } = asking('bigger_home');
    c.state.stage = 2;
    c.refresh();
    expect(c.upgrade(home)).toEqual({ ok: true });
    days(c, 3);
    expect(c.state.request?.id).not.toBe('bigger_home');
    expect(c.state.stats.requestsDone).toBe(1);
  });
  it('are granted by finding the animal', () => {
    const { c } = asking('kitty');
    expect(c.findAnimal()).toEqual({ ok: true });
    expect(c.state.stats.requestsDone).toBe(1);
    expect(c.findAnimal().ok).toBe(false);
  });
  it('fade away without any penalty', () => {
    const { c, events } = asking('park');
    c.state.request!.hours = 3;
    const happy = c.metrics.happinessTarget;
    hours(c, 4);
    expect(c.state.request).toBeNull();
    expect(events.filter((e) => e.type === 'request').map((e) => e.phase)).toEqual(['gone']);
    expect(c.state.modifiers).toEqual([]);
    expect(c.metrics.happinessTarget).toBeGreaterThanOrEqual(happy - 1);
    expect(c.state.nextRequestHour).toBeGreaterThan(c.state.tick / TICKS_PER_HOUR);
  });
  it('end quietly when the home is gone', () => {
    const { c, home } = asking('park');
    c.demolish(home);
    hours(c, 1);
    expect(c.state.request).toBeNull();
  });
  it('wait for work that has already begun', () => {
    const { c } = asking('park');
    c.state.request!.hours = 2;
    expect(c.build('small_park', 7, 10).ok).toBe(true);
    days(c, 2);
    expect(c.state.stats.requestsDone).toBe(1);
  });
  it('only ever ask for something possible, in a city that grows by itself', () => {
    const bot = new Bot({ name: 'asked', tax: 0.1, everyHours: 6, upgrades: false }, 11);
    const c = bot.city;
    const asked = new Map<string, number>();
    c.on((e) => {
      if (e.type !== 'request' || e.phase !== 'new') return;
      asked.set(e.def.id, (asked.get(e.def.id) ?? 0) + 1);
      const home = c.byId(e.request.building);
      expect(home).toBeDefined();
      expect(e.def.stage).toBeLessThanOrEqual(c.state.stage);
      for (const d of e.def.of ?? []) if (c.isUnlocked(buildingDef(d))) return;
      expect(e.def.kind).not.toBe('near');
    });
    bot.run(60);
    expect(invariantErrors(c)).toEqual([]);
    expect([...asked.values()].reduce((a, b) => a + b, 0)).toBeGreaterThan(8);
    expect(asked.size).toBeGreaterThan(3);
  });
  it('name real buildings and icons, and animals that can be drawn', () => {
    for (const r of REQUESTS) {
      for (const id of r.of ?? []) expect(BUILDINGS.some((b) => b.id === id), id).toBe(true);
      if (r.kind === 'near') expect(Math.min(...(r.of ?? []).map((id) => buildingDef(id).stage)), r.id).toBeLessThanOrEqual(r.stage);
      if (r.kind === 'find') expect(r.sprite, r.id).toBeTruthy();
    }
  });
});

describe('weather', () => {
  it('is fair at first and the same for the same seed', () => {
    for (let h = 0; h < FAIR_HOURS; h++) expect(weatherAt(9, 'temperate', h)).toBe('clear');
    const run = (seed: number): string => Array.from({ length: 300 }, (_, i) => weatherAt(seed, 'temperate', i * 8)).join();
    expect(run(5)).toBe(run(5));
    expect(run(5)).not.toBe(run(6));
  });
  it('snows only in winter in a temperate climate', () => {
    for (let h = 0; h < 24 * 200; h += 4) {
      const day = Math.floor(h / 24) + 1;
      if (weatherAt(3, 'temperate', h) === 'snow') expect(seasonOn(day)).toBe('winter');
    }
    expect([1, 10, 11, 21, 31, 41].map(seasonOn)).toEqual(['spring', 'spring', 'summer', 'autumn', 'winter', 'spring']);
  });
  it('never punishes: every effect stays within a few percent', () => {
    for (const w of Object.values(WEATHER)) for (const [key, v] of Object.entries(w.effects)) {
      if (key === 'happiness') expect(v).toBeGreaterThanOrEqual(0); else expect(Math.abs((v as number) - 1)).toBeLessThanOrEqual(0.101);
    }
    for (const c of Object.values(CLIMATES)) for (const odds of Object.values(c.odds)) expect(odds.clear).toBeGreaterThan(0);
  });
  it('waters the fields, except during a drought', () => {
    const c = newCity();
    let t = FAIR_HOURS;
    while (weatherAt(c.state.weatherSeed, 'temperate', t) !== 'rain') t++;
    c.state.tick = t * 20;
    expect(weatherNow(c.state)).toBe('rain');
    expect(modifier(c.state, 'food')).toBeCloseTo(1.1);
    c.addModifier('Drought', 'food', 0.75, 48);
    expect(weatherNow(c.state)).toBe('clear');
    expect(modifier(c.state, 'food')).toBeCloseTo(0.75);
  });
});

describe('saves from 1.0', () => {
  it('load with everything they had and gain the new features', () => {
    const c = starterCity();
    days(c, 5);
    const file = JSON.parse(encodeSave({ settings: DEFAULT_SETTINGS, city: c.state }));
    // What 1.0 wrote: no trace of the new fields.
    file.version = 1;
    file.city.version = 1;
    for (const k of ['combos', 'request', 'lastRequest', 'nextRequestHour', 'weatherSeed']) delete file.city[k];
    delete file.city.stats.requestsDone;
    delete file.settings.weather;
    const out = decodeSave(JSON.stringify(file));
    const s = out.city!;
    expect(out.settings.weather).toBe(true);
    expect([s.version, s.tick, s.treasury, s.buildings.length, s.roads.length]).toEqual([2, c.state.tick, c.state.treasury, c.state.buildings.length, c.state.roads.length]);
    expect([s.combos, s.request, s.stats.requestsDone]).toEqual([[], null, 0]);
    expect(s.nextRequestHour).toBe(Math.floor(c.state.tick / TICKS_PER_HOUR) + 12);
    expect(s.weatherSeed).toBe(c.state.rng);
    const loaded = new City(s);
    const events = heard(loaded);
    hours(loaded, 1);
    // Neighbors that already fit together are discovered at once.
    expect(events.filter((e) => e.type === 'combo').map((e) => e.type === 'combo' && e.combo.id)).toEqual(['farm_to_table']);
  });
  it('drop requests that make no sense', () => {
    const s = createState('x', 1);
    s.request = { id: 'park', building: 999, hours: 5, x: 1, y: 1 };
    s.combos = ['food_street', 'food_street', 'nonsense'];
    const out = decodeSave(encodeSave({ settings: DEFAULT_SETTINGS, city: s })).city!;
    expect(out.request).toBeNull();
    expect(out.combos).toEqual(['food_street']);
  });
});
