import { CHALLENGES, CHALLENGE_MONEY, TWISTS, type ChallengeDef, type TwistDef } from '../data/challenges.ts';
import { createState, nextRandom, type CityState } from '../sim/state.ts';

/** How many past days stay open, today included. Missing a day costs nothing. */
export const OPEN_DAYS = 7;
const DAY = 86_400_000;

export interface Daily { date: string; challenge: ChallengeDef; twist: TwistDef; seed: number }

/** The calendar day where the player is, as YYYY-MM-DD. */
export const dateKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Days since 1970 for a real calendar date, otherwise null. */
export function dayNumber(key: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(t).toISOString().slice(0, 10) === key ? Math.round(t / DAY) : null;
}
export const keyOf = (n: number): string => new Date(n * DAY).toISOString().slice(0, 10);

/** The order of one round: every challenge once, shuffled. */
function round(n: number): number[] {
  const rng = { rng: Math.imul(n + 1, 0x9e3779b1) >>> 0 };
  const order = CHALLENGES.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(rng) * (i + 1));
    [order[i], order[j]] = [order[j] as number, order[i] as number];
  }
  return order;
}

/** Everyone gets the same challenge on the same date, without asking a server. */
export function dailyFor(date: string): Daily {
  const n = dayNumber(date) ?? 0;
  const size = CHALLENGES.length;
  const block = Math.floor(n / size);
  const order = round(block);
  // The last one of a round must not open the next round as well.
  if (order[0] === round(block - 1)[size - 1]) [order[0], order[1]] = [order[1] as number, order[0] as number];
  const rng = { rng: Math.imul(n + 77, 0x85ebca6b) >>> 0 };
  const twist = TWISTS[Math.floor(nextRandom(rng) * TWISTS.length)] as TwistDef;
  return { date, challenge: CHALLENGES[order[n % size] as number] as ChallengeDef, twist, seed: rng.rng };
}

/** Today first, then the days before it. */
export function openDates(today: string): string[] {
  const n = dayNumber(today) ?? 0;
  return Array.from({ length: OPEN_DAYS }, (_, i) => keyOf(n - i));
}

/** "Sunday, December 20" */
export const longDate = (key: string): string =>
  new Date((dayNumber(key) ?? 0) * DAY).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
export const shortDate = (key: string): string =>
  new Date((dayNumber(key) ?? 0) * DAY).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

export function challengeCity(d: Daily): CityState {
  const s = createState(d.challenge.name, d.seed, d.challenge.map);
  s.challenge = { id: d.challenge.id, date: d.date, twist: d.twist.id };
  s.treasury = d.challenge.money ?? CHALLENGE_MONEY;
  if (d.challenge.maxTax !== undefined) s.taxRate = Math.min(s.taxRate, d.challenge.maxTax);
  s.tutorial = 99;
  return s;
}
