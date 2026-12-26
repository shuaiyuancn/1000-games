import { bySlug, type Entry } from './catalogue';
import { store } from './store';
import { el, grid } from './cards';

let tab: 'recent' | 'liked' | 'saved' = 'recent';
const ago = (t: number): string => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
export function renderPlayed(root: HTMLElement): void {
  const tabs: [typeof tab, string][] = [['recent', 'Recent'], ['liked', 'Liked'], ['saved', 'Saved']];
  root.replaceChildren(el(`<header class="page-head"><h1>Played</h1><div class="chips">${tabs.map(([k, t]) => `<button class="chip-btn ${k === tab ? 'on' : ''}" data-t="${k}">${t}</button>`).join('')}</div></header>`));
  const body = document.createElement('div'); root.append(body);
  const draw = () => {
    const when = new Map(store.history.map((h) => [h.slug, h.t]));
    const slugs = tab === 'recent' ? store.history.map((h) => h.slug) : tab === 'liked' ? store.likes : store.saves;
    const list = slugs.map((s) => bySlug.get(s)).filter((e): e is Entry => !!e);
    const empty = { recent: 'Games you play show up here, with your best scores.', liked: 'Tap the heart on a game to keep it here.', saved: 'Tap the bookmark on a game to save it for later.' }[tab];
    body.replaceChildren(list.length ? grid(list, (e) => {
      const b = store.best(e.slug), t = when.get(e.slug);
      return [b !== undefined ? `Best ${b}` : '', tab === 'recent' && t ? ago(t) : e.genre].filter(Boolean).join(' · ');
    }) : el(`<p class="empty">${empty} <a href="#/">Go to For You</a></p>`));
  };
  root.querySelectorAll<HTMLButtonElement>('.chip-btn').forEach((b) => (b.onclick = () => {
    tab = b.dataset.t as typeof tab; root.querySelectorAll('.chip-btn').forEach((x) => x.classList.toggle('on', x === b)); draw();
  }));
  draw();
}
