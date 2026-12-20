/** Colour ramps from shadow to highlight. Every pixel of artwork comes from one of these. */
export type Ramp = readonly number[];
const ramp = (s: string): Ramp => s.split(' ').map((h) => parseInt(h, 16));

export const R = {
  grass: ramp('2c5d45 3a7549 4c8c4c 62a352 7db85b 9ccb6c'),
  meadow: ramp('47692f 5f8438 7a9c41 98b34d b6c75f d2da7c'),
  leaf: ramp('1b3d3a 245241 316b45 42854a 5e9f50 84ba5e'),
  pine: ramp('162f38 1d423f 285845 37704a 4e8a52 6fa562'),
  autumn: ramp('6b3029 8f4530 b5623a d58546 eaa859 f6cd7b'),
  blossom: ramp('7a3d63 a1557c c77799 e29db4 f2c1cd fbe2e4'),
  soil: ramp('3b2a30 543a37 70503f 8c684b a8825b c39d70'),
  sand: ramp('8d6f58 ab8c69 c8aa7d dfc594 efdcae faefcd'),
  rock: ramp('3a3c4e 515468 6d7184 8b909f a9aeb8 c9ccd0'),
  wood: ramp('3d2a30 583a38 785041 996a4d ba8a60 d8ac7c'),
  brick: ramp('47253a 682f3c 8c4041 ae5649 c97259 de9474'),
  cream: ramp('66566a 907d80 b9a596 d9c6ab eedfc3 fbf3dd'),
  white: ramp('565c78 7d859f a7b0c3 cbd4de e6ecef ffffff'),
  blue: ramp('1d2c55 294372 396091 5082ae 74a6c7 a2cadd'),
  red: ramp('4b1f38 742b3c a13c40 c7574a df7a58 f1a274'),
  teal: ramp('15404c 1e5960 2f7775 479588 6db49d 9dd3b8'),
  slate: ramp('22253b 333953 4a526d 66708a 8893a9 afbaca'),
  concrete: ramp('474860 64667c 838699 a3a6b2 c2c5ca dfe0de'),
  asphalt: ramp('292b3d 35384c 43475b 52576b 646a7d 7c8294'),
  glass: ramp('1a3052 25486f 36668d 528eaf 82b8cb c2e4e6'),
  gold: ramp('6a4130 95632f bd8a38 deb24a f2d46c fdf0a6'),
  purple: ramp('2f2350 4a3470 694c91 8a6bae ac91c9 d0bce0'),
  orange: ramp('5c2b33 87402f b65c33 db803e f0a552 fbcd7d'),
  green: ramp('1c4440 26604b 388056 559f5f 7dbc6d abd68a'),
  pink: ramp('5d2f5a 86456f b06184 d08499 e6abb2 f6d3cf'),
  metal: ramp('303650 47506b 64708a 8793a7 aebac6 dbe3e6'),
  water: ramp('1c3c6c 23518a 2d6ca6 4190bf 68b5d1 a8dde3'),
  red2: ramp('5a1f2f 8a2b35 b83c3a d9594a ee8066 f9b08d'),
  dune: ramp('94643f b07f4f c99a62 d9b077 e6c48d f3dcae'),
  mesa: ramp('4f2730 733634 9c4a37 bd6542 d98a5a efb684'),
  lagoon: ramp('1a5877 1c7590 2596a6 47b9b6 7dd6c5 c3f1dd'),
  ice: ramp('2c4b76 3a6797 5489b2 80afcc b2d5e3 e0f2f6'),
  skin: ramp('6b4038 8f5a48 b67d5f d6a07b ebc29c f8dfc0'),
} as const;
export type RampName = keyof typeof R;

/**
 * The colours of the seasons. The game repaints the finished artwork at run time:
 * because every pixel comes from a ramp, swapping exact colours is enough.
 */
export const SNOW = ramp('7c8db3 9fb1cf c0d1e5 dbe7f2 eef5fa ffffff');
export const SKINS: Record<string, readonly (readonly [Ramp, Ramp])[]> = {
  autumn: [
    [R.leaf, ramp('4a2b33 713a30 a04f2f c9733a e39b4b f5c668')],
    [R.grass, ramp('3f5640 58703f 768745 939a4c b1ad59 cdc470')],
    [R.meadow, ramp('5e5a2f 7c7034 998a3d b5a24a cfbb61 e4d582')],
    [R.blossom, ramp('6b3029 8f4530 b5623a d58546 eaa859 f6cd7b')],
  ],
  snow: [
    [R.leaf, ramp('1d3f44 2d5a55 55827f a5c1cc d8e6ef ffffff')],
    [R.pine, ramp('17323d 23474a 3f6d68 86abb4 cfe0ea ffffff')],
    [R.autumn, ramp('5b3a3a 7a5044 9a7663 c3cdd8 e2ebf2 ffffff')],
    [R.blossom, ramp('5b4a5c 7f6e82 a9a3b8 ccd3e0 e6edf4 ffffff')],
    [R.grass, SNOW], [R.meadow, SNOW],
  ],
};

/** Night light colours. */
export const LIT = [0xffe49a, 0xffd27a, 0xfff0bd, 0xffc268] as const;
export const OUTLINE = 0x1d1a30;

export const mix = (a: number, b: number, t: number): number => {
  const f = (s: number): number => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s;
  return f(16) | f(8) | f(0);
};
