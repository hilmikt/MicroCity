# Test report

Version 1.3.0, tested on 20 December 2026 on Windows 10 with an Intel HD 620 integrated GPU. The browser was Chromium, run by Playwright.

## Results

| Check | Result |
| --- | --- |
| Type check | Clean |
| Unit tests (Vitest) | 134 of 134 pass |
| Browser tests (Playwright) | 69 of 69 pass |
| Playables bundle rules | Pass, with two notes about recommended file size |

The browser tests were run in parts because the test computer was short of memory. Run all of it again with `npm run verify`.

## What the browser tests cover

They run against production builds, not the development server. Every test also fails on a page error, a console error or a request to another host.

- **Desktop (1280x800) and phone (390x844, touch):** a full first session with the guided start, construction, roads, time controls, saving and coming back. Also upgrades, shutdown, demolition, taxes, loans, research, land, events, stage changes, debt, day length, settings and damaged saves.
- **1.1:** citizen requests, the lost cat, the combo collection, weather and seasons.
- **1.2:** founding a city on each map, bridges and landmarks built phase by phase.
- **1.3:** starting, winning, leaving and continuing a daily challenge, the player's own city staying untouched, medals, the legacy and New City+.
- **Layout:** 12 screen sizes from 240x853 to 1920x1080 and 1600x450. Panels and windows are checked for controls that are off screen, too small, covered or cut off. Rotation is tested too. Event, stage and debt windows were checked by eye in 1.0.
- **Playables:** the bundle runs in the strict content security policy with a stand-in for the YouTube SDK. Covers startup order, cloud saves, score, host pause, failed loads and an empty viewport.

## Performance

The production build with a Metropolis of about 8,600 people at 4x speed while the camera moves:

| Screen | Average | 95% of frames within | Game work per frame (median) |
| --- | --- | --- | --- |
| 1280x720 | 60 fps | 20 ms | 2.6 ms |
| 390x844, pixel ratio 2 | 60 fps | 19 ms | 2.5 ms |
| 390x844, pixel ratio 3, CPU slowed 6 times | 55 to 59 fps | 28 ms | 11.5 to 14.5 ms |

The script heap stayed near 22 MB. Loading took about 1.5 to 1.9 seconds from a local server.

## Balance

Automatic players play whole games through the same rules as a person (`npm run balance` and the unit tests).

- The last goal, 25,000 citizens, is reached on all five maps within 230 days.
- Every daily challenge is won with every bonus of the day. All but one are won in time for at least two stars in the test run. "Good Neighbours" depends on combos, which the automatic player only finds by chance.
- With other random seeds a few runs take longer. They still win, because a challenge cannot be lost.

## Problems found and fixed during testing

**1.1 to 1.3**

- Some areas for sale had almost no land: one in the valley since 1.0, and one each on the delta and snow maps.
- Tapping the lost cat could miss it.
- The build panel scrolled sideways on 240 pixel wide screens.
- A city of 100 days with a challenge next to it was larger than the 64 KB that YouTube guarantees for the last save. Saves are smaller now.
- The game wrote an unneeded save before it was ready.
- A challenge could not be continued after its week was over.
- Medals were lost together with a city that could not be read.

**1.0**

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
