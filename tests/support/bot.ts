import { BUILDINGS, buildingDef } from '../../src/data/buildings.ts';
import { RESEARCH } from '../../src/data/research.ts';
import type { BuildingDef } from '../../src/data/types.ts';
import { MAP_SIZE, ZONES, inBounds, tileIndex, zoneIdAt } from '../../src/data/world.ts';
import { City } from '../../src/sim/City.ts';
import { TICKS_PER_HOUR, createState } from '../../src/sim/state.ts';
import { edgeTiles, footprint } from '../../src/sim/grid.ts';

export interface Strategy {
  name: string;
  tax: number;
  /** Below this many tries per decision the bot behaves like a slower player. */
  everyHours: number;
  upgrades: boolean;
  /** Ignore what the city needs and only ever buy from this list. */
  spam?: string[];
}

const ROAD_ROWS = [11, 7, 15, 3, 19];
const ROAD_COLS = [12, 6, 17, 0];

/** A simple but sensible automatic player used for balance and regression tests. */
export class Bot {
  readonly city: City;
  readonly log: string[] = [];
  readonly strategy: Strategy;
  readonly milestones: Record<string, number> = {};
  minTreasury = Infinity;
  /** Waiting to afford new land instead of spending on anything else. */
  private saving = false;
  private nextRedevelop = 0;

  constructor(strategy: Strategy, seed = 1) {
    this.strategy = strategy;
    this.city = new City(createState('Botville', seed));
    this.city.setTax(strategy.tax);
    this.city.on((e) => {
      if (e.type === 'stage') this.milestones[`stage${e.stage}`] = this.city.day;
      if (e.type === 'finished') this.milestones['finished'] = this.city.day;
      if (e.type === 'finance' && e.status === 'crisis') this.milestones['crisis'] ??= this.city.day;
    });
  }

  run(days: number, until?: () => boolean): void {
    const hours = days * 24;
    for (let h = 0; h < hours; h++) {
      for (let t = 0; t < TICKS_PER_HOUR; t++) this.city.step();
      this.minTreasury = Math.min(this.minTreasury, this.city.state.treasury);
      if (h % this.strategy.everyHours === 0) this.act();
      if (until?.()) return;
    }
  }

  act(): void {
    const c = this.city;
    const s = c.state;
    for (const m of c.openMissions()) if (m.done) c.claimMission(m.def.id);
    if (s.pendingEvent) { if (!c.resolveEvent(0).ok) c.resolveEvent(1); }
    if (this.strategy.spam) {
      for (const id of this.strategy.spam) while (c.isUnlocked(buildingDef(id)) && this.place(buildingDef(id))) { /* keep going */ }
      return;
    }
    const next = RESEARCH.filter((r) => c.canResearch(r).ok).sort((a, b) => a.cost - b.cost)[0];
    if (next) c.research(next.id);
    for (let i = 0; i < 12; i++) if (!this.improve()) break;
  }

  private improve(): boolean {
    const c = this.city;
    const m = c.metrics;
    const s = c.state;
    const pending = (f: (d: BuildingDef) => number | undefined): number =>
      s.buildings.filter((b) => b.status === 'building').reduce((n, b) => n + (f(buildingDef(b.def)) ?? 0), 0);
    const reserve = Math.max(0, -m.net) * 2 + (s.stage > 1 ? 500 : 0);
    const homesSoon = m.housing + pending((d) => d.residents);
    const growth = Math.max(homesSoon, s.population) * 1.1 + 4;

    const needs: [boolean, (d: BuildingDef) => number | undefined][] = [
      [m.water.supply + pending((d) => d.water) < m.water.demand + (growth - s.population), (d) => d.water],
      [m.food.production + pending((d) => d.food) < growth * 0.5 && s.population > 8, (d) => d.food],
      [s.stage >= 2 && m.power.supply + pending((d) => d.power) < m.power.demand * 1.15 + 10, (d) => d.power],
    ];
    for (const [short, f] of needs) if (short) return this.buyBest(f, reserve, true);

    if (s.stage >= 2) {
      const sv: [number, (d: BuildingDef) => number | undefined][] = [
        [m.services.health, (d) => d.health], [m.services.sanitation, (d) => d.sanitation], [m.services.education, (d) => d.education],
      ];
      for (const [v, f] of sv) if (v < 0.9 && pending(f) === 0 && this.buyBest(f, reserve)) return true;
    }
    if (m.services.recreation < 0.95 && pending((d) => d.recreation) === 0 && this.buyBest((d) => d.recreation, reserve)) return true;

    const jobsSoon = m.jobs + pending((d) => d.jobs);
    if (jobsSoon < homesSoon * 0.5) {
      const shops = m.customers.capacity + pending((d) => d.customers) < m.customers.demand;
      if (shops && this.buyBest((d) => d.customers, reserve)) return true;
      if (this.buyBest((d) => d.industry, reserve)) return true;
      if (shops) return false;
    }
    return this.buyBest((d) => d.residents, reserve);
  }

  /** Buys the largest unlocked building of a kind that fits the budget, or upgrades one. */
  private buyBest(value: (d: BuildingDef) => number | undefined, reserve: number, urgent = false): boolean {
    const c = this.city;
    const budget = c.state.treasury - reserve;
    const options = BUILDINGS.filter((d) => value(d) && c.isUnlocked(d) && c.priceOf(d) * 1.1 + 80 <= budget && this.canRun(d))
      .sort((a, b) => (value(b) as number) / (b.size[0] * b.size[1]) - (value(a) as number) / (a.size[0] * a.size[1]));
    for (const d of options) if (this.place(d)) return true;
    if (this.strategy.upgrades) {
      const up = c.state.buildings
        .filter((b) => value(buildingDef(b.def)) && c.canUpgrade(b).ok && c.upgradeCost(b) <= budget)
        .sort((a, b) => c.upgradeCost(b) - c.upgradeCost(a))[0];
      if (up) return c.upgrade(up.id).ok;
    }
    const cheapest = BUILDINGS.some((d) => value(d) && c.isUnlocked(d) && c.priceOf(d) * 1.1 + 80 <= budget);
    return cheapest && (this.extendRoad() || this.expand() || this.redevelop(urgent));
  }

  /** A service must not cost more than a good part of current profit. */
  private canRun(d: BuildingDef): boolean {
    const earns = d.residents || d.customers || d.industry || d.food;
    return Boolean(earns) || d.maintenance <= Math.max(25, this.city.metrics.net * 0.6);
  }

  place(def: BuildingDef): boolean {
    const c = this.city;
    for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) {
      if (!c.canPlace(def, x, y, 0).ok) continue;
      // Keep the planned road grid free.
      const [w, h] = footprint(def, 0);
      let blocks = false;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (ROAD_ROWS.includes(y + j) || ROAD_COLS.includes(x + i)) blocks = true;
      if (blocks) continue;
      return c.build(def.id, x, y, 0).ok;
    }
    return false;
  }

  private extendRoad(): boolean {
    const c = this.city;
    const todo: { x: number; y: number }[] = [];
    for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) {
      if (!(ROAD_ROWS.includes(y) || ROAD_COLS.includes(x)) || !c.canRoad(x, y).ok) continue;
      if (edgeTiles(x, y, 1, 1).some((t) => c.grid.network[t])) todo.push({ x, y });
    }
    return todo.length > 0 && c.buildRoads(todo.slice(0, 3)).laid > 0;
  }

  private expand(): boolean {
    const c = this.city;
    const z = ZONES.filter((o) => c.canUnlockZone(o.id).ok).sort((a, b) => a.cost - b.cost)[0];
    this.saving = z !== undefined && z.cost > c.state.treasury * 0.7;
    return z && !this.saving ? c.unlockZone(z.id).ok : false;
  }

  /** Redevelopment: swap the smallest homes for denser ones when land runs out. */
  private redevelop(urgent: boolean): boolean {
    const c = this.city;
    if (this.saving && !urgent) return false;
    // Give earlier clearances a day to be filled again.
    if (c.state.tick < this.nextRedevelop) return false;
    this.nextRedevelop = c.state.tick + TICKS_PER_HOUR * 12;
    const rank = ['small_house', 'water_well', 'small_farm', 'family_house', 'small_park'];
    if (c.state.stage >= 3) rank.push('grocery_store', 'sawmill', 'apartment', 'general_store', 'restaurant');
    if (c.isUnlocked(buildingDef('skyscraper'))) rank.push('premium_apartment', 'brick_factory');
    const old = c.state.buildings.filter((b) => b.status === 'active' && rank.includes(b.def))
      .sort((a, b) => rank.indexOf(a.def) - rank.indexOf(b.def) || a.y - b.y || a.x - b.x);
    const first = old[0];
    // Clear a whole neighbourhood so larger footprints fit.
    if (first) for (const b of old) if (Math.abs(b.x - first.x) < 3 && Math.abs(b.y - first.y) < 3) c.demolish(b.id);
    return false;
  }

  summary(): string {
    const { state: s, metrics: m } = this.city;
    return `${this.strategy.name.padEnd(12)} day ${String(this.city.day).padStart(3)} stage ${s.stage} pop ${String(s.population).padStart(6)}/${m.housing} happy ${s.happiness.toFixed(0)} $${Math.round(s.treasury)} net ${Math.round(m.net)} emp ${(m.employment * 100).toFixed(0)}% zones ${s.zones.length} bld ${s.buildings.length} tech ${s.research.length} miss ${s.missionsClaimed.length} ${JSON.stringify(this.milestones)}`;
  }
}

/** Cross-checks that should hold for any reachable state. Returns a list of violations. */
export function invariantErrors(city: City): string[] {
  const s = city.state;
  const errors: string[] = [];
  const seen = new Map<number, number>();
  for (const b of s.buildings) {
    const [w, h] = footprint(buildingDef(b.def), b.rot);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const t = tileIndex(b.x + i, b.y + j);
      if (!inBounds(b.x + i, b.y + j)) errors.push(`building ${b.id} out of bounds`);
      if (seen.has(t)) errors.push(`buildings ${b.id} and ${seen.get(t)} overlap`);
      if (s.roads.includes(t)) errors.push(`building ${b.id} on a road`);
      if (!s.zones.includes(zoneIdAt(b.x + i, b.y + j))) errors.push(`building ${b.id} on locked land`);
      seen.set(t, b.id);
    }
  }
  if (new Set(s.roads).size !== s.roads.length) errors.push('duplicate roads');
  for (const [k, v] of Object.entries({ treasury: s.treasury, population: s.population, food: s.food, tech: s.tech, happiness: s.happiness, net: city.metrics.net })) {
    if (!Number.isFinite(v)) errors.push(`${k} is not finite`);
  }
  if (s.population < 0 || s.food < 0 || s.tech < 0) errors.push('negative quantity');
  if (!Number.isInteger(s.population)) errors.push('fractional citizens');
  return errors;
}
