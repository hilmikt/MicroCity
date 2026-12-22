import { DevelopmentSaveAdapter, MemoryAdapter } from './DevelopmentAdapter.ts';
import type { PlatformAdapter } from './PlatformAdapter.ts';
import { PlayablesAdapter, inPlayables } from './PlayablesAdapter.ts';

export function createPlatform(): PlatformAdapter {
  if (inPlayables()) return new PlayablesAdapter();
  // `__STANDALONE__` is a build-time constant, so the localStorage adapter is dropped from Playables bundles.
  // Where storage is blocked the game still runs, and says that progress is not kept.
  return __STANDALONE__ && DevelopmentSaveAdapter.available() ? new DevelopmentSaveAdapter() : new MemoryAdapter();
}
export type { PlatformAdapter };
