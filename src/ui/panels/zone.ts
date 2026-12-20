import { MAP_SIZE, zoneIdAt, tileX, tileY } from '../../data/world.ts';
import type { Terrain, ZoneDef } from '../../data/types.ts';
import type { City } from '../../sim/City.ts';
import { button, h, icon, price } from '../dom.ts';
import type { Panel, Ui } from '../Ui.ts';

export function zonePanel(ui: Ui, id: number): Panel {
  const city = ui.game.city as City;
  const z = city.map.zones[id] as ZoneDef;
  const land = { grass: 0, forest: 0, rock: 0, water: 0 };
  for (let t = 0; t < MAP_SIZE * MAP_SIZE; t++) if (zoneIdAt(tileX(t), tileY(t)) === id) land[city.map.terrain[t] as Terrain]++;
  return {
    id: 'zone', title: z.name, icon: 'land',
    alive: () => !city.state.zones.includes(id),
    key: () => `${city.canUnlockZone(id).ok}|${city.state.treasury >= z.cost}`,
    render: () => {
      const can = city.canUnlockZone(id);
      return [
        h('p', {}, z.blurb),
        h('div', { class: 'stats' }, ([['park', 'Open ground', land.grass], ['park', 'Forest', land.forest], ['build', 'Rock', land.rock], ['water', 'Water', land.water]] as const)
          .filter(([, , n]) => n > 0).map(([pic, label, n]) => h('div', { class: 'stat' }, icon(pic, 1), h('span', {}, label), h('b', {}, `${n} tiles`)))),
        land.forest + land.rock > 0 ? h('p', { class: 'note' }, 'Trees cost $60 and rocks $180 to clear when you build on them.') : null,
        land.water > 2 ? h('p', { class: 'note' }, 'Only roads can cross water. They become bridges.') : null,
        can.ok
          ? button(`Buy this land for ${price(z.cost)}`, () => { if (ui.game.attempt(city.unlockZone(id))) ui.close(); }, { icon: 'land', class: 'green wide', disabled: city.state.treasury < z.cost, id: 'buy-land' })
          : h('p', { class: 'note lock' }, icon('lock'), h('span', {}, can.reason)),
      ];
    },
  };
}
