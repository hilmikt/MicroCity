import { BUILDINGS, LANDMARKS, buildingDef } from '../../src/data/buildings.ts';
import { RESEARCH } from '../../src/data/research.ts';
import type { BuildingDef } from '../../src/data/types.ts';
import type { MapId } from '../../src/data/maps.ts';
import { MAP_SIZE, inBounds, tileIndex, zoneIdAt } from '../../src/data/world.ts';
import { City } from '../../src/sim/City.ts';
import { TICKS_PER_HOUR, createState, type CityState } from '../../src/sim/state.ts';
import { edgeTiles, footprint } from '../../src/sim/grid.ts';

export interface Strategy {
  name: string;
  tax: number;
  /** Below this many tries per decision the bot behaves like a slower player. */
  everyHours: number;
  upgrades: boolean;
  /** Ignore what the city needs and only ever buy from this list. */
  spam?: string[];
  map?: MapId;
  /** Also builds landmarks when there is money to spare. */
  landmarks?: boolean;
  /** Rebuilds whole blocks once rich, the way an experienced player does late in the game. */
  renews?: boolean;
  /** Plays this state instead of founding a city. */
  state?: CityState;
  /** Id of a challenge whose special goal it should work towards. */
  aim?: string;
}

const ROAD_ROWS = [11, 7, 15, 3, 19];
const ROAD_COLS = [12, 6, 17, 0];
/** Small services the late-game player may clear for something bigger and rebuild elsewhere. */
const MOVABLE = ['clinic', 'sanitation_depot', 'school', 'city_park'];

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
  /** Rich enough to stop filling gaps and start rebuilding whole blocks. */
  private mayor = false;
  private nextRenewal = 0;

  constructor(strategy: Strategy, seed = 1) {
    this.strategy = strategy;
    this.city = new City(strategy.state ?? createState('Botville', seed, strategy.map));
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
    if (this.strategy.renews && s.stage >= 3 && s.treasury > 1_000_000) this.mayor = true;
    if (this.strategy.landmarks) this.monument();
    if (this.strategy.aim && this.work(this.strategy.aim)) return;
    if (this.mayor) this.renewBlock();
    else for (let i = 0; i < 12; i++) if (!this.improve()) break;
  }

  /** Goals that a growing city does not reach by itself. Returns true when the rest should wait. */
  private work(aim: string): boolean {
    const c = this.city;
    const s = c.state;
    const m = c.metrics;
    const spare = s.treasury - 800;
    const buy = (id: string): boolean => c.isUnlocked(buildingDef(id)) && c.priceOf(buildingDef(id)) < spare && (this.place(buildingDef(id)) || this.extendRoad() || this.expand());
    const count = (id: string): number => s.buildings.filter((b) => b.def === id).length;
    const safe = m.water.coverage > 0.95 && m.food.coverage > 0.95 && m.power.coverage > 0.95;
    switch (aim) {
      case 'garden_town':
        if (s.population > 40 && m.net > 50 && count('small_park') < 10) buy('small_park');
        return false;
      case 'bridge_builder':
        if (s.population <= 50 || c.grid.bridges >= 12 || spare < 300) return false;
        for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) {
          if (c.map.terrain[tileIndex(x, y)] !== 'water' || !c.canRoad(x, y).ok || !edgeTiles(x, y, 1, 1).some((t) => c.grid.network[t])) continue;
          c.buildRoads([{ x, y }]);
          return false;
        }
        return false;
      case 'first_monument': {
        const b = s.buildings.find((o) => o.def === 'founders_statue');
        if (!b && s.population > 40) buy('founders_statue');
        else if (b && c.canUpgrade(b).ok && c.upgradeCost(b) < spare) c.upgrade(b.id);
        return false;
      }
      case 'bread_basket':
        // Saves up for a Dairy Farm or two once the town can pay for them.
        if (s.population < 130 || !safe || m.food.production >= 600 || s.buildings.some((b) => b.def === 'dairy_farm' && b.status === 'building')) return false;
        buy('dairy_farm');
        return true;
      // Everybody has room and work: stop growing and wait for the mood or the money.
      case 'happy_days':
        if (s.population < 155 || !safe) return false;
        if (m.services.health < 0.9 && !s.buildings.some((b) => b.def === 'clinic')) buy('clinic');
        else if (m.services.sanitation < 0.9 && !s.buildings.some((b) => b.def === 'sanitation_depot')) buy('sanitation_depot');
        else if (m.services.recreation < 0.95) buy('small_park');
        else if (m.employment < 0.85 && m.net > 200) buy('grocery_store');
        return true;
      case 'main_street':
        return s.population > 60 && safe && m.customers.capacity < m.customers.demand * 0.95 && m.employment > 0.4 ? buy('general_store') || buy('grocery_store') : false;
      case 'good_neighbours':
        // Looks for a spot where something affordable completes a new combo.
        if (s.population > 50 && safe) for (const id of ['grocery_store', 'small_park', 'small_house', 'general_store', 'restaurant', 'sawmill', 'brick_factory', 'clinic']) {
          const def = buildingDef(id);
          if (!c.isUnlocked(def) || c.priceOf(def) > spare) continue;
          for (let t = 0; t < MAP_SIZE * MAP_SIZE; t++) {
            const [x, y] = [t % MAP_SIZE, Math.floor(t / MAP_SIZE)];
            if (c.canPlace(def, x, y, 0).ok && c.combosAt(def, x, y, 0).some((o) => !s.combos.includes(o.id))) return c.build(id, x, y, 0).ok;
          }
        }
        return false;
      default: return false;
    }
  }

  private monument(): void {
    const c = this.city;
    const budget = c.state.treasury / 3;
    for (const d of LANDMARKS) {
      const b = c.state.buildings.find((o) => o.def === d.id);
      if (b ? c.canUpgrade(b).ok && c.upgradeCost(b) < budget && c.upgrade(b.id).ok : c.isUnlocked(d) && c.priceOf(d) < budget && this.place(d)) return;
    }
  }

  /** What a rich mayor does late in the game: clear a few small lots and build the biggest thing the city needs. */
  private renewBlock(): void {
    const c = this.city;
    const { metrics: m, state: s } = c;
    if (s.tick < this.nextRenewal) return;
    this.nextRenewal = s.tick + TICKS_PER_HOUR * 6;
    if (s.buildings.some((b) => b.status !== 'active')) return;
    const growth = 4500;
    const wanted: [boolean, string][] = [
      [m.power.supply < m.power.demand + 400, 'solar_farm'],
      [m.water.supply < m.water.demand + growth, 'water_plant'],
      [m.food.production < (s.population + growth) * 0.5, 'large_farm'], [m.food.production < s.population * 0.5, 'dairy_farm'],
      [m.services.health < 0.9, 'hospital'],
      [m.services.education < 0.9, 'university'], [m.services.education < 0.95, 'school'],
      [m.services.recreation < 0.9, 'stadium'], [m.services.recreation < 0.9, 'city_park'],
      [m.services.sanitation < 0.8, 'sanitation_depot'],
      [m.employment < 0.35 && s.treasury < 6_000_000, 'office_tower'],
      [m.housing < 26_000, s.stage === 4 ? 'skyscraper' : 'premium_apartment'],
    ];
    for (const [short, id] of wanted) if (short && c.isUnlocked(buildingDef(id)) && this.renewWith(id)) return;
  }

  private renewWith(need: string): boolean {
    const c = this.city;
    const { metrics: m, state: s } = c;
    const def = buildingDef(need);
    const better = s.buildings.find((b) => b.def === need && c.canUpgrade(b).ok);
    if (better) return c.upgrade(better.id).ok;
    if (s.treasury < c.priceOf(def) * 1.3) return true; // save up
    if (this.place(def)) return true;
    const small = new Set(['small_house', 'family_house', 'apartment', 'premium_apartment', 'grocery_store', 'general_store', 'restaurant', 'water_well', 'small_park', 'brick_factory', 'textile_factory', 'sawmill', 'small_farm', ...(need === 'large_farm' ? ['dairy_farm'] : []), ...MOVABLE]);
    // With millions in the bank, jobs and taxes matter less than homes.
    if (s.treasury > 6_000_000) for (const id of ['electronics_plant', 'office_tower', 'fishing_dock']) small.add(id);
    const lots: { x: number; y: number; ids: number[]; lost: number }[] = [];
    const [w, h] = footprint(def, 0);
    for (let y = 0; y + h <= MAP_SIZE; y++) for (let x = 0; x + w <= MAP_SIZE; x++) {
      const hit = s.buildings.filter((b) => { const [bw, bh] = footprint(buildingDef(b.def), b.rot); return b.x < x + w && b.x + bw > x && b.y < y + h && b.y + bh > y; });
      if (hit.length > 0 && hit.every((b) => small.has(b.def) && b.def !== need)) lots.push({ x, y, ids: hit.map((b) => b.id), lost: hit.reduce((n, b) => n + (m.reports.get(b.id)?.residents ?? 0) + buildingDef(b.def).cost / 1000 + (MOVABLE.includes(b.def) ? 500 : 0), 0) });
    }
    for (const lot of lots.sort((a, b) => a.lost - b.lost)) {
      const trial = new City(structuredClone(s));
      for (const id of lot.ids) trial.demolish(id);
      if (!trial.canPlace(def, lot.x, lot.y, 0).ok) continue;
      for (const id of lot.ids) c.demolish(id);
      return c.build(need, lot.x, lot.y, 0).ok;
    }
    return false;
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
      if (shops && s.stage < 4) return false;
    }
    return this.buyBest((d) => d.residents, reserve);
  }

  /** Buys the largest unlocked building of a kind that fits the budget, or upgrades one. */
  private buyBest(value: (d: BuildingDef) => number | undefined, reserve: number, urgent = false): boolean {
    const c = this.city;
    const budget = c.state.treasury - reserve;
    const options = BUILDINGS.filter((d) => value(d) && !d.landmark && c.isUnlocked(d) && c.priceOf(d) * 1.1 + 80 <= budget && this.canRun(d))
      .sort((a, b) => (value(b) as number) / (b.size[0] * b.size[1]) - (value(a) as number) / (a.size[0] * a.size[1]));
    for (const d of options) if (this.place(d)) return true;
    if (this.strategy.upgrades) {
      const up = c.state.buildings
        .filter((b) => value(buildingDef(b.def)) && !buildingDef(b.def).landmark && c.canUpgrade(b).ok && c.upgradeCost(b) <= budget)
        .sort((a, b) => c.upgradeCost(b) - c.upgradeCost(a))[0];
      if (up) return c.upgrade(up.id).ok;
    }
    const cheapest = BUILDINGS.some((d) => value(d) && !d.landmark && c.isUnlocked(d) && c.priceOf(d) * 1.1 + 80 <= budget);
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
    const bridges: { x: number; y: number }[] = [];
    for (let y = 0; y < MAP_SIZE; y++) for (let x = 0; x < MAP_SIZE; x++) {
      if (!(ROAD_ROWS.includes(y) || ROAD_COLS.includes(x)) || !c.canRoad(x, y).ok) continue;
      if (edgeTiles(x, y, 1, 1).some((t) => c.grid.network[t])) (c.map.terrain[tileIndex(x, y)] === 'water' ? bridges : todo).push({ x, y });
    }
    if (todo.length === 0 && c.state.stage >= 2 && c.state.treasury > 5000) todo.push(...bridges.filter((t) => this.leadsToLand(t.x, t.y)));
    return todo.length > 0 && c.buildRoads(todo.slice(0, 3)).laid > 0;
  }

  /** Is there owned land across the water, within a few tiles in a straight line and not reached yet? */
  private leadsToLand(x: number, y: number): boolean {
    const c = this.city;
    return ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).some(([dx, dy]) => {
      for (let k = 1; k <= 8; k++) {
        const i = x + dx * k;
        const j = y + dy * k;
        if (!(ROAD_ROWS.includes(j) || ROAD_COLS.includes(i)) || !inBounds(i, j) || !c.state.zones.includes(zoneIdAt(i, j))) return false;
        if (c.map.terrain[tileIndex(i, j)] !== 'water') return !c.grid.network[tileIndex(i, j)];
      }
      return false;
    });
  }

  private expand(): boolean {
    const c = this.city;
    const z = c.map.zones.filter((o) => c.canUnlockZone(o.id).ok).sort((a, b) => a.cost - b.cost)[0];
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
