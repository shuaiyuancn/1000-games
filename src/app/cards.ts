import { hash } from '../engine/rng';
import { poster, type Entry } from './catalogue';
import { store } from './store';

/** A game card: poster, title, genre. Falls back to a colour block if the poster is missing. */
export function card(e: Entry, opts: { big?: boolean; note?: string } = {}): HTMLAnchorElement {
  const a = document.createElement('a');
  a.className = `game-card${opts.big ? ' big' : ''}`; a.href = `#/g/${e.slug}?play`;
  a.style.setProperty('--tint', `hsl(${hash(e.genre) % 360} 62% 56%)`);
  const best = store.best(e.slug);
  a.innerHTML = `<span class="thumb"><img loading="lazy" alt="" src="${poster(e)}"><span class="thumb-name">${e.title}</span></span>
    <span class="meta"><b>${e.title}</b><small>${opts.note ?? e.genre}${best !== undefined && !opts.note ? ` · Best ${best}` : ''}</small></span>`;
  const img = a.querySelector('img')!;
  img.onerror = () => { img.remove(); a.classList.add('no-poster'); };
  return a;
}
export function grid(list: Entry[], note?: (e: Entry) => string): HTMLElement {
  const g = document.createElement('div'); g.className = 'grid';
  g.append(...list.map((e) => card(e, { note: note?.(e) })));
  return g;
}
export const el = (html: string): HTMLElement => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as HTMLElement; };
