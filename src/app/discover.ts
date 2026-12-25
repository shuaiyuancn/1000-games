import { ALL, GAMES, GENRES, bySlug, describe, poster, type Entry } from './catalogue';
import { store } from './store';
import { card, el, grid } from './cards';
import { icon } from './icons';
import { hash, rng } from '../engine/rng';

let genre = 'All', query = '';

/** The same pick for everyone on a given day. */
function dailyPick(): Entry {
  const d = new Date(), key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  return GAMES[hash(key) % GAMES.length];
}
function strip(title: string, list: Entry[], note?: (e: Entry) => string): HTMLElement {
  const s = el(`<section class="rowsec"><h2>${title}</h2><div class="strip"></div></section>`);
  s.querySelector('.strip')!.append(...list.map((e) => card(e, { note: note?.(e) })));
  return s;
}

export function renderDiscover(root: HTMLElement): void {
  root.replaceChildren(el(`<header class="page-head"><h1>Discover</h1>
    <label class="search">${icon.search}<input type="search" placeholder="Search games" aria-label="Search games" value="${query.replace(/"/g, '&quot;')}"></label>
    <div class="chips" role="tablist">${['All', ...GENRES].map((g) => `<button class="chip-btn ${g === genre ? 'on' : ''}" data-g="${g}">${g}</button>`).join('')}</div></header>`));
  const body = document.createElement('div'); root.append(body);
  const input = root.querySelector('input')!;
  const draw = () => {
    body.replaceChildren();
    const q = query.trim().toLowerCase();
    if (q || genre !== 'All') {
      const list = GAMES.filter((e) => (genre === 'All' || e.genre === genre) && (!q || `${e.title} ${e.core} ${e.genre} ${e.how} ${e.change}`.toLowerCase().includes(q)));
      body.append(el(`<h2 class="count">${list.length} ${list.length === 1 ? 'game' : 'games'}${q ? ` for "${q.replace(/</g, '&lt;')}"` : ''}</h2>`));
      body.append(list.length ? grid(list) : el(`<p class="empty">Nothing matches yet. ${ALL.length - GAMES.length} more games are on the way.</p>`));
      return;
    }
    const pick = dailyPick();
    const hero = el(`<a class="hero" href="#/g/${pick.slug}?play"><img alt="" src="${poster(pick)}"><span class="hero-text"><span class="chip">Today's pick</span><b>${pick.title}</b><span>${describe(pick)}</span><span class="btn primary">${icon.play}<span>Play</span></span></span></a>`);
    const img = hero.querySelector('img')!; img.onerror = () => img.remove();
    body.append(hero);
    const recent = store.history.map((h) => bySlug.get(h.slug)).filter((e): e is Entry => !!e).slice(0, 8);
    if (recent.length) body.append(strip('Jump back in', recent));
    const r = rng(hash(new Date().toDateString()));
    const mixed = GAMES.map((e) => ({ e, k: r() })).sort((a, b) => a.k - b.k).map((x) => x.e);
    body.append(strip('Fresh for today', mixed.slice(0, 8)));
    const unplayed = GAMES.filter((e) => !store.plays(e.slug));
    if (unplayed.length && unplayed.length < GAMES.length) body.append(strip('You have not tried', unplayed.slice(0, 8)));
    body.append(el('<h2 class="count">All games</h2>'), grid(GAMES));
    body.append(el(`<p class="empty">${GAMES.length} of ${ALL.length} games are ready. The rest arrive in batches.</p>`));
  };
  input.oninput = () => { query = input.value; draw(); };
  root.querySelectorAll<HTMLButtonElement>('.chip-btn').forEach((b) => (b.onclick = () => {
    genre = b.dataset.g!; root.querySelectorAll('.chip-btn').forEach((x) => x.classList.toggle('on', x === b)); draw();
  }));
  draw();
}
