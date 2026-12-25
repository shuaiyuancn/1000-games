import { Host } from '../engine/host';
import { hash, rng } from '../engine/rng';
import { GAMES, bySlug, describe, meta, type Entry } from './catalogue';
import { store } from './store';
import { icon } from './icons';
import { openPanel } from './panel';
import type { Route } from './main';

/** The For You feed: one live game fills the screen, and you move to the next like a short video. */
export class Feed {
  readonly host: Host;
  private order: Entry[];
  private i = 0;
  private playing = false;
  private ui: HTMLElement; private frame: HTMLElement;
  private busy = false; private wheelAt = 0;
  private active = false;

  constructor(private root: HTMLElement) {
    // A stable personal order: shuffled once per browser, unplayed games first.
    const r = rng(store.seed);
    const shuffled = GAMES.map((e) => ({ e, k: r() })).sort((a, b) => a.k - b.k).map((x) => x.e);
    this.order = [...shuffled.filter((e) => !store.plays(e.slug)), ...shuffled.filter((e) => store.plays(e.slug))];
    this.frame = document.createElement('div'); this.frame.className = 'feed-frame';
    this.ui = document.createElement('div'); this.ui.className = 'feed-ui';
    root.append(this.frame);
    this.host = new Host(this.frame);
    this.frame.append(this.ui);
    this.host.onExit = () => this.toAttract();
    this.host.onNext = () => { this.playing = false; this.go(1, true); };
    (window as any).__arcade = { host: this.host, games: GAMES.map((g) => g.slug), store };

    let sy = 0, sx = 0, tracking = false;
    this.ui.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement).closest('button,a')) { tracking = true; sy = e.clientY; sx = e.clientX; } });
    this.ui.addEventListener('pointerup', (e) => {
      if (!tracking) return; tracking = false;
      const dy = e.clientY - sy, dx = e.clientX - sx;
      if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx)) this.go(dy < 0 ? 1 : -1);
    });
    this.ui.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) < 20 || performance.now() - this.wheelAt < 700) return;
      this.wheelAt = performance.now(); this.go(e.deltaY > 0 ? 1 : -1);
    }, { passive: true });
    window.addEventListener('keydown', (e) => {
      if (!this.active || this.playing || document.querySelector('.sheet')) return;
      if (e.code === 'ArrowDown' || e.code === 'PageDown' || e.code === 'KeyJ') { e.preventDefault(); this.go(1); }
      else if (e.code === 'ArrowUp' || e.code === 'PageUp' || e.code === 'KeyK') { e.preventDefault(); this.go(-1); }
      else if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); this.play(); }
    });
  }
  get current(): Entry { return this.order[this.i]; }

  show(r: Route): void {
    this.active = true; this.root.hidden = false;
    if (r.slug && bySlug.has(r.slug)) this.i = this.order.findIndex((e) => e.slug === r.slug);
    const bot = r.q.has('bot'), speed = Number(r.q.get('speed')) || 1;
    if (r.q.has('play') || bot) { this.playing = true; this.setPlaying(true); void this.host.start(this.current, 'play', { bot, speed }); this.renderUi(); }
    else { this.playing = false; this.setPlaying(false); this.renderUi(); void this.host.start(this.current, 'attract'); }
  }
  hide(): void { this.active = false; this.root.hidden = true; this.host.stop(); this.setPlaying(false); }

  private setPlaying(on: boolean): void { document.body.classList.toggle('playing', on); this.ui.hidden = on; }
  private syncHash(): void { history.replaceState(null, '', `#/g/${this.current.slug}`); }

  play(): void {
    if (this.playing) return;
    this.playing = true; this.setPlaying(true); this.syncHash();
    void this.host.start(this.current, 'play');
  }
  private toAttract(): void {
    this.playing = false; this.setPlaying(false); this.renderUi();
    void this.host.start(this.current, 'attract');
  }
  /** Moves to the next or previous game with a short slide. */
  go(dir: 1 | -1, thenPlay = false): void {
    if (this.busy || (this.playing && !thenPlay)) return;
    this.busy = true;
    const n = this.order.length; this.i = (this.i + dir + n) % n;
    const quick = store.settings.reducedMotion;
    this.frame.style.setProperty('--dir', String(dir));
    this.frame.classList.add('leaving');
    setTimeout(() => {
      this.host.stop(); this.syncHash(); this.setPlaying(thenPlay); this.playing = thenPlay; this.renderUi();
      void this.host.start(this.current, thenPlay ? 'play' : 'attract');
      this.frame.classList.remove('leaving'); this.frame.classList.add('entering');
      setTimeout(() => { this.frame.classList.remove('entering'); this.busy = false; }, quick ? 0 : 220);
    }, quick ? 0 : 170);
  }

  private renderUi(): void {
    const e = this.current, m = meta(e), best = store.best(e.slug);
    this.ui.style.setProperty('--tint', `hsl(${hash(e.genre) % 360} 70% 62%)`);
    this.ui.innerHTML = `
      <div class="feed-top"><span class="chip">${e.genre}</span>${best !== undefined ? `<span class="chip ghost">Best ${best}</span>` : ''}</div>
      <button class="play-btn" data-a="play" aria-label="Play ${e.title}">${icon.play}<span>Play</span></button>
      <div class="feed-info"><h1>${e.title}</h1><p>${describe(e)}</p><p class="controls">${m.controls}</p></div>
      <div class="rail">
        <button class="round big ${store.liked(e.slug) ? 'on' : ''}" data-a="like" aria-label="Like" aria-pressed="${store.liked(e.slug)}">${icon.heart}</button>
        <button class="round big ${store.saved(e.slug) ? 'on' : ''}" data-a="save" aria-label="Save" aria-pressed="${store.saved(e.slug)}">${icon.bookmark}</button>
        <button class="round big" data-a="info" aria-label="About this game">${icon.info}</button>
        <span class="rail-gap"></span>
        <button class="round big" data-a="prev" aria-label="Previous game">${icon.up}</button>
        <button class="round big" data-a="next" aria-label="Next game">${icon.down}</button>
      </div>`;
    this.ui.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => (b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'play') this.play();
      else if (a === 'like') { const on = store.toggleLike(e.slug); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
      else if (a === 'save') { const on = store.toggleSave(e.slug); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
      else if (a === 'info') openPanel(e);
      else this.go(a === 'next' ? 1 : -1);
    }));
  }
}
