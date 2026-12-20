import { BRIDGE_COST, BUILDINGS, MAX_LEVEL, ROAD_COST, buildingDef, levelCost, levelStage } from '../data/buildings.ts';
import { challengeDef, isBanned, starsFor, type ChallengeDef } from '../data/challenges.ts';
import { COMBO_REWARD, COMBO_TECH, comboDef, type ComboDef } from '../data/combos.ts';
import { EVENTS, EVENT_BUDGET, eventDef } from '../data/events.ts';
import { ACHIEVEMENTS, MISSIONS, missionDef, type AchievementDef, type GoalView, type MissionDef } from '../data/missions.ts';
import { REQUESTS, REQUEST_CHEER, REQUEST_MONEY, REQUEST_PAUSE, REQUEST_SPREAD, REQUEST_TECH, requestDef, type RequestDef } from '../data/requests.ts';
import { RESEARCH, researchDef } from '../data/research.ts';
import { STAGES, stageDef } from '../data/stages.ts';
import { mapDef, zoneOf, type WorldMap } from '../data/maps.ts';
import type { BuildingDef, EventDef, ModifierKey, ResearchDef, Stage, ZoneDef } from '../data/types.ts';
import { CLEARING_COST, inBounds, tileIndex, zoneIdAt, zoneNeighbours } from '../data/world.ts';
import { findCombos, gapBetween } from './combos.ts';
import { Grid, currentTerrain, edgeTiles, footprint, tilesOf } from './grid.ts';
import { computeMetrics, maintenanceOf, modifier, willingness, type Metrics } from './metrics.ts';
import {
  HOURS_PER_DAY, TAX_MAX, TAX_MIN, TICKS_PER_DAY, TICKS_PER_HOUR, cents, clamp, emptyLedger, nextRandom, sum,
  type ActiveRequest, type Building, type CityState, type ExpenseKey, type FinanceStatus, type IncomeKey,
} from './state.ts';

export type Result = { ok: true } | { ok: false; reason: string };
const OK: Result = { ok: true };
const no = (reason: string): Result => ({ ok: false, reason });

export type CityEvent =
  | { type: 'layout' }
  | { type: 'placed'; building: Building }
  | { type: 'completed'; building: Building; upgrade: boolean }
  | { type: 'demolished'; building: Building; refund: number }
  | { type: 'zone'; zone: ZoneDef }
  | { type: 'stage'; stage: Stage }
  | { type: 'finished' }
  | { type: 'challenge'; challenge: ChallengeDef; stars: 1 | 2 | 3 }
  | { type: 'mission'; mission: MissionDef }
  | { type: 'achievement'; achievement: AchievementDef }
  | { type: 'research'; research: ResearchDef }
  | { type: 'event'; event: EventDef }
  | { type: 'combo'; combo: ComboDef; building: Building; reward: number }
  | { type: 'request'; phase: 'new' | 'done' | 'gone'; request: ActiveRequest; def: RequestDef; reward: number }
  | { type: 'finance'; status: FinanceStatus }
  | { type: 'relief'; amount: number }
  | { type: 'day'; day: number };

export const REFUND_IN_PROGRESS = 0.75;
export const REFUND_FINISHED = 0.5;
const LOAN_BY_STAGE: Record<Stage, number> = { 1: 4000, 2: 25_000, 3: 200_000, 4: 1_000_000 };
const LOAN_DAYS = 10;
const LOAN_INTEREST = 0.12;
const RELIEF_AFTER_DAYS = 3;
const RELIEF_COOLDOWN = 8;
const RELIEF_BUFFER: Record<Stage, number> = { 1: 1500, 2: 6000, 3: 50_000, 4: 250_000 };
const HISTORY_DAYS = 30;

/** The city: all rules that change state live here. Knows nothing about rendering or the DOM. */
export class City {
  readonly state: CityState;
  grid: Grid;
  metrics: Metrics;
  private listeners = new Set<(e: CityEvent) => void>();

  constructor(state: CityState) {
    this.state = state;
    this.grid = new Grid(state);
    this.metrics = computeMetrics(state, this.grid);
  }

  on(fn: (e: CityEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit(e: CityEvent): void { for (const fn of this.listeners) fn(e); }

  // ---- Time -------------------------------------------------------------

  get day(): number { return Math.floor(this.state.tick / TICKS_PER_DAY) + 1; }
  /** Fractional hour of the day, 0-24. */
  get hour(): number { return (this.state.tick % TICKS_PER_DAY) / TICKS_PER_HOUR; }
  private get totalHours(): number { return Math.floor(this.state.tick / TICKS_PER_HOUR); }
  get map(): WorldMap { return mapDef(this.state.map); }
  /** The rules of the day when this city is a challenge. */
  get challenge(): ChallengeDef | undefined { return this.state.challenge ? challengeDef(this.state.challenge.id) : undefined; }
  get maxTax(): number { return this.challenge?.maxTax ?? TAX_MAX; }
  /** Everything that changes a rate for the whole city, multiplied together. Points for `happiness`. */
  modifier(key: ModifierKey): number { return modifier(this.state, this.grid, key); }

  /** Advance exactly one fixed step. */
  step(): void {
    this.state.tick++;
    this.advanceConstruction();
    if (this.state.tick % TICKS_PER_HOUR === 0) this.hourly();
    if (this.state.tick % TICKS_PER_DAY === 0) this.daily();
  }

  private advanceConstruction(): void {
    const speed = this.modifier('buildSpeed');
    let finished: { building: Building; upgrade: boolean }[] | undefined;
    for (const b of this.state.buildings) {
      if (b.status === 'active') continue;
      b.left -= speed;
      if (b.left > 0) continue;
      const upgrade = b.status === 'upgrading';
      if (upgrade) { b.level++; this.state.stats.upgrades++; } else this.state.stats.builtTotal++;
      b.status = 'active';
      b.left = 0;
      b.total = 0;
      b.pending = 0;
      (finished ??= []).push({ building: b, upgrade });
    }
    if (!finished) return;
    this.layoutChanged();
    for (const f of finished) this.emit({ type: 'completed', ...f });
    this.noteCombos(finished.map((f) => f.building));
    this.checkRequest(finished.filter((f) => f.upgrade).map((f) => f.building.id));
    this.checkGoals();
  }

  private hourly(): void {
    const s = this.state;
    this.refresh();
    const m = this.metrics;

    this.earn('tax', m.income.tax / HOURS_PER_DAY);
    this.earn('commercial', m.income.commercial / HOURS_PER_DAY);
    this.earn('industrial', m.income.industrial / HOURS_PER_DAY);
    this.earn('agriculture', m.income.agriculture / HOURS_PER_DAY);
    this.spend('maintenance', m.expenses.maintenance / HOURS_PER_DAY);
    this.spend('roads', m.expenses.roads / HOURS_PER_DAY);

    const produced = m.food.production / HOURS_PER_DAY;
    s.stats.foodProduced += produced;
    s.food = clamp(s.food + produced - m.food.consumption / HOURS_PER_DAY, 0, m.food.storage);

    s.happiness = clamp(s.happiness + (m.happinessTarget - s.happiness) * 0.09, 0, 100);
    s.stats.happyHours = s.happiness > 75 && s.population > 0 ? s.stats.happyHours + 1 : 0;
    this.movePeople();
    s.tech += m.techPerDay / HOURS_PER_DAY;

    if (s.modifiers.length) {
      for (const mod of s.modifiers) mod.hours--;
      s.modifiers = s.modifiers.filter((mod) => mod.hours > 0);
    }
    this.updateFinance();
    this.refresh();
    this.checkGoals();
    this.rollEvent();
    this.noteCombos([]);
    this.tickRequest();
  }

  private movePeople(): void {
    const s = this.state;
    const housing = this.metrics.housing;
    const target = housing * willingness(s.happiness);
    let change: number;
    if (s.population < target) change = Math.max(0.5, (target - s.population) * 0.06) * this.modifier('growth');
    else if (s.population > housing) change = -Math.max(1, (s.population - housing) * 0.35);
    else change = (target - s.population) * 0.05;
    s.flow += change;
    const whole = Math.trunc(s.flow);
    s.flow -= whole;
    s.population = whole > 0
      ? Math.min(s.population + whole, Math.max(s.population, Math.ceil(target)))
      : Math.max(0, s.population + whole);
    s.stats.peakPopulation = Math.max(s.stats.peakPopulation, s.population);
  }

  /** Midnight: close the books, reprice the markets, service the loan. */
  private daily(): void {
    const s = this.state;
    const m = this.metrics;
    if (s.loan) {
      const due = cents(Math.min(s.loan.daily, s.loan.remaining));
      this.spend('loan', due);
      s.loan.remaining = cents(s.loan.remaining - due);
      if (s.loan.remaining <= 0) s.loan = null;
    }

    const foodTarget = clamp(1.2 * Math.sqrt((m.food.consumption + 40) / (m.food.production + 40)), 0.5, 2.2);
    s.foodPrice += (foodTarget - s.foodPrice) * 0.35;
    const goodsTarget = m.goods.supply === 0 ? 1.1 : clamp(Math.sqrt(m.goods.demand / m.goods.supply), 0.35, 1.25);
    s.goodsPrice += (goodsTarget - s.goodsPrice) * 0.35;

    if (s.treasury < 0) {
      s.finance.crisisDays++;
      const closedDay = this.day - 1;
      if (s.finance.crisisDays >= RELIEF_AFTER_DAYS && closedDay - s.finance.lastReliefDay >= RELIEF_COOLDOWN) {
        const amount = Math.ceil(-s.treasury + RELIEF_BUFFER[s.stage]);
        s.finance.lastReliefDay = closedDay;
        this.earn('grants', amount);
        this.emit({ type: 'relief', amount });
      }
    } else s.finance.crisisDays = 0;

    s.history.push({
      day: this.day - 1, treasury: cents(s.treasury), population: s.population, happiness: Math.round(s.happiness),
      income: cents(sum(s.today.income)), expenses: cents(sum(s.today.expenses)),
    });
    if (s.history.length > HISTORY_DAYS) s.history.shift();
    s.today = emptyLedger();
    this.updateFinance();
    this.refresh();
    this.emit({ type: 'day', day: this.day });
  }

  // ---- Money ------------------------------------------------------------

  private earn(key: IncomeKey, amount: number): void {
    const a = cents(amount);
    this.state.treasury = cents(this.state.treasury + a);
    this.state.today.income[key] = cents(this.state.today.income[key] + a);
    this.state.stats.earned = cents(this.state.stats.earned + a);
  }
  private spend(key: ExpenseKey, amount: number): void {
    const a = cents(amount);
    this.state.treasury = cents(this.state.treasury - a);
    this.state.today.expenses[key] = cents(this.state.today.expenses[key] + a);
  }
  private invest(amount: number): void {
    const a = cents(amount);
    this.state.treasury = cents(this.state.treasury - a);
    this.state.today.investment = cents(this.state.today.investment + a);
  }

  private updateFinance(): void {
    const s = this.state;
    const before = s.finance.status;
    const runway = s.treasury + this.metrics.net * 2;
    const next: FinanceStatus = s.treasury < 0 ? 'crisis' : runway < 0 ? 'warning' : 'stable';
    if (next === before) return;
    s.finance.status = next;
    if (before === 'crisis') s.stats.recoveries++;
    this.emit({ type: 'finance', status: next });
  }

  setTax(rate: number): void {
    this.state.taxRate = clamp(Math.round(rate * 100) / 100, TAX_MIN, this.maxTax);
    this.refresh();
  }

  loanOffer(): { amount: number; total: number; days: number } {
    const amount = LOAN_BY_STAGE[this.state.stage];
    return { amount, total: Math.round(amount * (1 + LOAN_INTEREST)), days: LOAN_DAYS };
  }
  takeLoan(): Result {
    if (this.state.loan) return no('Repay the current loan first.');
    const { amount, total, days } = this.loanOffer();
    this.state.loan = { remaining: total, daily: cents(total / days) };
    this.state.treasury = cents(this.state.treasury + amount);
    this.state.today.investment = cents(this.state.today.investment - amount);
    this.updateFinance();
    this.refresh();
    return OK;
  }
  repayLoan(): Result {
    const loan = this.state.loan;
    if (!loan) return no('There is no loan to repay.');
    if (this.state.treasury < loan.remaining) return no('Not enough money to repay it all.');
    this.spend('loan', loan.remaining);
    this.state.loan = null;
    this.refresh();
    return OK;
  }

  // ---- Construction -----------------------------------------------------

  isUnlocked(def: BuildingDef): boolean { return !def.unique && this.lockReason(def) === null; }
  lockReason(def: BuildingDef): string | null {
    if (this.challenge && isBanned(this.challenge, def)) return 'Not allowed in this challenge';
    if (def.landmark && this.state.buildings.some((b) => b.def === def.id)) return 'Already in your city. Tap it to build the next phase';
    if (this.state.stage < def.stage) return `Unlocks at the ${stageDef(def.stage).name} stage`;
    if (def.research && !this.state.research.includes(def.research)) return `Needs research: ${researchDef(def.research).name}`;
    return null;
  }

  priceOf(def: BuildingDef): number { return Math.round(def.cost * this.modifier('buildCost')); }

  /** Total price at a spot, including clearing trees and rocks. */
  priceAt(def: BuildingDef, x: number, y: number, rot: 0 | 1): number {
    const [w, h] = footprint(def, rot);
    let clearing = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (inBounds(x + i, y + j)) clearing += CLEARING_COST[currentTerrain(this.state, tileIndex(x + i, y + j))];
    }
    return this.priceOf(def) + clearing;
  }

  private tileProblem(x: number, y: number, bridge = false): string | null {
    if (!inBounds(x, y)) return 'Outside the map.';
    if (!this.state.zones.includes(zoneIdAt(x, y))) return 'Unlock this land first.';
    const t = tileIndex(x, y);
    if (!bridge && currentTerrain(this.state, t) === 'water') return 'Cannot build on water.';
    if (this.grid.occupant[t]) return 'Something is already here.';
    return null;
  }

  /** Checks the spot only, not the price. */
  canPlace(def: BuildingDef, x: number, y: number, rot: 0 | 1): Result {
    const [w, h] = footprint(def, rot);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const problem = this.tileProblem(x + i, y + j);
      if (problem) return no(problem);
      if (this.grid.road[tileIndex(x + i, y + j)]) return no('A road is in the way.');
    }
    if (def.needsShore && !edgeTiles(x, y, w, h).some((t) => currentTerrain(this.state, t) === 'water')) return no('Must be next to water.');
    if (def.needsRoad && !this.grid.touchesNetwork(def, x, y, rot)) return no('Needs a road linked to the Town Hall.');
    return OK;
  }

  build(defId: string, x: number, y: number, rot: 0 | 1 = 0): Result {
    const def = buildingDef(defId);
    if (!this.isUnlocked(def)) return no(this.lockReason(def) ?? 'Not available.');
    const spot = this.canPlace(def, x, y, rot);
    if (!spot.ok) return spot;
    const cost = this.priceAt(def, x, y, rot);
    if (this.state.treasury < cost) return no('Not enough money.');
    this.invest(cost);
    const [w, h] = footprint(def, rot);
    this.clearTiles(tilesOf(x, y, w, h));
    const ticks = def.buildHours * TICKS_PER_HOUR;
    const b: Building = {
      id: this.state.nextId++, def: def.id, x, y, rot, level: 1, status: 'building', left: ticks, total: ticks,
      invested: this.priceOf(def), pending: this.priceOf(def), off: false,
    };
    this.state.buildings.push(b);
    this.layoutChanged();
    this.emit({ type: 'placed', building: b });
    return OK;
  }

  private clearTiles(tiles: number[]): void {
    for (const t of tiles) {
      const terrain = currentTerrain(this.state, t);
      if (terrain === 'forest' || terrain === 'rock') this.state.cleared.push(t);
    }
  }

  byId(id: number): Building | undefined { return this.state.buildings.find((b) => b.id === id); }

  upgradeCost(b: Building): number {
    return Math.round(this.priceOf(buildingDef(b.def)) * levelCost(buildingDef(b.def), b.level + 1));
  }
  canUpgrade(b: Building): Result {
    const def = buildingDef(b.def);
    if (def.unique) return no('Grows with the city stage.');
    if (b.level >= MAX_LEVEL) return no('Already at the top level.');
    if (b.status !== 'active') return no('Wait until work is finished.');
    const stage = levelStage(def, b.level + 1);
    if (this.state.stage < stage) return no(`Level ${b.level + 1} unlocks at the ${stageDef(stage).name} stage.`);
    return OK;
  }
  upgrade(id: number): Result {
    const b = this.byId(id);
    if (!b) return no('Building not found.');
    const can = this.canUpgrade(b);
    if (!can.ok) return can;
    const cost = this.upgradeCost(b);
    if (this.state.treasury < cost) return no('Not enough money.');
    this.invest(cost);
    b.invested += cost;
    b.pending = cost;
    b.status = 'upgrading';
    b.total = b.left = Math.round(buildingDef(b.def).buildHours * TICKS_PER_HOUR * 0.75);
    this.refresh();
    this.emit({ type: 'layout' });
    return OK;
  }

  refundFor(b: Building): number {
    return Math.floor((b.invested - b.pending) * REFUND_FINISHED + b.pending * REFUND_IN_PROGRESS);
  }
  demolish(id: number): Result {
    const b = this.byId(id);
    if (!b) return no('Building not found.');
    if (buildingDef(b.def).unique) return no('The Town Hall cannot be demolished.');
    const refund = this.refundFor(b);
    this.state.buildings = this.state.buildings.filter((o) => o !== b);
    this.invest(-refund);
    this.state.stats.demolished++;
    this.updateFinance();
    this.layoutChanged();
    this.emit({ type: 'demolished', building: b, refund });
    return OK;
  }

  /** Close or reopen a building to save most of its maintenance. */
  toggleOpen(id: number): Result {
    const b = this.byId(id);
    if (!b || buildingDef(b.def).unique) return no('This building must stay open.');
    if (b.status !== 'active') return no('Wait until work is finished.');
    b.off = !b.off;
    this.layoutChanged();
    return OK;
  }

  // ---- Roads ------------------------------------------------------------

  canRoad(x: number, y: number): Result {
    const problem = this.tileProblem(x, y, true);
    if (problem) return no(problem);
    if (this.grid.road[tileIndex(x, y)]) return no('There is already a road here.');
    return OK;
  }
  /** A road on water is a bridge, and costs more. */
  roadCost(x: number, y: number): number {
    const ground = currentTerrain(this.state, tileIndex(x, y));
    return ground === 'water' ? BRIDGE_COST : ROAD_COST + CLEARING_COST[ground];
  }

  /** Lays every valid tile it can afford. Returns how many were laid. */
  buildRoads(tiles: readonly { x: number; y: number }[]): { laid: number; reason?: string } {
    let laid = 0;
    let reason: string | undefined;
    for (const { x, y } of tiles) {
      const can = this.canRoad(x, y);
      if (!can.ok) { reason ??= can.reason; continue; }
      const cost = this.roadCost(x, y);
      if (this.state.treasury < cost) { reason = 'Not enough money.'; break; }
      this.invest(cost);
      const t = tileIndex(x, y);
      this.clearTiles([t]);
      this.state.roads.push(t);
      this.grid.road[t] = 1;
      laid++;
    }
    if (laid) {
      this.state.stats.roadsBuilt += laid;
      this.layoutChanged();
      this.checkGoals();
    }
    return reason === undefined ? { laid } : { laid, reason };
  }
  removeRoad(x: number, y: number): Result {
    const t = tileIndex(x, y);
    if (!inBounds(x, y) || !this.grid.road[t]) return no('No road here.');
    this.state.roads = this.state.roads.filter((r) => r !== t);
    this.invest(-(currentTerrain(this.state, t) === 'water' ? BRIDGE_COST : ROAD_COST) * REFUND_FINISHED);
    this.layoutChanged();
    return OK;
  }

  // ---- Land -------------------------------------------------------------

  canUnlockZone(id: number): Result {
    const z = zoneOf(this.state.map, id);
    if (this.state.zones.includes(id)) return no('You already own this land.');
    if (this.challenge?.noLand) return no('This challenge is played without new land.');
    if (!zoneNeighbours(id).some((n) => this.state.zones.includes(n))) return no('Unlock a neighbouring area first.');
    if (this.state.stage < z.stage) return no(`Available at the ${stageDef(z.stage).name} stage.`);
    return OK;
  }
  unlockZone(id: number): Result {
    const can = this.canUnlockZone(id);
    if (!can.ok) return can;
    const z = zoneOf(this.state.map, id);
    if (this.state.treasury < z.cost) return no('Not enough money.');
    this.invest(z.cost);
    this.state.zones.push(id);
    this.layoutChanged();
    this.emit({ type: 'zone', zone: z });
    this.checkGoals();
    return OK;
  }

  // ---- Progression ------------------------------------------------------

  canResearch(r: ResearchDef): Result {
    if (this.state.research.includes(r.id)) return no('Already completed.');
    if (this.state.stage < r.stage) return no(`Available at the ${stageDef(r.stage).name} stage.`);
    const missing = r.requires.find((id) => !this.state.research.includes(id));
    if (missing) return no(`Needs ${researchDef(missing).name}.`);
    if (Math.floor(this.state.tech) < r.cost) return no('Not enough tech points.');
    return OK;
  }
  research(id: string): Result {
    const r = researchDef(id);
    const can = this.canResearch(r);
    if (!can.ok) return can;
    this.state.tech -= r.cost;
    this.state.research.push(id);
    this.refresh();
    this.emit({ type: 'research', research: r });
    this.checkGoals();
    return OK;
  }

  goalView(): GoalView {
    const counts = new Map<string, number>();
    for (const b of this.state.buildings) {
      if (b.status !== 'building') counts.set(b.def, (counts.get(b.def) ?? 0) + 1);
    }
    return {
      state: this.state, metrics: this.metrics,
      count: (...ids) => ids.reduce((n, id) => n + (counts.get(id) ?? 0), 0),
    };
  }

  /** Missions on offer: everything unclaimed for the current stage, ready ones first. */
  openMissions(): { def: MissionDef; value: number; done: boolean }[] {
    if (this.state.challenge) return [];
    const v = this.goalView();
    return MISSIONS
      .filter((d) => d.stage <= this.state.stage && !this.state.missionsClaimed.includes(d.id))
      .map((def) => {
        const done = this.state.missionsDone.includes(def.id);
        return { def, done, value: done ? def.target : clamp(Math.floor(def.progress(v)), 0, def.target) };
      })
      .sort((a, b) => Number(b.done) - Number(a.done));
  }
  claimMission(id: string): Result {
    const d = missionDef(id);
    if (!d || !this.state.missionsDone.includes(id)) return no('This mission is not finished yet.');
    if (this.state.missionsClaimed.includes(id)) return no('Reward already collected.');
    this.state.missionsClaimed.push(id);
    this.earn('grants', d.reward.money);
    this.state.tech += d.reward.tech;
    this.updateFinance();
    this.refresh();
    return OK;
  }

  stageProgress(): { label: string; unit: string; target: number; value: number; met: boolean }[] {
    return stageDef(this.state.stage).next.map((r) => {
      const value = r.value(this.state, this.metrics);
      return { label: r.label, unit: r.unit, target: r.target, value, met: value >= r.target };
    });
  }

  /** How far a challenge has come. Empty for a normal city. */
  challengeProgress(): { label: string; unit: string; target: number; value: number; met: boolean }[] {
    return (this.challenge?.goals ?? []).map((g) => {
      const value = g.value(this.state, this.metrics);
      return { label: g.label, unit: g.unit, target: g.target, value, met: value >= g.target };
    });
  }

  private checkGoals(): void {
    const s = this.state;
    const rules = this.challenge;
    if (rules) {
      if (!s.finished && this.challengeProgress().every((g) => g.met)) {
        s.finished = true;
        this.emit({ type: 'challenge', challenge: rules, stars: starsFor(rules, this.day) });
      }
    } else if (!s.challenge) {
      const v = this.goalView();
      for (const d of MISSIONS) {
        if (d.stage > s.stage || s.missionsDone.includes(d.id)) continue;
        if (d.progress(v) >= d.target) { s.missionsDone.push(d.id); this.emit({ type: 'mission', mission: d }); }
      }
      for (const a of ACHIEVEMENTS) {
        if (!s.achievements.includes(a.id) && a.earned(v)) { s.achievements.push(a.id); this.emit({ type: 'achievement', achievement: a }); }
      }
    }
    if (!this.stageProgress().every((r) => r.met)) return;
    if (s.stage < STAGES.length) {
      s.stage = (s.stage + 1) as Stage;
      const hall = s.buildings.find((b) => buildingDef(b.def).unique);
      if (hall) hall.level = Math.min(MAX_LEVEL, s.stage);
      this.layoutChanged();
      this.emit({ type: 'stage', stage: s.stage });
    } else if (!s.finished && !s.challenge) {
      s.finished = true;
      this.emit({ type: 'finished' });
    }
  }

  // ---- Events -----------------------------------------------------------

  private rollEvent(): void {
    const s = this.state;
    if (s.pendingEvent || this.totalHours < s.nextEventHour) return;
    s.nextEventHour = this.totalHours + 60 + Math.floor(nextRandom(s) * 48);
    const industry = this.metrics.goods.supply > 0;
    const pool = EVENTS.filter((e) => s.stage >= e.minStage && s.population >= e.minPopulation && e.id !== s.lastEvent
      && (e.id !== 'machinery_failure' || industry)
      // Bad luck never arrives while the city is already in trouble.
      && (e.tone === 'good' || s.finance.status === 'stable'));
    const total = pool.reduce((n, e) => n + e.weight, 0);
    if (total === 0) return;
    let pick = nextRandom(s) * total;
    const event = pool.find((e) => (pick -= e.weight) < 0) ?? (pool[0] as EventDef);
    this.startEvent(event);
  }
  startEvent(event: EventDef): void {
    this.state.pendingEvent = event.id;
    this.state.lastEvent = event.id;
    this.emit({ type: 'event', event });
  }
  eventMoney(fraction: number): number { return Math.round(fraction * EVENT_BUDGET[this.state.stage]); }
  resolveEvent(choice: number): Result {
    const s = this.state;
    const event = s.pendingEvent ? eventDef(s.pendingEvent) : undefined;
    const c = event?.choices[choice];
    if (!event || !c) { s.pendingEvent = null; return no('That event has passed.'); }
    const cost = this.eventMoney(c.cost);
    if (cost > 0 && s.treasury < cost) return no('Not enough money.');
    if (cost > 0) this.spend('events', cost);
    if (c.gain) this.earn('grants', this.eventMoney(c.gain));
    for (const e of c.effects) s.modifiers.push({ source: event.name, key: e.key, value: e.value, hours: e.hours });
    s.pendingEvent = null;
    s.stats.eventsHandled++;
    this.refresh();
    this.checkGoals();
    return OK;
  }

  // ---- Combos -----------------------------------------------------------

  /** Combos that a building would belong to if it stood here, finished. */
  combosAt(def: BuildingDef, x: number, y: number, rot: 0 | 1): ComboDef[] {
    const open = this.state.buildings.filter((b) => b.status !== 'building' && !b.off);
    const found = findCombos([...open, { id: -1, def: def.id, x, y, rot }]);
    return [...found].flatMap(([id, members]) => (members.has(-1) ? [comboDef(id) as ComboDef] : []));
  }
  combosOf(id: number): ComboDef[] {
    return [...this.grid.combos].flatMap(([combo, members]) => (members.has(id) ? [comboDef(combo) as ComboDef] : []));
  }

  /** Pays for combos that this city has not seen before. */
  private noteCombos(fresh: readonly Building[]): void {
    const s = this.state;
    for (const [id, members] of this.grid.combos) {
      const combo = comboDef(id);
      if (!combo || s.combos.includes(id)) continue;
      const building = fresh.find((b) => members.has(b.id)) ?? s.buildings.find((b) => members.has(b.id));
      if (!building) continue;
      s.combos.push(id);
      const reward = COMBO_REWARD[s.stage];
      this.earn('grants', reward);
      s.tech += COMBO_TECH;
      this.emit({ type: 'combo', combo, building, reward });
    }
  }

  // ---- Requests ---------------------------------------------------------

  requestMoney(def: RequestDef): number { return Math.round(def.reward * REQUEST_MONEY[this.state.stage]); }
  requestTech(): number { return REQUEST_TECH[this.state.stage]; }

  private tickRequest(): void {
    const s = this.state;
    if (s.request) {
      this.checkRequest();
      if (s.request && --s.request.hours <= 0) this.endRequest('gone');
      return;
    }
    if (this.totalHours < s.nextRequestHour) return;
    const request = this.findRequest();
    // Nothing fits right now: look again in a few hours.
    if (!request) { s.nextRequestHour = this.totalHours + 6; return; }
    s.request = request;
    s.lastRequest = request.id;
    this.emit({ type: 'request', phase: 'new', request, def: requestDef(request.id) as RequestDef, reward: 0 });
  }

  /** Picks a wish that some home really has and that the player can grant. */
  private findRequest(): ActiveRequest | null {
    const s = this.state;
    const homes = s.buildings.filter((b) => b.status === 'active' && !b.off && buildingDef(b.def).residents && this.grid.connected.get(b.id));
    if (homes.length === 0) return null;
    const start = Math.floor(nextRandom(s) * REQUESTS.length);
    const from = Math.floor(nextRandom(s) * homes.length);
    for (let i = 0; i < REQUESTS.length; i++) {
      const def = REQUESTS[(start + i) % REQUESTS.length] as RequestDef;
      if (def.id === s.lastRequest || s.stage < def.stage || s.population < def.minPopulation) continue;
      // A handful of homes is enough to look at.
      for (let k = 0; k < Math.min(8, homes.length); k++) {
        const home = homes[(from + k) % homes.length] as Building;
        const at = this.canGrant(def, home);
        if (at) return { id: def.id, building: home.id, hours: def.hours, x: at.x, y: at.y };
      }
    }
    return null;
  }

  /** Where the wish can be granted, or null when it is already true or impossible. */
  private canGrant(def: RequestDef, home: Building): { x: number; y: number } | null {
    const here = { x: home.x, y: home.y };
    if (def.kind === 'upgrade') return this.canUpgrade(home).ok ? here : null;
    const reach = def.reach ?? 4;
    if (def.kind === 'near') {
      if (this.servedBy(def, home)) return null;
      const options = (def.of ?? []).map(buildingDef).filter((d) => this.isUnlocked(d));
      for (const d of options) {
        for (let y = home.y - reach; y <= home.y + reach; y++) for (let x = home.x - reach; x <= home.x + reach; x++) {
          if (inBounds(x, y) && this.canPlace(d, x, y, 0).ok && gapBetween(home, { id: -1, def: d.id, x, y, rot: 0 }) <= reach) return here;
        }
      }
      return null;
    }
    // Animals hide where nothing taller stands in front of them.
    const open = (x: number, y: number): boolean => !inBounds(x, y) || this.grid.occupant[tileIndex(x, y)] === 0;
    const spots: { x: number; y: number }[] = [];
    for (let y = home.y - 4; y <= home.y + 4; y++) for (let x = home.x - 4; x <= home.x + 4; x++) {
      if (!inBounds(x, y) || !this.state.zones.includes(zoneIdAt(x, y))) continue;
      const t = tileIndex(x, y);
      if (currentTerrain(this.state, t) !== 'grass' || this.grid.road[t]) continue;
      if (open(x, y) && open(x + 1, y) && open(x, y + 1) && open(x + 1, y + 1)) spots.push({ x, y });
    }
    return spots[Math.floor(nextRandom(this.state) * spots.length)] ?? null;
  }

  private servedBy(def: RequestDef, home: Building, planned = false): boolean {
    return this.state.buildings.some((b) => def.of?.includes(b.def) && (planned || b.status !== 'building') && gapBetween(home, b) <= (def.reach ?? 4));
  }

  /** Would a building here make the open wish come true? */
  grantsRequest(def: BuildingDef, x: number, y: number, rot: 0 | 1): boolean {
    const r = this.state.request;
    const wish = r ? requestDef(r.id) : undefined;
    const home = r ? this.byId(r.building) : undefined;
    return wish?.kind === 'near' && home !== undefined && wish.of?.includes(def.id) === true && gapBetween(home, { id: -1, def: def.id, x, y, rot }) <= (wish.reach ?? 4);
  }

  private checkRequest(upgraded: readonly number[] = []): void {
    const r = this.state.request;
    if (!r) return;
    const def = requestDef(r.id);
    const home = this.byId(r.building);
    if (!def || !home) { this.endRequest('gone'); return; }
    if (def.kind === 'near' && this.servedBy(def, home)) this.endRequest('done');
    else if (def.kind === 'upgrade' && upgraded.includes(home.id)) this.endRequest('done');
    // Work that has started counts as a promise, so the wish waits for it.
    else if (def.kind === 'near' ? this.servedBy(def, home, true) : home.status === 'upgrading') r.hours = Math.max(r.hours, 2);
    else if (def.kind === 'find' && this.grid.occupant[tileIndex(r.x, r.y)]) this.endRequest('gone');
  }

  /** The player tapped the lost animal. */
  findAnimal(): Result {
    const r = this.state.request;
    if (!r || requestDef(r.id)?.kind !== 'find') return no('Nobody is lost right now.');
    this.endRequest('done');
    return OK;
  }

  private endRequest(phase: 'done' | 'gone'): void {
    const s = this.state;
    const request = s.request;
    const def = request ? requestDef(request.id) : undefined;
    s.request = null;
    s.nextRequestHour = this.totalHours + REQUEST_PAUSE + Math.floor(nextRandom(s) * REQUEST_SPREAD);
    if (!request || !def) return;
    const reward = phase === 'done' ? this.requestMoney(def) : 0;
    if (phase === 'done') {
      this.earn('grants', reward);
      s.tech += this.requestTech();
      s.modifiers.push({ source: 'Happy neighbors', key: 'happiness', value: REQUEST_CHEER.value, hours: REQUEST_CHEER.hours });
      s.stats.requestsDone++;
      this.updateFinance();
      this.refresh();
    }
    this.emit({ type: 'request', phase, request, def, reward });
    if (phase === 'done') this.checkGoals();
  }

  /** Adds a one-off timed effect from outside the simulation (for example a verified reward). */
  addModifier(source: string, key: ModifierKey, value: number, hours: number): void {
    this.state.modifiers.push({ source, key, value, hours });
    this.refresh();
  }
  addGrant(amount: number): void {
    this.earn('grants', amount);
    this.updateFinance();
  }

  // ---- Derived data -----------------------------------------------------

  refresh(): void { this.metrics = computeMetrics(this.state, this.grid); }
  private layoutChanged(): void {
    this.grid = new Grid(this.state);
    this.refresh();
    this.emit({ type: 'layout' });
  }

  /** Projected daily numbers for a building once open. */
  static preview(def: BuildingDef): { label: string; value: string }[] {
    const rows: { label: string; value: string }[] = [];
    const add = (label: string, v: number | undefined, suffix = ''): void => {
      if (v) rows.push({ label, value: `${v.toLocaleString('en-US')}${suffix}` });
    };
    add('Homes for', def.residents);
    add('Food', def.food, '/day');
    add('Water', def.water, '/day');
    add('Power', def.power);
    add('Serves', def.customers);
    add('Output', def.industry ? Math.round(def.industry) : undefined, '/day');
    add('Patients', def.health);
    add('Students', def.education);
    add('Cleans for', def.sanitation);
    add('Visitors', def.recreation);
    add('Tech', def.tech, '/day');
    add('Tourists', def.tourism);
    if (def.transit) rows.push({ label: 'Shop income', value: `+${Math.round(def.transit * 100)}%` });
    add('Jobs', def.jobs);
    return rows;
  }
}

export { BUILDINGS, RESEARCH, maintenanceOf };
