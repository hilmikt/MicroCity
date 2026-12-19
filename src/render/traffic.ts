import { MAP_SIZE, inBounds, tileIndex, tileX, tileY } from '../data/world.ts';

/** Directions in map space: east (+x), south (+y), west, north. */
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
export type Dir = 0 | 1 | 2 | 3;
const opposite = (d: Dir): Dir => ((d + 2) % 4) as Dir;
/** Unit vector pointing to the right-hand side of travel. */
const right = (d: Dir): [number, number] => [-(DIRS[d][1]), DIRS[d][0]];

const LANE = 5 / 32;
const WALK = 13 / 32;

export interface Agent {
  kind: 'car' | 'person';
  look: string;
  tile: number;
  from: Dir;
  to: Dir;
  /** Progress through the current tile, 0-1. */
  t: number;
  /** Tiles per second. */
  speed: number;
  lane: number;
  x: number;
  y: number;
  heading: Dir;
  /** Seconds spent waiting behind someone. */
  blocked: number;
}

export interface TrafficTargets { cars: number; people: number; buses: boolean; vans: boolean }

function carLook(t: TrafficTargets): string {
  const roll = Math.random();
  if (t.buses && roll < 0.14) return 'bus';
  if (t.vans && roll < 0.32) return 'van';
  if (roll < 0.42) return 'taxi';
  return ['red', 'blue', 'white', 'teal'][Math.floor(Math.random() * 4)] as string;
}

/** Cosmetic cars and pedestrians. Never touches the simulation, so it may use Math.random. */
export class Traffic {
  readonly agents: Agent[] = [];
  private network: Uint8Array = new Uint8Array(MAP_SIZE * MAP_SIZE);
  private tiles: number[] = [];

  setNetwork(network: Uint8Array): void {
    this.network = network;
    this.tiles = [];
    for (let i = 0; i < network.length; i++) if (network[i]) this.tiles.push(i);
    for (let i = this.agents.length - 1; i >= 0; i--) if (!network[(this.agents[i] as Agent).tile]) this.agents.splice(i, 1);
  }

  private next(tile: number, d: Dir): number {
    const x = tileX(tile) + DIRS[d][0];
    const y = tileY(tile) + DIRS[d][1];
    return inBounds(x, y) && this.network[tileIndex(x, y)] ? tileIndex(x, y) : -1;
  }

  private exitFrom(tile: number, from: Dir): Dir {
    const options = ([0, 1, 2, 3] as Dir[]).filter((d) => d !== opposite(from) && this.next(tile, d) >= 0);
    if (options.length === 0) return opposite(from);
    if (options.includes(from) && Math.random() < 0.6) return from;
    return options[Math.floor(Math.random() * options.length)] as Dir;
  }

  private spawn(kind: 'car' | 'person', look: string): void {
    const tile = this.tiles[Math.floor(Math.random() * this.tiles.length)];
    if (tile === undefined) return;
    const dirs = ([0, 1, 2, 3] as Dir[]).filter((d) => this.next(tile, opposite(d)) >= 0);
    const from = dirs[Math.floor(Math.random() * dirs.length)];
    if (from === undefined) return;
    const a: Agent = {
      kind, look, tile, from, to: this.exitFrom(tile, from), t: Math.random(), x: 0, y: 0, heading: from, blocked: 0,
      speed: kind === 'car' ? (look === 'bus' ? 0.75 : 0.9 + Math.random() * 0.35) : 0.16 + Math.random() * 0.1,
      lane: kind === 'car' ? LANE : Math.random() < 0.5 ? WALK : -WALK,
    };
    this.place(a);
    if (kind === 'car' && this.crowded(a)) return;
    this.agents.push(a);
  }

  setTargets(t: TrafficTargets): void {
    const limitCars = Math.min(t.cars, Math.floor(this.tiles.length * 0.45));
    const limitPeople = Math.min(t.people, this.tiles.length * 2);
    for (const [kind, limit] of [['car', limitCars], ['person', limitPeople]] as const) {
      const count = this.agents.reduce((n, a) => n + Number(a.kind === kind), 0);
      if (count > limit) { this.agents.splice(this.agents.findIndex((a) => a.kind === kind), 1); continue; }
      // A city that was just opened fills up at once; later changes are gradual.
      const add = count < limit * 0.4 ? Math.ceil(limit * 0.8) - count : Number(count < limit);
      for (let i = 0; i < add; i++) this.spawn(kind, kind === 'person' ? String(Math.floor(Math.random() * 6)) : carLook(t));
    }
  }

  private place(a: Agent): void {
    const cx = tileX(a.tile) + 0.5;
    const cy = tileY(a.tile) + 0.5;
    const r1 = right(a.from);
    const r2 = right(a.to);
    const d1 = DIRS[a.from];
    const d2 = DIRS[a.to];
    const ax = cx - d1[0] / 2 + r1[0] * a.lane;
    const ay = cy - d1[1] / 2 + r1[1] * a.lane;
    const bx = cx + d2[0] / 2 + r2[0] * a.lane;
    const by = cy + d2[1] / 2 + r2[1] * a.lane;
    const t = a.t;
    if (a.from === a.to) {
      a.x = ax + (bx - ax) * t; a.y = ay + (by - ay) * t; a.heading = a.from;
    } else if (a.to === opposite(a.from)) {
      // Dead end: drive in, cross over, drive out.
      const ex = cx + r1[0] * a.lane;
      const ey = cy + r1[1] * a.lane;
      const fx = cx + r2[0] * a.lane;
      const fy = cy + r2[1] * a.lane;
      const [x0, y0, x1, y1, u] = t < 0.4 ? [ax, ay, ex, ey, t / 0.4] : t < 0.6 ? [ex, ey, fx, fy, (t - 0.4) / 0.2] : [fx, fy, bx, by, (t - 0.6) / 0.4];
      a.x = x0 + (x1 - x0) * u; a.y = y0 + (y1 - y0) * u;
      a.heading = t < 0.4 ? a.from : t < 0.6 ? (((a.from + (a.lane > 0 ? 3 : 1)) % 4) as Dir) : a.to;
    } else {
      const qx = cx + (r1[0] + r2[0]) * a.lane;
      const qy = cy + (r1[1] + r2[1]) * a.lane;
      const k = 1 - t;
      a.x = k * k * ax + 2 * k * t * qx + t * t * bx;
      a.y = k * k * ay + 2 * k * t * qy + t * t * by;
      a.heading = t < 0.5 ? a.from : a.to;
    }
  }

  /** Is another car close in front? */
  private crowded(a: Agent): boolean {
    const [dx, dy] = DIRS[a.heading];
    for (const b of this.agents) {
      if (b === a || b.kind !== 'car' || b.heading === opposite(a.heading)) continue;
      const ahead = (b.x - a.x) * dx + (b.y - a.y) * dy;
      const side = Math.abs((b.x - a.x) * dy) + Math.abs((b.y - a.y) * dx);
      if (ahead > 0.02 && ahead < (b.look === 'bus' || a.look === 'bus' ? 0.72 : 0.5) && side < 0.12) return true;
    }
    return false;
  }

  update(seconds: number): void {
    for (const a of this.agents) {
      if (a.kind === 'car' && this.crowded(a)) {
        a.blocked += seconds;
        // Patience runs out so that a full loop can never lock up.
        if (a.blocked < 2.5) continue;
        if (a.blocked > 3.2) a.blocked = 0;
      }
      a.t += a.speed * seconds;
      while (a.t >= 1) {
        a.t -= 1;
        const n = this.next(a.tile, a.to);
        if (n < 0) { a.to = this.exitFrom(a.tile, a.from); a.t = 0.5; break; }
        a.tile = n;
        a.from = a.to;
        a.to = this.exitFrom(n, a.from);
      }
      this.place(a);
    }
  }
}
