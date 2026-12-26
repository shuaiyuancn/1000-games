import { describe, meta, related, type Entry } from './catalogue';
import { store, type Settings } from './store';
import { icon } from './icons';
import { card } from './cards';

function sheet(html: string): { el: HTMLElement; close: () => void } {
  document.querySelector('.sheet-wrap')?.remove();
  const wrap = document.createElement('div'); wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="round sheet-x" aria-label="Close">${icon.close}</button>${html}</div>`;
  const close = () => { wrap.remove(); window.removeEventListener('keydown', onKey); };
  const onKey = (e: KeyboardEvent) => { if (e.code === 'Escape') close(); };
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  (wrap.querySelector('.sheet-x') as HTMLElement).onclick = close;
  window.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', close, { once: true });
  document.body.append(wrap);
  return { el: wrap.querySelector('.sheet') as HTMLElement, close };
}

/** The game panel: description, badges and related games. */
export function openPanel(e: Entry): void {
  const m = meta(e), best = store.best(e.slug), plays = store.plays(e.slug);
  const { el, close } = sheet(`
    <p class="eyebrow">${e.genre} · ${e.core}</p><h2>${e.title}</h2>
    <p class="lead">${describe(e)}</p>
    <div class="badges">
      <span class="badge"><b>${best ?? '–'}</b><small>${m.lowerBetter ? 'Fewest ' : 'Best '}${(m.scoreLabel ?? 'score').toLowerCase()}</small></span>
      <span class="badge"><b>${plays}</b><small>${plays === 1 ? 'Play' : 'Plays'}</small></span>
      <span class="badge"><b>Touch · Mouse · Keys</b><small>Works with</small></span>
    </div>
    <p class="how"><b>How to play.</b> ${m.controls}</p>
    <div class="row"><a class="btn primary" href="#/g/${e.slug}?play">${icon.play}<span>Play</span></a>
      <button class="btn ${store.liked(e.slug) ? 'on' : ''}" data-a="like">${icon.heart}<span>Like</span></button>
      <button class="btn ${store.saved(e.slug) ? 'on' : ''}" data-a="save">${icon.bookmark}<span>Save</span></button></div>
    <h3>More like this</h3><div class="strip"></div>`);
  el.querySelector('.strip')!.append(...related(e, 6).map((g) => card(g)));
  (el.querySelector('[data-a=like]') as HTMLElement).onclick = (ev) => (ev.currentTarget as HTMLElement).classList.toggle('on', store.toggleLike(e.slug));
  (el.querySelector('[data-a=save]') as HTMLElement).onclick = (ev) => (ev.currentTarget as HTMLElement).classList.toggle('on', store.toggleSave(e.slug));
  el.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setTimeout(close)));
}

export function openSettings(onChange: () => void): void {
  const rows: [keyof Settings, string, string][] = [
    ['sound', 'Sound', 'Effects in every game'],
    ['vibrate', 'Vibration', 'Short buzzes on phones that support it'],
    ['reducedMotion', 'Reduced motion', 'No screen shake or slide effects'],
    ['colorBlind', 'Colour-blind colours', 'Safer colours and extra marks on pieces'],
  ];
  const { el } = sheet(`<p class="eyebrow">This browser only</p><h2>Settings</h2>
    ${rows.map(([k, t, d]) => `<label class="toggle"><span><b>${t}</b><small>${d}</small></span><input type="checkbox" data-k="${k}" ${store.settings[k] ? 'checked' : ''}><i></i></label>`).join('')}
    <p class="how">Scores, likes and saves are kept in this browser. There are no accounts.</p>
    <div class="row"><button class="btn" data-a="clear">Clear my scores and history</button><a class="btn" href="#/credits">Credits</a></div>`);
  el.querySelectorAll<HTMLInputElement>('input[data-k]').forEach((i) => (i.onchange = () => { store.setSetting(i.dataset.k as keyof Settings, i.checked); onChange(); }));
  const clear = el.querySelector('[data-a=clear]') as HTMLButtonElement;
  clear.onclick = () => { if (clear.dataset.sure) { store.clear(); clear.textContent = 'Cleared'; clear.disabled = true; } else { clear.dataset.sure = '1'; clear.textContent = 'Tap again to clear everything'; } };
}
