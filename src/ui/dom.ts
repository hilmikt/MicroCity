import type { FrameInfo } from '../render/atlas.ts';
import { ICONS } from '../render/atlas.ts';

type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

/** Minimal element builder. Text always goes in as text nodes, never as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = String(value);
    else if (key === 'style') el.style.cssText = String(value);
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value as EventListener);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const c of children.flat()) if (c) el.append(c);
  return el;
}

/** A pixel icon. `size` is a whole multiple of the 14 px artwork. */
export function icon(name: string, size = 2): HTMLElement {
  const i = Math.max(0, ICONS.names.indexOf(name));
  const s = ICONS.size * size;
  return h('i', {
    class: 'ic', 'aria-hidden': 'true',
    style: `width:${s}px;height:${s}px;background-size:${ICONS.cols * s}px ${ICONS.rows * s}px;background-position:${-(i % ICONS.cols) * s}px ${-Math.floor(i / ICONS.cols) * s}px`,
  });
}

/** Three stars, the first `n` of them lit. */
export const starRow = (n: number, size = 1): HTMLElement =>
  h('span', { class: 'stars', role: 'img', 'aria-label': `${n} of 3 stars` }, [1, 2, 3].map((i) => { const el = icon('star', size); if (i > n) el.classList.add('off'); return el; }));

export const num = (n: number): string => {
  const a = Math.abs(n);
  if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e5) return `${(n / 1e3).toFixed(0)}K`;
  if (a >= 1e4) return `${(n / 1e3).toFixed(1)}K`;
  return Math.round(n).toLocaleString('en-US');
};
export const money = (n: number): string => `${n < 0 && Math.round(n) !== 0 ? '-' : ''}$${Math.abs(n) < 1e5 ? Math.round(Math.abs(n)).toLocaleString('en-US') : num(Math.abs(n))}`;
export const signed = (n: number): string => `${n >= 0 ? '+' : '-'}$${num(Math.abs(n))}`;
/** Full amount for prices, where rounding would mislead. */
export const price = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`;
export const percent = (x: number): string => `${Math.round(x * 100)}%`;
export function duration(hours: number): string {
  const total = Math.max(1, Math.ceil(hours));
  return total >= 24 ? `${Math.floor(total / 24)}d ${total % 24}h` : `${total}h`;
}

export function bar(value: number, tone = ''): HTMLElement {
  return h('span', { class: `bar ${tone}` }, h('span', { style: `width:${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }));
}
export const toneOf = (v: number): string => (v >= 0.8 ? 'good' : v >= 0.5 ? 'mid' : 'low');

export function button(label: Child | Child[], onclick: () => void, opts: { class?: string; icon?: string; disabled?: boolean; id?: string; label?: string } = {}): HTMLButtonElement {
  return h('button', {
    type: 'button', class: `btn ${opts.class ?? ''}`, onclick, 'data-id': opts.id, 'aria-label': opts.label, 'aria-disabled': opts.disabled ? 'true' : undefined,
  }, opts.icon ? icon(opts.icon) : null, ...(Array.isArray(label) ? label : [label]).map((l) => (typeof l === 'string' ? h('span', {}, l) : l)));
}

/** Draws an atlas frame into a small canvas, scaled by a whole number and centred. */
export function thumbnail(source: CanvasImageSource, f: FrameInfo, boxW: number, boxH: number, smooth = false): HTMLCanvasElement {
  const dpr = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)));
  const c = h('canvas', { class: 'thumb', 'aria-hidden': 'true', style: `width:${boxW}px;height:${boxH}px` });
  c.width = boxW * dpr;
  c.height = boxH * dpr;
  const g = c.getContext('2d');
  if (!g) return c;
  g.imageSmoothingEnabled = smooth;
  g.imageSmoothingQuality = 'high';
  const fit = Math.min(c.width / f.w, c.height / f.h);
  const s = fit >= 1 ? Math.min(Math.floor(fit), 2 * dpr) : fit;
  const w = Math.round(f.w * s);
  const hh = Math.round(f.h * s);
  g.drawImage(source, f.x, f.y, f.w, f.h, Math.round((c.width - w) / 2), c.height - hh, w, hh);
  return c;
}
