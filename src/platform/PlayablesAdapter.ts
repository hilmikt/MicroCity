import type { PlatformAdapter } from './PlatformAdapter.ts';

export const inPlayables = (): boolean => typeof ytgame !== 'undefined' && ytgame.IN_PLAYABLES_ENV === true;

/** Production adapter, backed only by the official YouTube Playables SDK. */
export class PlayablesAdapter implements PlatformAdapter {
  readonly name = 'playables';
  readonly persistent = true;

  firstFrameReady(): void { ytgame.game.firstFrameReady(); }
  gameReady(): void { ytgame.game.gameReady(); }

  async load(): Promise<string | null> {
    const data = await ytgame.game.loadData();
    return data ? data : null;
  }
  async save(data: string): Promise<void> { await ytgame.game.saveData(data); }

  onPause(fn: () => void): void { ytgame.system.onPause(fn); }
  onResume(fn: () => void): void { ytgame.system.onResume(fn); }

  isAudioEnabled(): boolean { return ytgame.system.isAudioEnabled(); }
  onAudioEnabledChange(fn: (enabled: boolean) => void): void { ytgame.system.onAudioEnabledChange(fn); }

  sendScore(value: number): void {
    if (!Number.isSafeInteger(value) || value <= 0) return;
    ytgame.engagement.sendScore({ value }).catch((e: unknown) => this.logError(e));
  }
  logError(error: unknown): void {
    console.error(error);
    ytgame.health.logError();
  }
}
