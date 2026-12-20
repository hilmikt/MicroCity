import type { PlatformAdapter } from './PlatformAdapter.ts';
import { emptyProfile } from '../meta/profile.ts';
import { DEFAULT_SETTINGS, decodeSave, encodeSave, salvageProfile, type SaveFile } from './saveCodec.ts';

/** Official limit for ytgame.game.saveData. */
export const PLATFORM_LIMIT_BYTES = 3 * 1024 * 1024;
/** YouTube recommends staying below this. */
export const TARGET_BYTES = 500 * 1024;

export type LoadResult =
  | { status: 'ok'; file: SaveFile }
  | { status: 'empty'; file: SaveFile }
  /** The host could not deliver the save. Worth trying again. */
  | { status: 'unavailable'; file: SaveFile }
  /** Data arrived but cannot be used. */
  | { status: 'corrupt'; file: SaveFile };

export interface SaveTimers {
  now: () => number;
  set: (fn: () => void, ms: number) => unknown;
  clear: (handle: unknown) => void;
}
const realTimers: SaveTimers = {
  now: () => Date.now(),
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

const MIN_INTERVAL_MS = 5000;
const DEBOUNCE_MS = 1200;
const LOAD_ATTEMPTS = 3;

/**
 * Coordinates saving. Writes are debounced, never overlap, retry after a
 * failure, and cannot start until the existing save was loaded (or the player
 * chose to start over), so a failed load can never wipe a city.
 */
export class SaveManager {
  private readonly platform: PlatformAdapter;
  private readonly snapshot: () => SaveFile;
  private readonly timers: SaveTimers;
  private unlocked = false;
  private dirty = false;
  private writing: Promise<void> | null = null;
  private timer: unknown = null;
  private lastWrite = -Infinity;
  private failures = 0;
  private lastData: string | null = null;
  onStatus: (status: 'saving' | 'saved' | 'failed') => void = () => {};

  constructor(platform: PlatformAdapter, snapshot: () => SaveFile, timers: SaveTimers = realTimers) {
    this.platform = platform;
    this.snapshot = snapshot;
    this.timers = timers;
  }

  async load(): Promise<LoadResult> {
    const blank: SaveFile = { settings: { ...DEFAULT_SETTINGS }, city: null, profile: emptyProfile() };
    let text: string | null = null;
    for (let attempt = 1; ; attempt++) {
      try { text = await this.platform.load(); break; } catch (e) {
        if (attempt < LOAD_ATTEMPTS) { await new Promise<void>((r) => { this.timers.set(r, 400 * attempt); }); continue; }
        this.platform.logError(e);
        return { status: 'unavailable', file: blank };
      }
    }
    if (text === null) { this.unlocked = true; this.lastData = encodeSave(blank); return { status: 'empty', file: blank }; }
    try {
      const file = decodeSave(text);
      this.unlocked = true;
      this.lastData = text;
      return { status: 'ok', file };
    } catch (e) {
      this.platform.logError(e);
      // The city is lost, but medals and legacy may still be readable.
      return { status: 'corrupt', file: { ...blank, profile: salvageProfile(text) } };
    }
  }

  /** True while an existing save could not be read and must not be replaced. */
  get locked(): boolean { return !this.unlocked; }

  /** The player explicitly started a new city, so the old save may be replaced. */
  allowOverwrite(): void { this.unlocked = true; }

  /** Ask for a save soon. Cheap to call often. */
  request(): void {
    if (!this.unlocked) return;
    this.dirty = true;
    if (this.timer !== null || this.writing) return;
    const wait = Math.max(DEBOUNCE_MS, this.lastWrite + MIN_INTERVAL_MS - this.timers.now());
    this.timer = this.timers.set(() => { this.timer = null; void this.write(); }, wait);
  }

  /** Save right away: the host is pausing or closing the game. */
  async flush(): Promise<void> {
    if (!this.unlocked) return;
    if (this.timer !== null) { this.timers.clear(this.timer); this.timer = null; }
    this.dirty = true;
    if (this.writing) await this.writing;
    if (this.dirty) await this.write();
  }

  private write(): Promise<void> {
    this.dirty = false;
    this.writing = this.writeNow().finally(() => {
      this.writing = null;
      if (this.dirty) this.request();
    });
    return this.writing;
  }

  private async writeNow(): Promise<void> {
    try {
      const data = encodeSave(this.snapshot());
      if (data === this.lastData) return;
      // The SDK measures the UTF-16 string; two bytes per unit is the safe upper bound.
      if (data.length * 2 > PLATFORM_LIMIT_BYTES) throw new Error(`Save is too large: ${data.length} characters`);
      this.onStatus('saving');
      await this.platform.save(data);
      this.lastData = data;
      this.lastWrite = this.timers.now();
      this.failures = 0;
      this.onStatus('saved');
    } catch (e) {
      this.failures++;
      this.lastWrite = this.timers.now();
      this.platform.logError(e);
      this.onStatus('failed');
      if (this.failures <= 5) {
        const wait = MIN_INTERVAL_MS * 2 ** (this.failures - 1);
        if (this.timer === null) this.timer = this.timers.set(() => { this.timer = null; void this.write(); }, wait);
      }
    }
  }
}
