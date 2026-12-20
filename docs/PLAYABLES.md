# YouTube Playables: integration and publishing

Checked against the [official documentation](https://developers.google.com/youtube/gaming/playables) on 19 December 2026.

## How the game connects to YouTube

| Platform feature | Where | Behavior |
| --- | --- | --- |
| SDK script | `vite.config.ts` | Loaded before any game code, only in the Playables bundle |
| `firstFrameReady` | `src/main.ts` | Sent once the loading screen has been painted |
| `gameReady` | `src/main.ts` | Sent when the menu can be used and the loading screen is gone |
| `loadData` / `saveData` | `src/platform/SaveManager.ts` | See "Cloud saves" |
| `onPause` / `onResume` | `src/app/Game.ts` | Stops the loop, drawing, sound, timers and input. Saves first |
| `isAudioEnabled` / `onAudioEnabledChange` | `src/audio/AudioEngine.ts` | Sound follows YouTube's own switch |
| `sendScore` | `src/app/Game.ts` | Highest population reached, always equal to the value in the save |
| `logError` | `src/main.ts`, `PlayablesAdapter.ts` | Uncaught errors are reported to YouTube's health log |
| Ads | `src/platform/ads/` | Switched off. See [ADVERTISING.md](ADVERTISING.md) |

All of this sits behind `PlatformAdapter`. Outside YouTube, the development build uses `DevelopmentSaveAdapter` (browser storage). A Playables bundle opened outside YouTube uses `MemoryAdapter`, which keeps progress only while the page is open and says so in the menu.

## Cloud saves

- The save is JSON with a version number. A large city takes about 25 KB. The platform limit is 3 MiB and YouTube recommends less than 500 KiB.
- Every field is checked when loading. Unknown buildings or impossible values make the save invalid instead of breaking the game.
- The save also holds the current challenge and the player's medals. If one of them is damaged, the city is still loaded, and the medals survive a damaged city.
- Old versions are upgraded step by step through `MIGRATIONS` in `saveCodec.ts`.
- Writes are grouped, never overlap and are retried after an error. The game saves after every important action, every 30 seconds, when the menu opens and when YouTube pauses it.
- If loading fails, the player can try again. Nothing is written until the old save was loaded or the player starts a new city, so an outage cannot erase progress.

## Certification checklist

"Tested" means an automated test in this repository covers it, using a stand-in for the SDK. Nothing here has been run inside YouTube yet.

| Requirement | Status |
| --- | --- |
| Bundle under 30 MiB, files under 30 MiB, allowed file names, relative paths | Checked by `npm run check:bundle` |
| Runs under the Playables content security policy and sandbox | Tested |
| No external requests, browser storage or Page Visibility API | Tested and checked |
| Correct order of `firstFrameReady`, `loadData`, `gameReady` | Tested |
| Full stop on `onPause`, continues only on `onResume` | Tested |
| Cloud save and restore, no overwrite after a failed load | Tested |
| Score equals the best value in the save | Tested |
| Aspect ratios from 9:32 to 32:9, resizing, empty viewport at start | Tested |
| Touch and mouse for every action, targets at least 47 px high | Tested |
| No external links, sharing, login, quit button or master mute | Reviewed |
| Tells the player when all content is finished | Implemented |
| Loading in under five seconds | Tested on a local server. Has to be confirmed on a real phone |
| Text contrast of at least 4.5:1 | Calculated for the 20 main color pairs. The lowest is 4.7:1 |

Two files are larger than the recommended 512 KiB: the script (mostly the Phaser engine) and the main sprite atlas. This is a recommendation, not a requirement.

All controls are at least 47 px high. Because six toolbar buttons share one row on phones, some controls are only 44 px wide there, and as little as 34 px on screens between 300 and 330 px. YouTube recommends 48 px.

## Publishing steps

These need the owner of the YouTube channel.

1. Ask for access with the [interest form](https://docs.google.com/forms/d/e/1FAIpQLSdvdQ0lgIq2369aemj1O6w8R8FwGn9O5ARRGODDDUbVINCRJQ/viewform). Publishing is by invitation.
2. Run `npm run package`. It writes `release/microcity-<version>.zip`.
3. Open the [developer portal](https://www.youtube.com/playables_portal), create the game and upload the ZIP.
4. Fill in the details: title MicroCity, description, category and thumbnails for each aspect ratio. Thumbnails must not contain logos.
5. Test the preview on a phone with the QR code and run the [Test Suite](https://developers.google.com/youtube/gaming/playables/test_suite).
6. Complete the IARC age rating questionnaire. MicroCity has no violence, gambling, chat or purchases.
7. Submit for review and publish.
