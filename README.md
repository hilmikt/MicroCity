# MicroCity

MicroCity is an isometric pixel-art city builder made for YouTube Playables. You start with a Town Hall, a short road and $10,000, and grow a Settlement into a Metropolis of 25,000 people.

**[Play it in your browser](https://hilmikt.github.io/MicroCity/)**

![A growing town in MicroCity](docs/screenshots/town.png)

| Metropolis at night | On a phone |
| --- | --- |
| ![A large city at night](docs/screenshots/night.png) | ![The game in portrait on a phone](docs/screenshots/phone.png) |

## Play it locally

You need [Node.js](https://nodejs.org) 22.18 or newer.

```bash
git clone https://github.com/hilmikt/MicroCity.git
cd MicroCity
npm install
npm run dev
```

Open the address that Vite prints, usually http://localhost:5173. Progress is saved in the browser while developing.

## How to play

- **Build** homes, farms, shops, industry, services and parks. Every building needs a road that leads to the Town Hall.
- **Keep people happy** with food, water, electricity, jobs, healthcare, recreation and clean streets. Happy cities grow.
- **Earn money** from taxes, shops and factories. Prices fall when you produce more than the city can use.
- **Expand** by buying land, researching technology and completing missions.
- **Recover** from trouble. A city in debt gets help and never ends in a sudden game over.
- **Come back** for the daily challenge. Stars and finished cities earn medals, and medals buy bonuses for every new city.

| | Mouse and keyboard | Touch |
| --- | --- | --- |
| Move the map | Drag, arrow keys or WASD | Drag |
| Zoom | Wheel, `+` and `-` | Pinch |
| Place a building | Click a tile | Tap a tile, then **Build** |
| Lay roads | Drag | Drag with one finger, move the map with two |
| Speed | `1` `2` `3`, `Space` stops time | Speed buttons |
| Other | `B` build, `R` turn, `Esc` back or pause | Toolbar |

## What is in the game

- Five maps (valley, delta, island, desert and snow), each 20x20 tiles with 16 land zones and its own strengths
- 35 buildings with three levels each and 6 landmarks that are built in phases
- Bridges, construction time, upgrades, shutdown and demolition
- An economy with taxes, customers, goods and food prices, upkeep, loans and debt recovery
- 4 city stages, 16 technologies, 30 missions, 18 achievements and 8 events with decisions
- 16 building combos, requests from citizens, weather and seasons
- A daily challenge from 16 sets of rules and 7 bonuses. The last seven days stay open, so missing a day costs nothing
- A legacy of 7 permanent bonuses for new cities
- Day and night, traffic, pedestrians, farm workers, boats, smoke, fireworks and generated music
- A guided start, automatic saving and layouts for every screen from narrow phones to ultrawide

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm test` | Unit tests |
| `npm run test:e2e` | Builds the game and plays it in a real browser. Run `npx playwright install chromium` once first |
| `npm run build` | Playables bundle in `dist/` |
| `npm run build:standalone` | Version for any web server in `dist-standalone/` |
| `npm run check:bundle` | Checks `dist/` against the Playables bundle rules |
| `npm run package` | Builds, checks and writes the YouTube Playables ZIP to `release/` |
| `npm run package:web` | Writes the ZIP for itch.io and other web game sites to `release/` |
| `npm run verify` | Everything above that can fail, in one go |
| `npm run art` | Draws all graphics again (about 90 seconds) |
| `npm run balance` | Automatic players run whole games and print the results |

## How the code is organized

```
src/
  data/       Buildings, stages, research, missions, events, maps and challenges. Pure data
  sim/        The city simulation. No graphics, no browser, fixed time steps
  meta/       Daily calendar, medals and legacy: everything that outlives a city
  render/     Phaser scene: camera, depth order, traffic, light, pointer input
  ui/         Interface in plain HTML and CSS
  audio/      Music and sound effects, generated with Web Audio
  platform/   YouTube SDK, saving and advertising behind small interfaces
  app/        Connects everything
tools/        Art generator, bundle checks, packaging, balance runs
tests/        Unit tests (Vitest) and browser tests (Playwright)
```

Some decisions worth knowing:

- **The simulation is independent.** `City` runs in fixed steps of 3 game minutes and only changes through methods that return either success or a reason. Tests and balance runs use the same class as the game.
- **Depth order is exact.** Sorting isometric buildings by a single number fails when footprints differ in size. `render/depth.ts` compares footprints in pairs and sorts them topologically.
- **All art is generated.** `tools/art` contains a small voxel renderer with one light direction and one palette. It writes the atlases in `public/assets`, so every building shares the same perspective and scale.
- **The platform is replaceable.** The game only knows `PlatformAdapter`. Development storage is removed from the Playables bundle at build time.

To add a building, add an entry to `src/data/buildings.ts`, draw it in `tools/art`, then run `npm run art` and `npm test`. A test fails if a picture is missing.

## More documentation

- [Playables integration, certification checklist and publishing](docs/PLAYABLES.md)
- [Advertising rules and the prepared rewarded-ad code](docs/ADVERTISING.md)
- [Test report](docs/QA.md)
- [itch.io page kit: cover, logo, screenshots and page text](marketing/itch/README.md)

## Third-party software

| Package | Use | License |
| --- | --- | --- |
| [Phaser](https://phaser.io) 3.90 | Rendering | MIT |
| [Jersey 20](https://github.com/scfried/soft-type-jersey) through Fontsource | Font | SIL Open Font License 1.1 |

Vite, TypeScript, Vitest and Playwright are used for development only. Graphics, music and sound effects were made for this project.
