import { Stage } from './stage';
import { Input } from './input';
import { audio, buzz, play } from './sfx';
import { hash, rng } from './rng';
import { PLAY, PLAY_CB } from './palette';
import type { Ctx, Game } from './game';
import { type Entry, meta } from '../app/catalogue';
import { store } from '../app/store';
import { icon } from '../app/icons';

export type Mode = 'attract' | 'play';
export interface StartOpts { bot?: boolean; speed?: number }
export interface Result { slug: string; score: number; best: number | undefined; newBest: boolean; won?: boolean; note?: string }

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e;
};

/** Runs one game at a time inside the shared frame: score bar, pause, results. */
export class Host {
  readonly stage: Stage;
  readonly el: HTMLElement;
  entry: Entry | null = null;
  mode: Mode = 'attract';
  state: 'idle' | 'loading' | 'running' | 'paused' | 'ended' = 'idle';
  result: Result | null = null;
  onExit: () => void = () => {};
  onNext: () => void = () => {};
  onEnd: (r: Result) => void = () => {};
  /** Total frames that have been drawn; the automatic player reads it. */
  frames = 0;
  errors: string[] = [];

  private game: Game | null = null;
  private input: Input | null = null;
  private token = 0;
  private last = 0; private raf = 0;
  private speed = 1; private bot = false;
  private endAt = 0; private toastT = 0;
  private hud: HTMLElement; private scoreEl: HTMLElement; private infoEl: HTMLElement; private labelEl: HTMLElement;
  private btnRow: HTMLElement; private toastEl: HTMLElement; private pauseVeil: HTMLElement; private resultVeil: HTMLElement;
  private loadEl: HTMLElement; private muteBtn: HTMLButtonElement;

  constructor(parent: HTMLElement) {
    const el = (this.el = h('div', 'stage'));
    const canvas = h('canvas'); el.append(canvas);
    this.hud = h('div', 'hud');
    const exit = h('button', 'round', icon.close); exit.title = 'Leave game'; exit.setAttribute('aria-label', 'Leave game');
    const mid = h('div', 'hud-score');
    this.labelEl = h('small', 'hud-label'); this.scoreEl = h('b'); this.infoEl = h('small', 'hud-info');
    mid.append(this.labelEl, this.scoreEl, this.infoEl);
    const right = h('div', 'hud-right');
    this.muteBtn = h('button', 'round'); this.muteBtn.setAttribute('aria-label', 'Sound');
    const pause = h('button', 'round', icon.pause); pause.title = 'Pause'; pause.setAttribute('aria-label', 'Pause');
    right.append(this.muteBtn, pause);
    this.hud.append(exit, mid, right);
    this.btnRow = h('div', 'hud-buttons');
    this.toastEl = h('div', 'toast');
    this.loadEl = h('div', 'loading', '<i></i><i></i><i></i>');
    this.pauseVeil = h('div', 'veil');
    this.resultVeil = h('div', 'veil');
    el.append(this.hud, this.btnRow, this.toastEl, this.loadEl, this.pauseVeil, this.resultVeil);
    parent.append(el);
    this.stage = new Stage(canvas);

    exit.onclick = () => this.onExit();
    pause.onclick = () => this.pause();
    this.muteBtn.onclick = () => { store.setSetting('sound', !store.settings.sound); this.syncSettings(); };
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'play' && this.state === 'running' && !this.bot) this.pause(); });
    window.addEventListener('keydown', (e) => {
      if (this.mode !== 'play') return;
      if (e.code === 'Escape' || e.code === 'KeyP') { if (this.state === 'running') this.pause(); else if (this.state === 'paused') this.resume(); }
      if (this.state === 'ended' && (e.code === 'Enter' || e.code === 'KeyR')) this.restart();
    });
    window.addEventListener('error', (e) => this.errors.push(String(e.message)));
    window.addEventListener('unhandledrejection', (e) => this.errors.push(String(e.reason)));
    this.syncSettings();
    this.raf = requestAnimationFrame(this.loop);
  }

  syncSettings(): void {
    const s = store.settings;
    audio.muted = !s.sound || this.mode === 'attract';
    audio.vibrate = s.vibrate;
    this.stage.reducedMotion = s.reducedMotion;
    this.muteBtn.innerHTML = s.sound ? icon.sound : icon.mute;
    this.muteBtn.title = s.sound ? 'Sound on' : 'Sound off';
  }

  /** Loads and starts a game. A newer call cancels an older one that is still loading. */
  async start(entry: Entry, mode: Mode, opts: StartOpts = {}): Promise<void> {
    const token = ++this.token;
    this.teardown();
    this.entry = entry; this.mode = mode; this.bot = mode === 'attract' || !!opts.bot; this.speed = opts.speed ?? 1;
    this.state = 'loading'; this.result = null;
    this.el.dataset.mode = mode;
    this.hide(this.pauseVeil); this.hide(this.resultVeil);
    this.loadEl.classList.add('on');
    this.syncSettings();
    const m = meta(entry);
    this.labelEl.textContent = m.scoreLabel ?? 'Score';
    this.scoreEl.textContent = '0'; this.infoEl.textContent = ''; this.btnRow.replaceChildren(); this.toastEl.classList.remove('on');
    try {
      const mod = await m.load();
      if (token !== this.token) return;
      const scene = this.stage.reset(m.backdrop);
      const input = (this.input = new Input(this.el, this.stage.camera));
      input.enabled = mode === 'play' && !opts.bot;
      const game = await mod.default(this.makeCtx(entry, scene, input, token));
      if (token !== this.token) { game.dispose?.(); input.dispose(); return; }
      this.game = game;
      this.state = 'running';
      if (mode === 'play') store.played(entry.slug);
    } catch (err) {
      if (token !== this.token) return;
      this.errors.push(String(err)); console.error(err);
      this.state = 'ended';
      this.showResult({ slug: entry.slug, score: 0, best: store.best(entry.slug), newBest: false, note: 'This game could not start. Please try another one.' });
    } finally {
      if (token === this.token) this.loadEl.classList.remove('on');
    }
  }

  private makeCtx(entry: Entry, scene: Ctx['scene'], input: Input, token: number): Ctx {
    const host = this, m = meta(entry), s = store.settings;
    const live = () => token === host.token;
    const ctx: Ctx = {
      stage: this.stage, scene, camera: this.stage.camera, input,
      variant: entry.slug, attract: this.mode === 'attract',
      rand: rng(this.mode === 'attract' ? hash(entry.slug) : (Date.now() ^ hash(entry.slug)) >>> 0),
      colors: s.colorBlind ? PLAY_CB : PLAY, colorBlind: s.colorBlind, reducedMotion: s.reducedMotion,
      score: 0, best: store.best(entry.slug) ?? 0,
      setScore(n) { ctx.score = n; if (live()) host.scoreEl.textContent = String(Math.round(n)); },
      addScore(n) { ctx.setScore(ctx.score + n); },
      info(t) { if (live()) host.infoEl.textContent = t; },
      toast(t) { if (!live() || host.mode === 'attract') return; host.toastEl.textContent = t; host.toastEl.classList.remove('on'); void host.toastEl.offsetWidth; host.toastEl.classList.add('on'); host.toastT = 1.6; },
      buttons(defs, onPress) {
        const map = new Map<string, HTMLButtonElement>();
        if (live()) host.btnRow.replaceChildren(...defs.map((d) => {
          const b = h('button', 'tool', `<b>${d.label}</b><small>${d.sub ?? ''}</small>`); b.onclick = () => { if (host.state === 'running') onPress(d.id); };
          map.set(d.id, b); return b;
        }));
        return { set(id, st) {
          const b = map.get(id); if (!b) return;
          if (st.label !== undefined) b.querySelector('b')!.textContent = st.label;
          if (st.sub !== undefined) b.querySelector('small')!.textContent = st.sub;
          if (st.active !== undefined) b.classList.toggle('active', st.active);
          if (st.disabled !== undefined) b.disabled = st.disabled;
        } };
      },
      sfx: (snd, pitch) => { if (live()) play(snd, pitch); },
      buzz: (ms) => { if (live() && host.mode === 'play') buzz(ms); },
      end(o = {}) {
        if (!live() || host.state === 'ended') return;
        host.state = 'ended';
        const score = Math.round(ctx.score);
        if (host.mode === 'attract') { host.endAt = performance.now() + 1400; return; }
        const before = store.best(entry.slug);
        const newBest = host.bot ? false : store.submit(entry.slug, score, !!m.lowerBetter);
        const r: Result = { slug: entry.slug, score, best: newBest ? score : before, newBest, won: o.won, note: o.note };
        play(o.won || newBest ? 'win' : 'lose');
        host.endAt = performance.now() + 650;
        host.result = r;
      },
      save: (k, v) => { if (host.mode === 'play' && !host.bot) store.kvSet(`${entry.slug}:${k}`, v); },
      load: (k, fb) => store.kvGet(`${entry.slug}:${k}`, fb),
    };
    return ctx;
  }

  private showResult(r: Result): void {
    const m = this.entry ? meta(this.entry) : null;
    const v = this.resultVeil;
    const head = r.won === true ? 'You did it!' : r.won === false ? 'So close' : r.newBest ? 'New best!' : 'Good run';
    v.innerHTML = `<div class="card result"><p class="eyebrow">${this.entry?.title ?? ''}</p><h2>${r.note && r.won === undefined && r.score === 0 ? 'Oops' : head}</h2>
      <div class="big"><b>${r.score}</b><small>${m?.scoreLabel ?? 'Score'}</small></div>
      <p class="sub">${r.note ?? ''}${r.note ? '<br>' : ''}${r.newBest ? 'That is your best yet.' : r.best !== undefined ? `Your best: ${r.best}` : ''}</p>
      <div class="row"><button class="btn primary" data-a="retry">${icon.retry}<span>Play again</span></button><button class="btn" data-a="next"><span>Next game</span>${icon.next}</button></div></div>`;
    (v.querySelector('[data-a=retry]') as HTMLElement).onclick = () => this.restart();
    (v.querySelector('[data-a=next]') as HTMLElement).onclick = () => this.onNext();
    this.show(v);
    this.onEnd(r);
  }

  restart(): void { if (this.entry) void this.start(this.entry, this.mode, { bot: this.mode === 'play' && this.bot, speed: this.speed }); }
  pause(): void {
    if (this.state !== 'running' || this.mode !== 'play') return;
    this.state = 'paused';
    const m = meta(this.entry!);
    this.pauseVeil.innerHTML = `<div class="card"><p class="eyebrow">Paused</p><h2>${this.entry!.title}</h2><p class="sub">${m.controls}</p>
      <div class="row"><button class="btn primary" data-a="go">${icon.play}<span>Resume</span></button><button class="btn" data-a="retry">${icon.retry}<span>Restart</span></button></div>
      <button class="link" data-a="exit">Leave game</button></div>`;
    (this.pauseVeil.querySelector('[data-a=go]') as HTMLElement).onclick = () => this.resume();
    (this.pauseVeil.querySelector('[data-a=retry]') as HTMLElement).onclick = () => this.restart();
    (this.pauseVeil.querySelector('[data-a=exit]') as HTMLElement).onclick = () => this.onExit();
    this.show(this.pauseVeil);
  }
  resume(): void { if (this.state === 'paused') { this.state = 'running'; this.hide(this.pauseVeil); this.last = performance.now(); } }
  /** Stops the current game and frees its scene. */
  stop(): void { this.token++; this.teardown(); this.state = 'idle'; this.hide(this.pauseVeil); this.hide(this.resultVeil); }

  private teardown(): void {
    try { this.game?.dispose?.(); } catch (e) { console.error(e); }
    this.game = null; this.input?.dispose(); this.input = null;
  }
  private show(v: HTMLElement): void { v.classList.add('on'); }
  private hide(v: HTMLElement): void { v.classList.remove('on'); }

  private loop = (now: number): void => {
    this.raf = requestAnimationFrame(this.loop);
    const real = Math.min(0.05, (now - this.last) / 1000 || 0.016); this.last = now;
    if (this.state === 'idle' || this.state === 'loading' || !this.el.isConnected || this.el.clientWidth === 0) return;
    if (this.state === 'running' && this.game) {
      const steps = this.speed > 1 ? this.speed : 1, dt = this.speed > 1 ? 1 / 60 : real;
      try {
        for (let i = 0; i < steps && this.state === 'running'; i++) {
          if (this.bot) this.game.bot?.(dt);
          this.game.update(dt);
          this.input?.endFrame();
        }
      } catch (err) {
        this.errors.push(String(err)); console.error(err);
        this.state = 'ended'; this.endAt = 0;
        if (this.mode === 'play') this.showResult({ slug: this.entry!.slug, score: 0, best: store.best(this.entry!.slug), newBest: false, note: 'Something went wrong in this game.' });
        else this.endAt = now + 3000;
      }
    }
    if (this.state === 'ended' && this.endAt && now >= this.endAt) {
      this.endAt = 0;
      if (this.mode === 'attract') this.restart(); else if (this.result) this.showResult(this.result);
    }
    if (this.toastT > 0 && (this.toastT -= real) <= 0) this.toastEl.classList.remove('on');
    this.stage.render(real);
    this.frames++;
  };
  destroy(): void { cancelAnimationFrame(this.raf); this.stop(); }
}
