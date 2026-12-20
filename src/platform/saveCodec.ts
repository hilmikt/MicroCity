import { BUILDINGS, MAX_LEVEL, TOWN_HALL, buildingDef, hasBuildingDef } from '../data/buildings.ts';
import { challengeDef, twistDef } from '../data/challenges.ts';
import { comboDef } from '../data/combos.ts';
import { eventDef } from '../data/events.ts';
import { ACHIEVEMENTS, missionDef } from '../data/missions.ts';
import { requestDef } from '../data/requests.ts';
import { hasResearchDef } from '../data/research.ts';
import type { Stage } from '../data/types.ts';
import { PERK_LEVELS, PERKS, type Perks } from '../data/legacy.ts';
import { dayNumber } from '../meta/daily.ts';
import { STARS_KEPT, emptyProfile, type Profile } from '../meta/profile.ts';
import { DEFAULT_MAP, MAPS, hasMap, mapDef } from '../data/maps.ts';
import { MAP_SIZE, tileIndex, zoneIdAt } from '../data/world.ts';
import { footprint } from '../sim/grid.ts';
import { SAVE_VERSION, TAX_MAX, TAX_MIN, TICKS_PER_HOUR, clamp, createState, emptyLedger, type Building, type CityState, type DayRecord, type Modifier } from '../sim/state.ts';

export interface Settings {
  music: number;
  sound: number;
  dayNight: boolean;
  /** Rain, snow and the colours of the seasons. */
  weather: boolean;
}
export const DEFAULT_SETTINGS: Settings = { music: 0.5, sound: 0.7, dayNight: true, weather: true };

export interface SaveFile {
  settings: Settings;
  city: CityState | null;
  /** The challenge being played, next to the player's own city. */
  trial?: CityState | null;
  profile?: Profile;
}

export class SaveError extends Error {}

type Raw = Record<string, unknown>;
/** Key = the version a migration upgrades from. Add one whenever SAVE_VERSION goes up. */
export type Migrations = Record<number, (save: Raw) => Raw>;
export const MIGRATIONS: Migrations = {
  // 1.0 cities get their own weather and a first request after a short while.
  1: (save) => {
    const city = save['city'];
    if (!city || typeof city !== 'object' || Array.isArray(city)) return save;
    const c = city as Raw;
    const hour = typeof c['tick'] === 'number' ? Math.floor(c['tick'] / TICKS_PER_HOUR) : 0;
    return { ...save, city: { ...c, weatherSeed: c['rng'], nextRequestHour: hour + 12 } };
  },
  // 1.1 knew a single map. Missing fields get their defaults while reading.
  2: (save) => save,
  // 1.2 had no challenges and no legacy. Cities start without any, the profile starts empty.
  3: (save) => save,
};

export function migrate(raw: Raw, migrations: Migrations = MIGRATIONS, target: number = SAVE_VERSION): Raw {
  let version = raw['version'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) throw new SaveError('The save has no valid version.');
  if (version > target) throw new SaveError('The save comes from a newer version of the game.');
  let save = raw;
  while (version < target) {
    const up = migrations[version];
    if (!up) throw new SaveError(`No migration from save version ${version}.`);
    version++;
    save = { ...up(save), version };
  }
  return save;
}

/** What decodeCity assumes for a building when a field is missing. Left out to keep saves small. */
const BUILDING_DEFAULTS: Partial<Building> = { rot: 0, level: 1, status: 'active', left: 0, total: 0, pending: 0, off: false };
const compact = (city: CityState | null | undefined): unknown => city && {
  ...city,
  buildings: city.buildings.map((b) => Object.fromEntries(Object.entries(b).filter(([k, v]) => BUILDING_DEFAULTS[k as keyof Building] !== v))),
};

export function encodeSave(file: SaveFile): string {
  return JSON.stringify({ version: SAVE_VERSION, settings: file.settings, city: compact(file.city), trial: compact(file.trial) ?? undefined, profile: file.profile }, (_, v: unknown) =>
    typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e4) / 1e4 : v);
}

const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const num = (v: unknown, fallback: number, lo = -Infinity, hi = Infinity): number =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fallback;
const int = (v: unknown, fallback: number, lo = -Infinity, hi = Infinity): number => Math.round(num(v, fallback, lo, hi));
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const strings = (v: unknown, valid: (s: string) => boolean): string[] =>
  [...new Set(list(v).filter((s): s is string => typeof s === 'string' && valid(s)))];

export function decodeSave(text: string): SaveFile {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new SaveError('The save is not readable.'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new SaveError('The save is not readable.');
  const raw = migrate(parsed as Raw);
  const s = obj(raw['settings']);
  return {
    settings: {
      music: num(s['music'], DEFAULT_SETTINGS.music, 0, 1),
      sound: num(s['sound'], DEFAULT_SETTINGS.sound, 0, 1),
      dayNight: typeof s['dayNight'] === 'boolean' ? s['dayNight'] : DEFAULT_SETTINGS.dayNight,
      weather: typeof s['weather'] === 'boolean' ? s['weather'] : DEFAULT_SETTINGS.weather,
    },
    city: raw['city'] == null ? null : decodeCity(obj(raw['city'])),
    trial: decodeTrial(raw['trial']),
    profile: decodeProfile(obj(raw['profile'])),
  };
}

/** A damaged challenge is dropped. It must never take the player's own city with it. */
function decodeTrial(v: unknown): CityState | null {
  if (v == null) return null;
  try { const s = decodeCity(obj(v)); return s.challenge ? s : null; } catch { return null; }
}
function decodePerks(r: Raw): Perks {
  const perks: Perks = {};
  for (const p of PERKS) { const lv = int(r[p.id], 0, 0, PERK_LEVELS); if (lv > 0) perks[p.id] = lv; }
  return perks;
}
function decodeProfile(r: Raw): Profile {
  const p = emptyProfile();
  p.medals = int(r['medals'], 0, 0, 9999);
  p.perks = decodePerks(obj(r['perks']));
  p.maps = MAPS.map((m) => m.id).filter((id) => list(r['maps']).includes(id));
  p.cities = int(r['cities'], 0, 0, 1e6);
  for (const [k, v] of Object.entries(obj(r['stars'])).filter(([k]) => dayNumber(k) !== null).sort(([a], [b]) => a.localeCompare(b)).slice(-STARS_KEPT)) {
    const n = int(v, 0, 0, 3);
    if (n > 0) p.stars[k] = n;
  }
  p.starsTotal = int(r['starsTotal'], 0, 0, 1e6);
  return p;
}
/** Reads medals and legacy from a save whose city is damaged. */
export function salvageProfile(text: string): Profile {
  try { return decodeProfile(obj(obj(JSON.parse(text))['profile'])); } catch { return emptyProfile(); }
}
function decodeChallenge(r: Raw): CityState['challenge'] {
  const [id, date, twist] = [r['id'], r['date'], r['twist']];
  return typeof id === 'string' && challengeDef(id) && typeof date === 'string' && dayNumber(date) !== null && typeof twist === 'string' && twistDef(twist) ? { id, date, twist } : null;
}

/** Rebuilds a city field by field, so damaged or tampered values can never reach the simulation. */
function decodeCity(c: Raw): CityState {
  if (typeof c['treasury'] !== 'number' || !Array.isArray(c['buildings'])) throw new SaveError('The save has no usable city.');
  const base = createState(typeof c['name'] === 'string' ? c['name'].slice(0, 24) : 'MicroCity', 1, hasMap(c['map']) ? c['map'] : DEFAULT_MAP);
  const { terrain, zones: areas } = mapDef(base.map);
  const inMap = (t: unknown): t is number => Number.isInteger(t) && (t as number) >= 0 && (t as number) < MAP_SIZE * MAP_SIZE;

  const zones = [...new Set([...base.zones, ...list(c['zones']).filter((z): z is number => areas.some((d) => d.id === z))])];
  const cleared = [...new Set(list(c['cleared']).filter(inMap))].filter((t) => terrain[t] === 'forest' || terrain[t] === 'rock');

  const taken = new Set<number>();
  const ids = new Set<number>();
  const buildings: Building[] = [];
  const hallFirst = list(c['buildings']).map(obj).sort((a, b) => Number(b['def'] === TOWN_HALL) - Number(a['def'] === TOWN_HALL));
  for (const b of hallFirst) {
    const id = b['def'];
    if (typeof id !== 'string' || !hasBuildingDef(id)) continue;
    const def = buildingDef(id);
    if ((def.unique || def.landmark) && buildings.some((o) => o.def === id)) continue;
    const rot = b['rot'] === 1 ? 1 : 0;
    const x = b['x'];
    const y = b['y'];
    if (!Number.isInteger(x) || !Number.isInteger(y)) continue;
    const [w, h] = footprint(def, rot);
    const bx = x as number;
    const by = y as number;
    if (bx < 0 || by < 0 || bx + w > MAP_SIZE || by + h > MAP_SIZE) continue;
    const tiles: number[] = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) tiles.push(tileIndex(bx + i, by + j));
    if (tiles.some((t) => taken.has(t) || terrain[t] === 'water' || !zones.includes(zoneIdAt(t % MAP_SIZE, Math.floor(t / MAP_SIZE))))) continue;
    const bid = int(b['id'], 0, 0);
    if (bid < 1 || ids.has(bid)) continue;
    const status = b['status'] === 'building' || b['status'] === 'upgrading' ? b['status'] : 'active';
    const total = status === 'active' ? 0 : num(b['total'], 1, 1);
    tiles.forEach((t) => taken.add(t));
    ids.add(bid);
    const invested = num(b['invested'], 0, 0);
    buildings.push({
      id: bid, def: id, x: bx, y: by, rot, level: int(b['level'], 1, 1, MAX_LEVEL), status,
      left: status === 'active' ? 0 : num(b['left'], total, 0, total), total,
      invested, pending: status === 'active' ? 0 : num(b['pending'], 0, 0, invested), off: b['off'] === true,
    });
  }
  if (!buildings.some((b) => b.def === TOWN_HALL)) throw new SaveError('The save has no Town Hall.');
  buildings.sort((a, b) => a.id - b.id);

  const st = obj(c['stats']);
  const stats = { ...base.stats };
  for (const k of Object.keys(stats) as (keyof typeof stats)[]) stats[k] = num(st[k], 0, 0);

  const today = emptyLedger();
  const rt = obj(c['today']);
  for (const k of Object.keys(today.income) as (keyof typeof today.income)[]) today.income[k] = num(obj(rt['income'])[k], 0);
  for (const k of Object.keys(today.expenses) as (keyof typeof today.expenses)[]) today.expenses[k] = num(obj(rt['expenses'])[k], 0);
  today.investment = num(rt['investment'], 0);

  const fin = obj(c['finance']);
  const loan = obj(c['loan']);
  const pending = c['pendingEvent'];
  const last = c['lastEvent'];
  const asked = obj(c['request']);
  const wish = requestDef(String(asked['id']));
  const lastWish = c['lastRequest'];
  const MODS = new Set(['food', 'water', 'power', 'commerce', 'industry', 'tax', 'growth', 'happiness', 'buildSpeed', 'buildCost', 'maintenance', 'powerUse', 'health', 'recreation', 'sanitation', 'jobs', 'tech']);

  return {
    ...base,
    tick: int(c['tick'], base.tick, 0),
    treasury: num(c['treasury'], 0),
    taxRate: num(c['taxRate'], 0.1, TAX_MIN, TAX_MAX),
    population: int(c['population'], 0, 0, 1e7),
    flow: num(c['flow'], 0, -1e4, 1e4),
    happiness: num(c['happiness'], 65, 0, 100),
    food: num(c['food'], 0, 0),
    foodPrice: num(c['foodPrice'], 1.2, 0.1, 5),
    goodsPrice: num(c['goodsPrice'], 1, 0.1, 5),
    stage: int(c['stage'], 1, 1, 4) as Stage,
    finished: c['finished'] === true,
    rewarded: c['rewarded'] === true,
    legacy: decodePerks(obj(c['legacy'])),
    challenge: decodeChallenge(obj(c['challenge'])),
    buildings,
    nextId: Math.max(int(c['nextId'], 1, 1), ...buildings.map((b) => b.id + 1)),
    roads: [...new Set(list(c['roads']).filter(inMap))].filter((t) => !taken.has(t)),
    cleared,
    zones,
    tech: num(c['tech'], 0, 0),
    research: strings(c['research'], hasResearchDef),
    missionsDone: strings(c['missionsDone'], (id) => missionDef(id) !== undefined),
    missionsClaimed: strings(c['missionsClaimed'], (id) => missionDef(id) !== undefined),
    achievements: strings(c['achievements'], (id) => ACHIEVEMENTS.some((a) => a.id === id)),
    modifiers: list(c['modifiers']).map(obj).filter((m) => MODS.has(String(m['key'])) && num(m['hours'], 0) > 0)
      .map((m): Modifier => ({ source: String(m['source'] ?? ''), key: m['key'] as Modifier['key'], value: num(m['value'], m['key'] === 'happiness' ? 0 : 1, -50, 50), hours: num(m['hours'], 1) })),
    pendingEvent: typeof pending === 'string' && eventDef(pending) ? pending : null,
    lastEvent: typeof last === 'string' && eventDef(last) ? last : null,
    nextEventHour: int(c['nextEventHour'], 72, 0),
    combos: strings(c['combos'], (id) => comboDef(id) !== undefined),
    request: wish && ids.has(asked['building'] as number) ? {
      id: wish.id, building: asked['building'] as number, hours: int(asked['hours'], 1, 1, wish.hours),
      x: int(asked['x'], 0, 0, MAP_SIZE - 1), y: int(asked['y'], 0, 0, MAP_SIZE - 1),
    } : null,
    lastRequest: typeof lastWish === 'string' && requestDef(lastWish) ? lastWish : null,
    nextRequestHour: int(c['nextRequestHour'], base.nextRequestHour, 0),
    weatherSeed: int(c['weatherSeed'], 1, 0, 4294967295),
    finance: {
      status: fin['status'] === 'crisis' || fin['status'] === 'warning' ? fin['status'] : 'stable',
      crisisDays: int(fin['crisisDays'], 0, 0), lastReliefDay: int(fin['lastReliefDay'], -99),
    },
    loan: num(loan['remaining'], 0) > 0 ? { remaining: num(loan['remaining'], 0), daily: num(loan['daily'], 1, 1) } : null,
    today,
    history: list(c['history']).slice(-30).map(obj).map((d): DayRecord => ({
      day: int(d['day'], 1, 1), treasury: num(d['treasury'], 0), population: int(d['population'], 0, 0),
      happiness: num(d['happiness'], 0, 0, 100), income: num(d['income'], 0), expenses: num(d['expenses'], 0),
    })),
    stats,
    tutorial: int(c['tutorial'], 0, 0, 99),
    rng: int(c['rng'], 1, 0, 4294967295),
  };
}

export { BUILDINGS };
