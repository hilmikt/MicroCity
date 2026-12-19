import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlatformAdapter } from '../../src/platform/PlatformAdapter.ts';
import { SaveManager, TARGET_BYTES } from '../../src/platform/SaveManager.ts';
import { DEFAULT_SETTINGS, SaveError, decodeSave, encodeSave, migrate } from '../../src/platform/saveCodec.ts';
import { City } from '../../src/sim/City.ts';
import { SAVE_VERSION, type CityState } from '../../src/sim/state.ts';
import { Bot, invariantErrors } from '../support/bot.ts';
import { days, starterCity } from './helpers.ts';

const encode = (s: CityState): string => encodeSave({ settings: DEFAULT_SETTINGS, city: s });

describe('save codec', () => {
  it('round-trips a developed city and continues identically', () => {
    const bot = new Bot({ name: 'x', tax: 0.1, everyHours: 6, upgrades: true }, 5);
    bot.run(45);
    const text = encode(bot.city.state);
    const loaded = new City(decodeSave(text).city!);
    expect(encode(loaded.state)).toBe(text);
    const twin = new City(decodeSave(text).city!);
    days(loaded, 3);
    days(twin, 3);
    expect(encode(loaded.state)).toBe(encode(twin.state));
    expect(invariantErrors(loaded)).toEqual([]);
  });
  it('keeps construction in progress', () => {
    const b = decodeSave(encode(starterCity().state)).city!.buildings.at(-1)!;
    expect([b.status, b.left]).toEqual(['building', 80]);
  });
  it('stays far below the size target for a built-up map', () => {
    const bot = new Bot({ name: 'x', tax: 0.1, everyHours: 6, upgrades: true }, 5);
    bot.run(100);
    const bytes = encode(bot.city.state).length * 2;
    expect(bytes).toBeLessThan(TARGET_BYTES);
    // The final flush while the game closes is limited to 64 KiB.
    expect(bytes).toBeLessThan(64 * 1024);
  });
  it('rejects unreadable, foreign and future saves', () => {
    for (const bad of ['', '{', 'null', '[]', '5', '{}', '{"version":1,"city":{}}', JSON.stringify({ version: SAVE_VERSION + 1 })]) {
      expect(() => decodeSave(bad), bad).toThrow(SaveError);
    }
  });
  it('repairs damaged fields instead of trusting them', () => {
    const c = starterCity();
    days(c, 2);
    const file = JSON.parse(encode(c.state));
    const s = file.city;
    s.population = -5;
    s.taxRate = 99;
    s.happiness = 'very';
    s.stage = 12;
    s.roads.push(999, -1, 'x', s.roads[0]);
    s.research = ['crop_rotation', 'crop_rotation', 'time_travel'];
    s.buildings.push({ id: 50, def: 'death_star', x: 1, y: 1 }, { ...s.buildings[1], id: 51 }, { id: 52, def: 'small_house', x: 19, y: 25 });
    s.modifiers = [{ key: 'food', value: 1e99, hours: 5 }, { key: 'nope', value: 1, hours: 5 }];
    const out = decodeSave(JSON.stringify(file)).city!;
    expect([out.population, out.taxRate, out.happiness, out.stage]).toEqual([0, 0.2, 65, 4]);
    expect(out.research).toEqual(['crop_rotation']);
    expect(out.buildings).toHaveLength(c.state.buildings.length);
    expect(out.modifiers).toHaveLength(1);
    const city = new City(out);
    days(city, 1);
    expect(invariantErrors(city)).toEqual([]);
  });
  it('runs migrations in order', () => {
    const out = migrate({ version: 0, a: 1 }, { 0: (s) => ({ ...s, b: 2 }), 1: (s) => ({ ...s, c: 3 }) }, 2);
    expect(out).toEqual({ version: 2, a: 1, b: 2, c: 3 });
    expect(() => migrate({ version: 0 }, {}, 1)).toThrow(SaveError);
  });
});

class FakePlatform implements PlatformAdapter {
  readonly name = 'memory';
  readonly persistent = true;
  saves: string[] = [];
  onLoad: () => Promise<string | null> = async () => null;
  onSave: () => Promise<void> = async () => {};
  logError = vi.fn();
  firstFrameReady(): void {}
  gameReady(): void {}
  load(): Promise<string | null> { return this.onLoad(); }
  async save(d: string): Promise<void> { await this.onSave(); this.saves.push(d); }
  onPause(): void {}
  onResume(): void {}
  isAudioEnabled(): boolean { return true; }
  onAudioEnabledChange(): void {}
  sendScore(): void {}
}

describe('SaveManager', () => {
  afterEach(() => { vi.useRealTimers(); });
  const setup = (): { p: FakePlatform; m: SaveManager } => {
    vi.useFakeTimers();
    const p = new FakePlatform();
    let n = 0;
    return { p, m: new SaveManager(p, () => ({ settings: { ...DEFAULT_SETTINGS, music: (n++ % 100) / 100 }, city: null })) };
  };

  it('never writes before a load has finished', async () => {
    const { p, m } = setup();
    m.request();
    await m.flush();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(p.saves).toHaveLength(0);
    await m.load();
    m.request();
    await vi.advanceTimersByTimeAsync(2000);
    expect(p.saves).toHaveLength(1);
  });
  it('merges bursts and spaces writes out', async () => {
    const { p, m } = setup();
    await m.load();
    for (let i = 0; i < 200; i++) { m.request(); await vi.advanceTimersByTimeAsync(50); }
    expect(p.saves.length).toBeGreaterThanOrEqual(2);
    expect(p.saves.length).toBeLessThanOrEqual(3);
  });
  it('protects an existing city when loading fails, until the player starts over', async () => {
    const { p, m } = setup();
    p.onLoad = () => Promise.reject(new Error('offline'));
    const loading = m.load();
    await vi.advanceTimersByTimeAsync(5000);
    expect((await loading).status).toBe('unavailable');
    await m.flush();
    expect(p.saves).toHaveLength(0);
    m.allowOverwrite();
    await m.flush();
    expect(p.saves).toHaveLength(1);
  });
  it('reports corrupt data and does not overwrite it', async () => {
    const { p, m } = setup();
    p.onLoad = async () => 'garbage';
    expect((await m.load()).status).toBe('corrupt');
    await m.flush();
    expect(p.saves).toHaveLength(0);
  });
  it('retries after a failed write', async () => {
    const { p, m } = setup();
    await m.load();
    let fail = true;
    p.onSave = () => (fail ? Promise.reject(new Error('busy')) : Promise.resolve());
    const seen: string[] = [];
    m.onStatus = (s) => seen.push(s);
    await m.flush();
    fail = false;
    await vi.advanceTimersByTimeAsync(6000);
    expect(p.saves).toHaveLength(1);
    expect(seen).toEqual(['saving', 'failed', 'saving', 'saved']);
  });
  it('never overlaps writes when flushed repeatedly', async () => {
    const { p, m } = setup();
    await m.load();
    let active = 0;
    let peak = 0;
    p.onSave = async () => { peak = Math.max(peak, ++active); await new Promise((r) => setTimeout(r, 300)); active--; };
    const all = Promise.all([m.flush(), m.flush(), m.flush()]);
    await vi.advanceTimersByTimeAsync(3000);
    await all;
    expect(peak).toBe(1);
    expect(p.saves.length).toBeGreaterThanOrEqual(2);
  });
});
