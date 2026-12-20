# Test report

Version 1.0.0, tested on 20 December 2026 on Windows 10 with an Intel HD 620 integrated GPU. The browser was Chromium, run by Playwright.

## Results

| Check | Result |
| --- | --- |
| Type check | Clean |
| Unit tests (Vitest) | 78 of 78 pass |
| Browser tests (Playwright) | 45 of 45 pass |
| Playables bundle rules | Pass, with two notes about recommended file size |

Run all of it again with `npm run verify`.

## What the browser tests cover

They run against production builds, not the development server. Every test also fails on a page error, a console error or a request to another host.

- **Desktop (1280x800) and phone (390x844, touch):** a full first session with the guided start, construction, roads, time controls, saving and coming back. Also upgrades, shutdown, demolition, taxes, loans, research, land, events, stage changes, debt, day length, settings and damaged saves.
- **Layout:** 12 screen sizes from 240x853 to 1920x1080 and 1600x450. Each panel and the menu, pause, settings, help and new city windows are checked for controls that are off screen, too small, covered or cut off. Rotation is tested too. Event, stage and debt windows were checked by eye.
- **Playables:** the bundle runs in the strict content security policy with a stand-in for the YouTube SDK. Covers startup order, cloud saves, score, host pause, failed loads and an empty viewport.

## Performance

The production build with a Metropolis of about 8,600 people at 4x speed while the camera moves:

| Screen | Average | 95% of frames within | Game work per frame (median) |
| --- | --- | --- | --- |
| 1280x720 | 60 fps | 19 ms | 2.2 ms |
| 390x844, pixel ratio 2 | 60 fps | 19 ms | 1.9 ms |
| 390x844, pixel ratio 3, CPU slowed 6 times | 60 fps | 26 ms | 12.0 ms |

The script heap stayed near 21 MB. Loading took 1.2 to 1.5 seconds from a local server.

## Balance

Automatic players play whole games through the same rules as a person (`npm run balance`).

- Sensible play reaches Town on day 2, City between days 34 and 55 and Metropolis between days 80 and 128.
- The final goal of 25,000 citizens was reached on days 147, 172 and 189 in three of four long games. The fourth stopped at 22,788 because that player ran out of lots it was willing to clear.
- Building only one kind of thing never leaves the first stage, and no run ended in a state that could not be played on.

## Problems found and fixed during testing

- The Continue button could be missing after a quick reload, because an unneeded save ran at startup.
- Status bar text was cut off on narrow phones and tablets, and controls overlapped on short landscape screens.
- Windows left the controls behind them reachable by keyboard.
- Some button colors were below the contrast target.
- The demo city behind the menu had a building standing in water.
- On slow devices the lower quality mode drew the map at twice its size, so most of it was off screen.
- The game gave no advice about rebuilding denser homes, which the last goal depends on.

## Not tested

- Inside YouTube. This needs access to the Playables developer portal.
- On a physical phone or tablet, and in Safari or Firefox.
- With people who have never seen the game.
- Sound was checked by code and state only, not by listening.
