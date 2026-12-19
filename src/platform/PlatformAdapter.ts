/** Everything the game needs from its host. The game never talks to a host SDK directly. */
export interface PlatformAdapter {
  readonly name: 'playables' | 'development' | 'memory';
  /** Whether progress survives closing the game. */
  readonly persistent: boolean;

  /** The loading screen has been drawn. Must come before gameReady. */
  firstFrameReady(): void;
  /** The game can be interacted with and no loading screen is visible. */
  gameReady(): void;

  /** Resolves to null when nothing has been saved yet. Rejects when loading failed. */
  load(): Promise<string | null>;
  save(data: string): Promise<void>;

  onPause(fn: () => void): void;
  onResume(fn: () => void): void;

  isAudioEnabled(): boolean;
  onAudioEnabledChange(fn: (enabled: boolean) => void): void;

  /** Best result so far. Must match the best value kept in the save. */
  sendScore(value: number): void;
  logError(error: unknown): void;
}
