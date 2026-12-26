import * as THREE from 'three';
import type { Ctx } from './game';
import { ball, box, mat, textTexture } from './stage';
import type { Input } from './input';

// Small building blocks that many games share: labels, grids, tweens and particle bursts.

/** A flat text label. Lies on the ground by default; pass `up` to stand it facing the camera side (+z). */
export function label(text: string, size = 1, color = '#2b2540', up = false): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: textTexture(text, color, 'rgba(0,0,0,0)', 256), transparent: true, depthWrite: false }));
  if (!up) m.rotation.x = -Math.PI / 2;
  m.userData.text = text;
  return m;
}
export function setLabel(m: THREE.Mesh, text: string, color = '#2b2540'): void {
  if (m.userData.text === text + color) return;
  (m.material as THREE.MeshBasicMaterial).map = textTexture(text, color, 'rgba(0,0,0,0)', 256); (m.material as THREE.MeshBasicMaterial).needsUpdate = true; m.userData.text = text + color;
}
/** A rounded tile with optional text on top. The label is child 1. */
export function tile(w: number, h: number, d: number, color: number, text = '', textColor = '#2b2540'): THREE.Group {
  const g = new THREE.Group(), b = box(w, h, d, color, Math.min(0.14, h / 2.2)); b.position.y = h / 2; g.add(b);
  const l = label(text, Math.min(w, d) * 0.86, textColor); l.position.y = h + 0.006; g.add(l);
  return g;
}
export const tileLabel = (t: THREE.Group) => t.children[1] as THREE.Mesh;
export const tileBody = (t: THREE.Group) => t.children[0] as THREE.Mesh;

/** A board of square cells on the ground, centred on the origin. Column 0 is left, row 0 is far from the camera. */
export class Grid {
  constructor(readonly cols: number, readonly rows: number, readonly cell = 1) {}
  x(c: number): number { return (c - (this.cols - 1) / 2) * this.cell; }
  z(r: number): number { return (r - (this.rows - 1) / 2) * this.cell; }
  inside(c: number, r: number): boolean { return c >= 0 && r >= 0 && c < this.cols && r < this.rows; }
  /** The cell under the pointer, or null. */
  pick(input: Input, y = 0): { c: number; r: number } | null {
    const p = input.ground(y); if (!p) return null;
    const c = Math.round(p.x / this.cell + (this.cols - 1) / 2), r = Math.round(p.z / this.cell + (this.rows - 1) / 2);
    return this.inside(c, r) ? { c, r } : null;
  }
  /** Frames the board from above with room for the score bar and buttons. */
  view(ctx: Ctx, tilt = 0.5, padX = 1, padZ = 3.2, dz = -0.2): void {
    ctx.stage.setView({ target: [0, 0, dz], dir: [0, 1, tilt], width: this.cols * this.cell + padX, height: this.rows * this.cell + padZ });
    ctx.stage.shadowArea(Math.max(this.cols, this.rows) * this.cell * 0.75 + 2, 0, 0, 0);
  }
  /** Checker floor under the board. */
  floor(scene: THREE.Scene, a: number, b: number, gap = 0.04, h = 0.1): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const t = box(this.cell - gap, h, this.cell - gap, (c + r) % 2 ? a : b, 0.05); t.position.set(this.x(c), -h / 2, this.z(r)); t.castShadow = false; scene.add(t); out.push(t);
    }
    return out;
  }
}

type Ease = (t: number) => number;
export const easeOut: Ease = (t) => 1 - (1 - t) ** 3;
export const easeBack: Ease = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
/** Tweens and one-shot particles. Call update(dt) once per frame. */
export class Fx {
  private tw: { o: any; from: Record<string, number>; to: Record<string, number>; t: number; d: number; ease: Ease; done?: () => void }[] = [];
  private bits: { m: THREE.Mesh; v: THREE.Vector3; t: number; life: number }[] = [];
  private timers: { t: number; f: () => void }[] = [];
  constructor(private scene: THREE.Scene) {}
  /** Moves numeric fields of `o` to new values over `d` seconds. */
  to(o: any, to: Record<string, number>, d = 0.2, ease: Ease = easeOut, done?: () => void): void {
    this.tw = this.tw.filter((w) => w.o !== o || !Object.keys(to).some((k) => k in w.to));
    const from: Record<string, number> = {}; for (const k in to) from[k] = o[k];
    this.tw.push({ o, from, to, t: 0, d: Math.max(0.001, d), ease, done });
  }
  after(t: number, f: () => void): void { this.timers.push({ t, f }); }
  burst(x: number, y: number, z: number, color: number, n = 8, speed = 4): void {
    for (let i = 0; i < n; i++) {
      const m = ball(0.09 + Math.random() * 0.06, mat(color, { emissive: color }), 0); m.castShadow = false; m.position.set(x, y, z); this.scene.add(m);
      const a = Math.random() * 6.283, s = speed * (0.4 + Math.random() * 0.6);
      this.bits.push({ m, v: new THREE.Vector3(Math.cos(a) * s, 2 + Math.random() * 3, Math.sin(a) * s), t: 0, life: 0.5 + Math.random() * 0.2 });
    }
  }
  get busy(): boolean { return this.tw.length > 0 || this.timers.length > 0; }
  update(dt: number): void {
    for (let i = this.tw.length - 1; i >= 0; i--) {
      const w = this.tw[i]; w.t += dt; const k = w.ease(Math.min(1, w.t / w.d));
      for (const key in w.to) w.o[key] = w.from[key] + (w.to[key] - w.from[key]) * k;
      if (w.t >= w.d) { this.tw.splice(i, 1); w.done?.(); }
    }
    for (let i = this.timers.length - 1; i >= 0; i--) { const t = this.timers[i]; if ((t.t -= dt) <= 0) { this.timers.splice(i, 1); t.f(); } }
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i]; b.t += dt; b.v.y -= 12 * dt; b.m.position.addScaledVector(b.v, dt); b.m.scale.setScalar(Math.max(0.01, 1 - b.t / b.life));
      if (b.t >= b.life) { this.scene.remove(b.m); b.m.geometry.dispose(); this.bits.splice(i, 1); }
    }
  }
}
/** Shuffles in place with the game's own random source. */
export function shuffle<T>(a: T[], rand: () => number): T[] { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const pickOne = <T>(a: readonly T[], rand: () => number): T => a[Math.floor(rand() * a.length)];

/** A small low-poly person, about 1.3 tall, facing -z. `step(t)` swings the legs and arms. */
export function person(color: number, skin = 0xf2c9a0): THREE.Group & { step(t: number): void } {
  const g = new THREE.Group() as THREE.Group & { step(t: number): void };
  const body = box(0.5, 0.6, 0.34, color, 0.12); body.position.y = 0.72;
  const head = ball(0.24, skin, 1); head.position.y = 1.22;
  const limbs = [-1, 1].map((s) => { const leg = box(0.18, 0.44, 0.2, 0x2b2540, 0.06); leg.position.set(s * 0.13, 0.22, 0); const arm = box(0.13, 0.4, 0.15, skin, 0.05); arm.position.set(s * 0.33, 0.74, 0); g.add(leg, arm); return { leg, arm, s }; });
  g.add(body, head);
  g.step = (t) => { for (const l of limbs) { const a = Math.sin(t) * 0.8 * l.s; l.leg.position.z = Math.sin(a) * 0.22; l.leg.position.y = 0.22 + Math.max(0, Math.cos(t) * l.s) * 0.1; l.arm.position.z = -Math.sin(a) * 0.2; } };
  return g;
}

const bannerCache = new Map<string, { t: THREE.CanvasTexture; ratio: number }>();
function bannerTex(text: string, color: string) { const key = text + '|' + color; let e = bannerCache.get(key); if (!e) { const c = document.createElement('canvas'), g = c.getContext('2d')!, font = '700 44px "Fredoka Variable", "Fredoka", system-ui, sans-serif'; g.font = font; c.width = Math.max(16, Math.ceil(g.measureText(text).width) + 12); c.height = 64; const g2 = c.getContext('2d')!; g2.font = font; g2.fillStyle = color; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText(text, c.width / 2, 34); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.shared = true; e = { t, ratio: c.width / c.height }; bannerCache.set(key, e); } return e; }
/** A line of text of any length, lying on the ground. `h` is the height of the line in world units. */
export function banner(text: string, h = 0.5, color = '#ffffff'): THREE.Mesh { const e = bannerTex(text, color), m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: e.t, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.scale.set(h * e.ratio, h, 1); m.userData.text = text + color; m.userData.h = h; return m; }
export function setBanner(m: THREE.Mesh, text: string, color = '#ffffff'): void { if (m.userData.text === text + color) return; const e = bannerTex(text, color); (m.material as THREE.MeshBasicMaterial).map = e.t; (m.material as THREE.MeshBasicMaterial).needsUpdate = true; m.scale.set(m.userData.h * e.ratio, m.userData.h, 1); m.userData.text = text + color; }
