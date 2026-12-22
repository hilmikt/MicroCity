import type { PlatformAdapter } from './PlatformAdapter.ts';

/** Shared behaviour for running outside YouTube. */
class LocalHost {
  private pause: (() => void)[] = [];
  private resume: (() => void)[] = [];
  private audio: ((enabled: boolean) => void)[] = [];
  private audioEnabled = true;

  firstFrameReady(): void { /* no host to tell */ }
  gameReady(): void { /* no host to tell */ }
  onPause(fn: () => void): void { this.pause.push(fn); }
  onResume(fn: () => void): void { this.resume.push(fn); }
  isAudioEnabled(): boolean { return this.audioEnabled; }
  onAudioEnabledChange(fn: (enabled: boolean) => void): void { this.audio.push(fn); }
  sendScore(): void { /* no leaderboard */ }
  logError(error: unknown): void { console.error(error); }

  /** Lets tests and developers trigger host signals by hand. */
  simulate(signal: 'pause' | 'resume' | 'mute' | 'unmute'): void {
    if (signal === 'pause') this.pause.forEach((f) => f());
    else if (signal === 'resume') this.resume.forEach((f) => f());
    else { this.audioEnabled = signal === 'unmute'; this.audio.forEach((f) => f(this.audioEnabled)); }
  }
}

const KEY = 'microcity.dev.save';

/**
 * Browser storage for standalone builds (development, GitHub Pages, itch.io).
 * Left out of the Playables bundle, where the SDK's cloud save is the only permitted storage.
 */
export class DevelopmentSaveAdapter extends LocalHost implements PlatformAdapter {
  /** False where the browser blocks storage, as some do for games in a frame on another site. */
  static available(): boolean {
    try {
      localStorage.setItem(`${KEY}.probe`, '1');
      localStorage.removeItem(`${KEY}.probe`);
      return true;
    } catch {
      return false;
    }
  }
  readonly name = 'development';
  readonly persistent = true;
  async load(): Promise<string | null> { return localStorage.getItem(KEY); }
  async save(data: string): Promise<void> { localStorage.setItem(KEY, data); }
}

/** A Playables bundle opened outside YouTube: playable, but nothing is kept. */
export class MemoryAdapter extends LocalHost implements PlatformAdapter {
  readonly name = 'memory';
  readonly persistent = false;
  private data: string | null = null;
  async load(): Promise<string | null> { return this.data; }
  async save(data: string): Promise<void> { this.data = data; }
}
