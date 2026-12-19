import './ui/style.css';
import { Game } from './app/Game.ts';
import { createPlatform } from './platform/index.ts';
import { Ui } from './ui/Ui.ts';

const byId = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const nextFrame = (): Promise<void> => new Promise((r) => { requestAnimationFrame(() => r()); });

async function start(): Promise<void> {
  const platform = createPlatform();
  window.addEventListener('error', (e) => platform.logError(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => platform.logError(e.reason));
  const bar = byId('boot-bar');
  const progress = (n: number): void => { bar.style.width = `${n}%`; };

  // The loading screen is on the page already; tell the host once it has been painted.
  await nextFrame();
  await nextFrame();
  platform.firstFrameReady();
  progress(20);

  // Map labels are drawn into textures, so the font has to be there first. Never wait long for it.
  const fonts = Promise.race([
    document.fonts.load('16px "Jersey 20"'),
    new Promise((r) => { setTimeout(r, 2500); }),
  ]).catch(() => undefined);

  const game = new Game(platform);
  const loading = game.saves.load();
  await Promise.all([game.startRenderer(byId('map')).then(() => progress(70)), fonts]);
  const ui = new Ui(game, byId('ui'));
  let result = await loading;
  progress(100);
  game.applyLoad(result);

  const open = (): void => {
    game.showMenu();
    if (result.status !== 'unavailable' && result.status !== 'corrupt') return;
    ui.dialogs.loadProblem(result, () => {
      void game.saves.load().then((again) => { result = again; game.applyLoad(again); open(); });
    });
  };
  open();
  await nextFrame();
  byId('boot').remove();
  await nextFrame();
  platform.gameReady();

  if (__STANDALONE__) Object.assign(window, { microcity: { game, ui, platform } });
}

void start();
