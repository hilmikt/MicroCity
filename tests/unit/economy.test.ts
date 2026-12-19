import { describe, expect, it } from 'vitest';
import { LEVELS, buildingDef } from '../../src/data/buildings.ts';
import { EVENTS } from '../../src/data/events.ts';
import { City } from '../../src/sim/City.ts';
import { createState, sum } from '../../src/sim/state.ts';
import { Bot, invariantErrors } from '../support/bot.ts';
import { days, hours, newCity, place, starterCity } from './helpers.ts';

describe('money', () => {
  it('starts with the promised values', () => {
    const c = new City(createState('A', 1));
    expect([c.state.treasury, c.state.population, c.day]).toEqual([10000, 0, 1]);
  });

  it('accounts for every cent: the treasury change equals the ledger', () => {
    const c = starterCity();
    for (let d = 0; d < 6; d++) {
      const start = c.state.treasury;
      const { income, expenses, investment } = structuredClone(c.state.today);
      hours(c, 10);
      const t = c.state.today;
      const delta = sum(t.income) - sum(income) - (sum(t.expenses) - sum(expenses)) - (t.investment - investment);
      expect(c.state.treasury - start).toBeCloseTo(delta, 2);
      hours(c, 14);
    }
  });

  it('turns a profit in the tutorial city', () => {
    const c = starterCity();
    days(c, 3);
    expect(c.state.population).toBeGreaterThan(16);
    expect(c.metrics.net).toBeGreaterThan(80);
    expect(c.state.history).toHaveLength(3);
  });

  it('earns more tax at higher rates but costs happiness, within 5-20%', () => {
    const c = starterCity();
    days(c, 3);
    const base = c.metrics;
    c.setTax(0.2);
    expect(c.metrics.income.tax).toBeCloseTo(base.income.tax * 2, 0);
    expect(c.metrics.happinessTarget).toBeLessThan(base.happinessTarget - 20);
    c.setTax(0.9);
    expect(c.state.taxRate).toBe(0.2);
    c.setTax(0);
    expect(c.state.taxRate).toBe(0.05);
  });

  it('does not pay for shops without customers', () => {
    const c = starterCity();
    days(c, 2);
    const one = c.metrics.income.commercial;
    c.state.treasury = 1e6;
    c.buildRoads([{ x: 12, y: 12 }, { x: 12, y: 13 }, { x: 12, y: 14 }]);
    for (const y of [12, 13, 14]) place(c, 'general_store', 13, y);
    expect(c.metrics.income.commercial).toBeLessThan(one * 2);
  });

  it('lowers the price of goods when the market is flooded', () => {
    const c = newCity(1e7);
    c.state.stage = 3;
    c.metrics.goods.supply = 0;
    const price = c.state.goodsPrice;
    c.step();
    c.refresh = () => {};
    c.metrics.goods = { supply: 1e6, demand: 1e4 };
    days(c, 3);
    expect(c.state.goodsPrice).toBeLessThan(price * 0.75);
    expect(c.state.goodsPrice).toBeGreaterThan(0.3);
  });

  it('charges a loan in full, with interest, and only allows one', () => {
    const c = newCity(100000);
    const twin = newCity(100000);
    expect(c.takeLoan().ok).toBe(true);
    expect(c.takeLoan().ok).toBe(false);
    const { total, amount } = c.loanOffer();
    days(c, 11);
    days(twin, 11);
    expect(c.state.loan).toBeNull();
    expect(twin.state.treasury - c.state.treasury).toBeCloseTo(total - amount, 1);
  });
});

describe('resources and happiness', () => {
  it('punishes a water shortage', () => {
    const c = starterCity();
    days(c, 4);
    const happy = c.state.happiness;
    c.demolish(c.state.buildings.find((b) => b.def === 'water_well')!.id);
    expect(c.metrics.water.coverage).toBeLessThan(0.5);
    days(c, 2);
    expect(c.state.happiness).toBeLessThan(happy - 8);
  });
  it('runs down the food store, then people leave if nothing is done', () => {
    const c = starterCity();
    days(c, 4);
    const pop = c.state.population;
    for (const b of c.state.buildings.filter((o) => ['small_farm', 'water_well', 'grocery_store'].includes(o.def))) c.demolish(b.id);
    days(c, 18);
    expect(c.state.food).toBe(0);
    expect(c.state.population).toBeLessThan(pop);
  });
  it('caps food storage so surplus has limited value', () => {
    const c = newCity(1e6);
    place(c, 'small_farm', 8, 12);
    c.state.food = 1e9;
    hours(c, 1);
    expect(c.state.food).toBeLessThanOrEqual(c.metrics.food.storage);
  });
  it('closed buildings stop working and cost less', () => {
    const c = starterCity();
    days(c, 2);
    const shop = c.state.buildings.find((b) => b.def === 'grocery_store')!;
    const before = c.metrics;
    expect(before.income.commercial).toBeGreaterThan(0);
    c.toggleOpen(shop.id);
    expect(c.metrics.income.commercial).toBe(0);
    expect(c.metrics.expenses.maintenance).toBeLessThan(before.expenses.maintenance);
  });
  it('makes homes near parks worth more and homes near smoke worth less', () => {
    const c = newCity(1e6);
    c.state.stage = 2;
    const home = place(c, 'small_house', 7, 12);
    expect(c.grid.desirability.get(home)).toBe(1);
    const park = place(c, 'small_park', 7, 13);
    expect(c.grid.desirability.get(home)).toBeGreaterThan(1);
    c.demolish(park);
    place(c, 'sawmill', 8, 12);
    expect(c.grid.desirability.get(home)).toBeLessThan(1);
  });
});

describe('population', () => {
  it('never exceeds housing and fills gradually', () => {
    const c = starterCity();
    let last = 0;
    for (let h = 0; h < 72; h++) {
      hours(c, 1);
      expect(c.state.population).toBeLessThanOrEqual(c.metrics.housing);
      expect(c.state.population - last).toBeLessThanOrEqual(4);
      last = c.state.population;
    }
  });
  it('leaves when homes are demolished', () => {
    const c = starterCity();
    days(c, 3);
    for (const b of c.state.buildings.filter((o) => o.def === 'small_house')) c.demolish(b.id);
    days(c, 2);
    expect(c.state.population).toBe(0);
  });
});

describe('financial crisis', () => {
  it('warns, never ends the game, and can be recovered from', () => {
    const c = starterCity();
    days(c, 3);
    const seen: string[] = [];
    c.on((e) => { if (e.type === 'finance') seen.push(e.status); });
    c.state.treasury = -300;
    hours(c, 1);
    expect(c.state.finance.status).toBe('crisis');
    expect(c.build('small_house', 8, 12).ok).toBe(false);
    days(c, 4);
    expect(c.state.treasury).toBeGreaterThan(0);
    expect(c.state.stats.recoveries).toBe(1);
    expect(seen).toContain('crisis');
  });
  it('bails out even a city with no income at all', () => {
    const c = newCity(5);
    days(c, 8);
    expect(c.state.treasury).toBeGreaterThan(0);
  });
});

describe('events', () => {
  it('has at least five, each with a free way out', () => {
    expect(EVENTS.length).toBeGreaterThanOrEqual(5);
    for (const e of EVENTS) expect(e.choices.some((x) => x.cost === 0), e.id).toBe(true);
  });
  it('resolves once, applies effects and lets them expire', () => {
    const c = starterCity();
    days(c, 2);
    const normal = c.metrics.food.production;
    c.startEvent(EVENTS.find((e) => e.id === 'drought')!);
    expect(c.resolveEvent(1).ok).toBe(true);
    expect(c.metrics.food.production).toBeLessThan(normal);
    expect(c.resolveEvent(1).ok).toBe(false);
    hours(c, 49);
    expect(c.state.modifiers).toEqual([]);
  });
  it('leaves a healthy city standing after the worst choice of every event', () => {
    for (const e of EVENTS) {
      const c = starterCity();
      days(c, 4);
      c.startEvent(e);
      c.resolveEvent(e.choices.length - 1);
      days(c, 8);
      expect(c.state.population, e.id).toBeGreaterThan(10);
      expect(c.state.treasury, e.id).toBeGreaterThan(0);
    }
  });
});

describe('long games', () => {
  it('stays consistent and passes every stage gate in order', () => {
    const bot = new Bot({ name: 'casual', tax: 0.1, everyHours: 8, upgrades: true }, 7);
    const errors = new Set<string>();
    bot.run(130, () => { invariantErrors(bot.city).forEach((e) => errors.add(e)); return bot.city.state.stage === 4; });
    expect([...errors]).toEqual([]);
    expect(bot.city.state.stage).toBe(4);
    expect(bot.milestones['stage2']).toBeLessThan(bot.milestones['stage3']!);
    expect(bot.milestones['stage3']).toBeLessThan(bot.milestones['stage4']!);
    expect(bot.city.state.missionsClaimed.length).toBeGreaterThan(14);
  });
  it('can be finished: a patient mayor reaches 25,000 citizens', () => {
    const bot = new Bot({ name: 'casual', tax: 0.1, everyHours: 8, upgrades: true }, 7);
    bot.run(200, () => bot.city.state.finished);
    expect(bot.city.state.finished).toBe(true);
    expect(bot.city.state.population).toBeGreaterThanOrEqual(25_000);
    expect(invariantErrors(bot.city)).toEqual([]);
  }, 180_000);
  it('advertises the true size of a full tower', () => {
    expect(Math.round((buildingDef('skyscraper').residents ?? 0) * LEVELS.output[2])).toBe(3600);
  });
  it('is deterministic for a seed', () => {
    const play = (): string => { const b = new Bot({ name: 'a', tax: 0.1, everyHours: 6, upgrades: true }, 3); b.run(12); return JSON.stringify(b.city.state); };
    expect(play()).toBe(play());
  });
  it('does not reward spamming one kind of building', () => {
    for (const spam of [['small_farm'], ['family_house', 'small_house'], ['small_house', 'grocery_store', 'general_store']]) {
      const b = new Bot({ name: 'spam', tax: 0.2, everyHours: 2, upgrades: false, spam }, 1);
      b.run(60);
      expect(b.city.state.stage).toBe(1);
    }
  });
});
