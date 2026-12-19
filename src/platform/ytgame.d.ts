/**
 * The parts of the official YouTube Playables SDK that MicroCity uses.
 * Transcribed from https://developers.google.com/youtube/gaming/playables/reference/sdk (checked 2026-12-19).
 * Do not add members that are not in that reference.
 */
declare namespace ytgame {
  const IN_PLAYABLES_ENV: boolean;
  const SDK_VERSION: string;

  namespace game {
    function firstFrameReady(): void;
    function gameReady(): void;
    function loadData(): Promise<string>;
    function saveData(data: string): Promise<void>;
  }
  namespace system {
    function getLanguage(): Promise<string>;
    function isAudioEnabled(): boolean;
    function onAudioEnabledChange(callback: (isAudioEnabled: boolean) => void): () => void;
    function onPause(callback: () => void): () => void;
    function onResume(callback: () => void): () => void;
  }
  namespace engagement {
    function sendScore(score: { value: number }): Promise<void>;
  }
  namespace health {
    function logError(): void;
    function logWarning(): void;
  }
  namespace ads {
    function requestInterstitialAd(): Promise<void>;
    function requestRewardedAd(rewardId: string): Promise<boolean>;
  }
}
