import { DevelopmentSaveAdapter, MemoryAdapter } from './DevelopmentAdapter.ts';
import type { PlatformAdapter } from './PlatformAdapter.ts';
import { PlayablesAdapter, inPlayables } from './PlayablesAdapter.ts';

export function createPlatform(): PlatformAdapter {
  if (inPlayables()) return new PlayablesAdapter();
  // `__STANDALONE__` is a build-time constant, so the localStorage adapter is dropped from Playables bundles.
  return __STANDALONE__ ? new DevelopmentSaveAdapter() : new MemoryAdapter();
}
export type { PlatformAdapter };
