/** Hand-drawn 12 x 12 interface icons. A dark outline is added automatically, giving 14 x 14. */

const COLOURS: Record<string, number> = {
  y: 0xf2d46c, Y: 0xbd8a38, w: 0xffffff, W: 0xcbd4de, s: 0x8893a9, S: 0x4a526d, k: 0x292b3d,
  r: 0xdf7a58, R: 0xa13c40, b: 0x74a6c7, B: 0x396091, c: 0xc2e4e6, n: 0x7db85b, N: 0x3a7549,
  o: 0xf0a552, O: 0xb65c33, t: 0xba8a60, T: 0x785041, p: 0xac91c9, P: 0x694c91, f: 0xebc29c,
};

export const ICONS: Record<string, string> = {
  coin: '....yyyy..../..yywwwwyy../.yywyyyyyYy./.ywyyYYyyYy./yywyYyyyyyYy/yywyyYYyyyYy/yywyyyyYyyYy/yywyyYYyyyYy/.ywyyyyyyYy./.yyyyyyyYYy./..yyYYYYyy../....yyyy....',
  people: '...fff....../..fffff...../..fffff.ff../...fff.ffff./..bbbbb.ff../.bbbbbbb.rr./bbbbbbbbrrrr/bbbbbbbbrrrr/bBbbbbBbrrrr/..bbbbb.rrr./..BB.BB.R.R./..BB.BB.R.R.',
  happy: '...yyyyyy.../..ywwyyyyy../.ywyyyyyyYy./yyykyyyykyYy/yyykyyyykyYy/yyyyyyyyyyYy/yykyyyyyykYy/yykkyyyykkYy/yyykkkkkkyYy/.yyykkkkyYy./..yyyyyyYY../...yyyyyy...',
  sad: '...oooooo.../..oowooooo../.owooooooOo./ooookoookoOo/ooookoookoOo/ooooooooooOo/ooooooooooOo/oooookkkooOo/ooookoookoOo/.ookooooOOo./..ooooooOO../...oooooo...',
  food: '.......nN.../.....NnN..../...rrNrrr.../..rwrrrrrr../.rwrrrrrrrr./.rwrrrrrrRr./.rrrrrrrrRr./.rrrrrrrrRr./.rrrrrrrRRr./..rrrrrrRr../...rrrRRr.../............',
  water: '.....bb...../.....bb...../....bbbb..../....bbbb..../...bcbbbb.../..bcbbbbbb../..bcbbbbBb../.bcbbbbbbBb./.bcbbbbbbBb./.bbbbbbbBBb./..bbbbBBBb../....bbbb....',
  power: '......yyy.../.....yyy..../....yyy...../...yyyy...../..yyyyyyy.../....yyyyy.../....yyy...../...yyy....../..yyY......./..yY......../.yY........./............',
  sun: '.....yy...../..y..yy..y../...y....y.../....yyyy..../...yywyyy.../yy.ywyyyY.yy/yy.yyyyyY.yy/...yyyyYY.../....yYYY..../...y....y.../..y..yy..y../.....yy.....',
  moon: '....www...../..wwww....../.wwwW......./.wwW......../wwwW......../wwwW......../wwwwW......./wwwwWW....w./.wwwwwWWwww./.wwwwwwwwW../..wwwwwwW.../....WWW.....',
  play: '............/..ww......../..wwww....../..wwwwww..../..wwwwwwww../..wwwwwwwww./..wwwwwwWWW./..wwwwWWWW../..wwWWWW..../..WWWW....../..WW......../............',
  pause: '............/..www..www../..www..www../..www..www../..www..www../..www..www../..wwW..wwW../..wwW..wwW../..wwW..wwW../..WWW..WWW../..WWW..WWW../............',
  build: '..ssssss..../.ssssssss.../.sSSSSSsss../.S....tt.ss../......tt..../......tt..../.....tTt..../.....tt...../.....tt...../....tTt...../....tt....../....TT......',
  road: '....SSSS..../....SyyS..../...SSyySS.../...SSyySS.../...SSSSSS.../..SSSSSSSS../..SSSyySSS../..SSSyySSS../.SSSSyySSSS./.SSSSSSSSSS./SSSSSyySSSSS/SSSSSyySSSSS',
  chart: '..........rr/..........rr/......nn..rr/......nn..rr/......nn..rr/..bb..nn..rr/..bb..nn..rr/..bb..nn..rr/..bb..nN..rR/..bB..nN..rR/WWWWWWWWWWWW/............',
  flask: '....wwww..../.....cc...../.....cc...../.....cc...../....c..c..../....c..c..../...cppppc.../..cpwpppPc../..cppppwPc../.cpwpppppPc./.cppppppPPc./..cccccccc..',
  scroll: '.tttttttttt./tyywwwwwwwyt/.tTwwwwwwwT./...wSSSSSw../...wwwwwww../...wSSSSww../...wwwwwww../...wSSSSSw../...wwwwwww../.ttwwwwwwwtt/tyyyyyyyyyyt/.TTTTTTTTTT.',
  city: '.....bbbb.../.....bybB.../.....bbbB.../.rrr.bybBttt/.ryr.bbbBtyt/.rrR.bybBttT/.ryR.bbbBtyT/.rrR.bybBttT/.ryR.bbbBtyT/.rrR.bkkBttT/.rkR.bkkBtkT/nnnnnnnnnnnn',
  star: '.....yy...../.....yy...../....yywy..../....yyyy..../yyyyyyyyyyyy/.yywyyyyyYy./..yyyyyyYy../...yyyyyy.../..yyyyyyYy../..yyyYYyyY../.yyY....Yyy./.Y........Y.',
  home: '.....rr...../....rrrr..../...rrrrrr.../..rrrrrrrr../.rrrrrrrrrr./rRwwwwwwwwRr/..wbbwwttw../..wbbwwttw../..wwwwwttw../..wwwwwtTw../..WWWWWtTW../............',
  shop: '.rrwwrrwwrr./.rrwwrrwwrr./rrrwwrrwwrrr/rRRWWRRWWRRr/.R.W..R..W.R./.tbbbbttTt../.tbbbbttTt../.tbbbbttTt../.tbbbbttTt../.ttttttTTt../.TTTTTTTTT../............',
  factory: '.ss........./.sS..sS...../.RR..RR...../.rR..rR...../.rR..rR...../.rR..rR..r../.rR..rR.rr.r/.rrrrrrrrrrr/.ryyryyryyrR/.ryyryyryyrR/.rrrrrrrrrRR/.RRRRRRRRRRR',
  health: '............/..rr....rr../.rrrr..rrrr./.rwrrrrrrrr./rrwrrwwrrrRr/rrrrrwwrrrRr/.rrwwwwwwRr./..rwwwwwwr../...rrwwrr.../....rwwr..../.....rr...../............',
  park: '....nnnn..../...nnnnnn.../..nnwnnnnn../.nnwnnnnnNn./.nnnnnnnnNn./.nnnnnnNNNn./..nnNnNNNn../....NttN..../.....tT...../.....tT...../....ttTT..../............',
  clean: '.......w..../..w...www.../.www...w..../..w........./......nnn.../..nnnnnNnnn./...nNnNnNn../...nNnNnNn../...nNnNnNn../...nNnNnNn../...nnnnnnN../....NNNNN...',
  lock: '............/....ssss..../...ss..ss.../...s....s.../...s....s.../..yyyyyyyy../..ywyyyyYy../..yyykkyYy../..yyykkyYy../..yyyyyyYy../..YYYYYYYY../............',
  close: '............/..ww....ww../.wwww..wwww./..wwwwwwww../...wwwwww.../....wwww..../....wwww..../...wwwwww.../..wwwWWwww../.wwwW..Wwww./..WW....WW../............',
  check: '............/..........nn/.........nnn/........nnN./.nn....nnN../.nnn..nnN.../..nnnnnN..../...nnnN...../....nN....../............/............/............',
  rotate: '....wwww..../..wwwwwwww../.www....www./.ww......ww./ww......wwww/ww.......ww./ww........../ww......ww../.ww....www../.wwwwwwww.../..wwwwww..../............',
  trash: '....rrrr..../.rrrrrrrrrr./.RRRRRRRRRR./............/..rrrrrrrr../..rwrrwrrR../..rwrrwrrR../..rwrrwrrR../..rwrrwrrR../..rwrrwrrR../..rrrrrrRR../...RRRRRR...',
  up: '.....nn...../....nnnn..../...nnnnnn.../..nnnnnnnn../.nnnnnnnnnn./NNNNnnnnNNNN/....nnnN..../....nnnN..../....nnnN..../....nnnN..../....NNNN..../............',
  gear: '.....WW...../..W.WWWW.W../.WWWWWWWWWW./..WWWssWWW../.WWWs..sWWW./WWWs....sWWW/WWWs....sWWW/.WWWs..sWWW./..WWWssWWW../.WWWWWWWWWW./..W.WWWW.W../.....WW.....',
  music: '....bbbbbbbb/....bbbbbbbb/....bB....bB/....bB....bB/....bB....bB/....bB....bB/....bB....bB/..bbbB..bbbB/.bbbbB.bbbbB/.bbbbB.bbbbB/..bbB...bbB./............',
  sound: '......w...../.....ww...y./....www.y..y/.wwwwww..y.y/.wwwwww..y.y/.wwwwwW..y.y/.wwwwwW..y.y/.WWWWWW..y.y/....WWW.y..y/.....WW...y./......W...../............',
  warn: '.....yy...../.....yy...../....yyyy..../....ykky..../...yykkyy.../...yykkyy.../..yyykkyyy../..yyykkyyy../.yyyyyyyyYy./.yyyykkyyYy./yyyyyyyyyyYy/YYYYYYYYYYYY',
  land: '............/.....nn...../...nnnnnn.../.nnnnnnnnnn./nnnnnwnnnnnn/tnnnnnnnnnnT/tttnnnnnnTTT/.ttttnnTTTT./...tttTTT.../.....tT...../............/............',
  trophy: '..yyyyyyyy../yyyywyyyyYyy/y.yywyyyyY.y/y.yywyyyyY.y/yyyywyyyyYyy/..yyyyyyYY../...yyyyYY.../....yyYY..../.....yY...../.....yY...../...tttTTT.../...TTTTTT...',
  work: '............/....TTTT..../....T..T..../.tttttttttt./.twtttttttT./.ttttttttTT./.TTTTyyTTTT./.ttttyYttTT./.ttttttttTT./.ttttttttTT./.TTTTTTTTTT./............',
  gift: '...rr..rr.../..r..rr..r../...rrrrrr.../.yyyyrryyyy./.yyyyrryyyY./..pppprrppp./..pppprrppP./..pppprrppP./..pppprrppP./..pppprrppP./..PPPPRRPPP./............',
  minus: '............/............/............/............/.wwwwwwwwww./.wwwwwwwwww./.WWWWWWWWWW./............/............/............/............/............',
  plus: '............/.....ww...../.....ww...../.....ww...../.....ww...../.wwwwwwwwww./.wwwwwwwwww./.....WW...../.....WW...../.....WW...../.....WW...../............',
  cloud: '............/............/....www...../...wwwww..../..wwwwwwww../.wwwwwwwwww./wwwwwwwwwwww/wwwwwwwwwwWW/.WWWWWWWWWW./............/............/............',
  rain: '....www...../...wwwww..../..wwwwwwww../.wwwwwwwwwWw/wwwwwwwwwWWW/.WWWWWWWWWW./............/..b...b...b./.bb..bb..bb./.b...b...b../............/...b...b....',
  storm: '....sss...../...sssss..../..ssssssss../.sssssssssSs/ssssssssSSSS/.SSSSyySSSS./....yyy...../...yyyyy..../.....yyy..../....yy....../....y......./............',
  snow: '.....bb...../..b..bb..b../...b.bb.b.../.b..bbbb..b./..bb.bb.bb../bbbbbwwbbbbb/bbbbbwwbbbbb/..bb.bb.bb../.b..bbbb..b./...b.bb.b.../..b..bb..b../.....bb.....',
  sand: '............/..tttttttt../............/tttttttttt../............/...tttttttt./............/.ttttttttt../............/....ttttttt./..ttttttt.../............',
  chat: '............/.wwwwwwwwww./wwwwwwwwwwww/wwrrwwwrrwww/wwrrrwrrrwww/wwrrrrrrrwww/wwwrrrrrwwww/wwwwrrrwwwww/wwwwwrwwwwwW/.wwwwwwwwWW./...www....../...ww.......',
  paw: '............/...tt..tt.../..ttt..ttt../..ttt..ttt../tt.tt..tt.tt/ttt......ttt/ttt.tttt.ttt/.t.tttttt.t./..tttttttt../..ttttttTT../...ttttTT.../............',
  link: '.nnnnn....../.nnnnn....../.nnnnnn...../.nnnnnnn..../.nnnnNNooooo/.....NNooooo/......oooooo/.....ooooooo/.......ooooO/.......ooooO/.......OOOOO/............',
  leaf: '.........nn./......nnnnn./....nnnnnnN./...nnnnnwnN./..nnnnnwnnN./..nnnnwnnnN./.nnnnwnnnN../.nnnwnnnnN../.nnwnnnNN.../..wNNNN...../.T........../T...........',
  eye: '............/............/....wwww..../..wwwwwwww../.wwwBBBBwww./wwwBBkkBBwww/wwwBBkkBBwww/.wwwBBBBwww./..wwwwwwww../....wwww..../............/............',
  save: '............/.bbbbbbbbb../.bwwwwwwbbb./.bwwwwwwbbb./.bwwwwwwbbb./.bbbbbbbbbb./.bbWWWWWWbb./.bbWSSWWWbb./.bbWSSWWWbb./.bbWSSWWWbb./.BBBBBBBBBB./............',
};

export const ICON_SIZE = 14;

export function iconPixels(name: string): Uint8ClampedArray {
  const rows = (ICONS[name] as string).split('/').map((r) => r.slice(0, 12).padEnd(12, '.'));
  if (rows.length !== 12) throw new Error(`Icon ${name} has ${rows.length} rows`);
  const S = ICON_SIZE;
  const at = (x: number, y: number): number | undefined => {
    const ch = rows[y]?.[x];
    if (!ch || ch === '.') return undefined;
    return COLOURS[ch] ?? COLOURS[ch.toLowerCase()];
  };
  const px = new Uint8ClampedArray(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const c = at(x - 1, y - 1);
    const near = c === undefined && [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([a, b]) => at(x - 1 + a!, y - 1 + b!) !== undefined);
    const v = c ?? (near ? 0x1d1a30 : undefined);
    if (v !== undefined) px.set([(v >> 16) & 255, (v >> 8) & 255, v & 255, 255], (y * S + x) * 4);
  }
  return px;
}
