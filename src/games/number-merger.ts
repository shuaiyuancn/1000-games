import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, mat, slab, textTexture } from '../engine/stage';
import { P } from '../engine/palette';
import { damp } from '../engine/rng';
import type { Swipe } from '../engine/input';

// Number Merger. Version "double-tiles": slide, merge equal tiles, and reach the target tile.
const N = 4, STEP = 1.16, TARGET = 2048;
const TILE: Record<number, number> = { 2: 0xfff4dc, 4: 0xffe3a8, 8: 0xffc145, 16: 0xffa24a, 32: 0xff8a5e, 64: 0xff6b5e, 128: 0x7ddcb8, 256: 0x4fd1a5, 512: 0x5ab4f0, 1024: 0x8f6fe8, 2048: 0x2b2540 };
interface Tile { v: number; x: number; y: number; g: THREE.Group; face: THREE.Mesh; pop: number; dead?: Tile }
type Grid = (number | 0)[][];

/** Slides a plain grid of values. Pure, so the bot can look ahead with it. */
function slide(g: Grid, dir: Swipe): { g: Grid; gain: number; moved: boolean } {
  const out: Grid = g.map((r) => [...r]); let gain = 0, moved = false;
  const dx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0, dy = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
  for (let k = 0; k < N; k++) {
    const line: number[] = [];
    for (let i = 0; i < N; i++) { const x = dx ? (dx < 0 ? i : N - 1 - i) : k, y = dy ? (dy < 0 ? i : N - 1 - i) : k; if (out[y][x]) line.push(out[y][x]); }
    const merged: number[] = [];
    for (let i = 0; i < line.length; i++) { if (line[i] === line[i + 1]) { merged.push(line[i] * 2); gain += line[i] * 2; i++; } else merged.push(line[i]); }
    for (let i = 0; i < N; i++) { const x = dx ? (dx < 0 ? i : N - 1 - i) : k, y = dy ? (dy < 0 ? i : N - 1 - i) : k, v = merged[i] ?? 0; if (out[y][x] !== v) moved = true; out[y][x] = v; }
  }
  return { g: out, gain, moved };
}

export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx;
  scene.add(slab(60, 60, 0xf2dcb8, -0.6));
  const tray = box(N * STEP + 0.5, 0.5, N * STEP + 0.5, P.wood, 0.2); tray.position.y = -0.3; scene.add(tray);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const s = box(1, 0.1, 1, 0x9a6a44, 0.12); s.position.set((x - 1.5) * STEP, -0.04, (y - 1.5) * STEP); s.castShadow = false; scene.add(s); }
  const tiles: Tile[] = [];
  let over = false, queue: Swipe[] = [], lock = 0, botT = 0.5, won = false, top = 2;
  const px = (x: number) => (x - 1.5) * STEP;
  const paint = (t: Tile) => {
    const body = t.g.children[0] as THREE.Mesh; body.material = mat(TILE[t.v] ?? P.ink);
    const dark = t.v <= 4 || (t.v >= 8 && t.v <= 16);
    (t.face.material as THREE.MeshBasicMaterial).map = textTexture(String(t.v), dark ? '#2b2540' : '#ffffff', 'rgba(0,0,0,0)', 256);
    (t.face.material as THREE.MeshBasicMaterial).needsUpdate = true;
  };
  const add = (v: number, x: number, y: number): Tile => {
    const g = new THREE.Group(), body = box(1, 0.42, 1, P.cream, 0.14); body.position.y = 0.21;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.86), new THREE.MeshBasicMaterial({ transparent: true })); face.rotation.x = -Math.PI / 2; face.position.y = 0.425;
    g.add(body, face); g.position.set(px(x), 0, px(y)); g.scale.setScalar(0.01); scene.add(g);
    const t: Tile = { v, x, y, g, face, pop: 0 }; paint(t); tiles.push(t); return t;
  };
  const grid = (): Grid => { const g: Grid = Array.from({ length: N }, () => new Array(N).fill(0)); for (const t of tiles) if (!t.dead) g[t.y][t.x] = t.v; return g; };
  const spawn = () => { const g = grid(), free: [number, number][] = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!g[y][x]) free.push([x, y]);
    if (free.length) { const [x, y] = free[Math.floor(ctx.rand() * free.length)]; add(ctx.rand() < 0.9 ? 2 : 4, x, y); } };
  const canMove = (g: Grid) => (['left', 'right', 'up', 'down'] as Swipe[]).some((d) => slide(g, d).moved);

  const move = (dir: Swipe): boolean => {
    const dx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0, dy = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
    const live = tiles.filter((t) => !t.dead).sort((a, b) => (dx ? (a.x - b.x) * -dx : (a.y - b.y) * -dy));
    const at = new Map<number, Tile>(); for (const t of live) at.set(t.x + t.y * N, t);
    const fresh = new Set<Tile>(); let moved = false, gain = 0;
    for (const t of live) {
      at.delete(t.x + t.y * N);
      let x = t.x, y = t.y;
      for (;;) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) break;
        const o = at.get(nx + ny * N);
        if (!o) { x = nx; y = ny; continue; }
        if (o.v === t.v && !fresh.has(o)) { x = nx; y = ny; t.dead = o; o.v *= 2; fresh.add(o); gain += o.v; top = Math.max(top, o.v); }
        break; }
      if (x !== t.x || y !== t.y) moved = true;
      t.x = x; t.y = y; if (!t.dead) at.set(x + y * N, t);
    }
    if (!moved) return false;
    for (const o of fresh) o.pop = 1;
    ctx.addScore(gain); ctx.sfx(gain ? 'pop' : 'tap', gain ? 0.8 + Math.log2(gain) * 0.06 : 1); if (gain) ctx.buzz(8);
    lock = 0.11; return true;
  };
  const settle = () => {
    for (let i = tiles.length - 1; i >= 0; i--) { const t = tiles[i]; if (t.dead) { scene.remove(t.g); tiles.splice(i, 1); } else if (t.pop === 1) { paint(t); } }
    spawn();
    if (!won && top >= TARGET) { won = true; over = true; ctx.end({ won: true, note: `You made the ${TARGET} tile.` }); return; }
    if (!canMove(grid())) { over = true; ctx.end({ note: `Your biggest tile was ${top}. The target is ${TARGET}.` }); }
  };
  spawn(); spawn();
  ctx.info(`Make the ${TARGET} tile`);
  stage.setView({ target: [0, 0, -0.2], dir: [0, 1, 0.5], width: N * STEP + 1.3, height: N * STEP + 4 });
  stage.shadowArea(5, 0, 0, 0);

  return {
    update(dt) {
      for (const t of tiles) {
        t.g.position.x = damp(t.g.position.x, px(t.x), 28, dt); t.g.position.z = damp(t.g.position.z, px(t.y), 28, dt);
        if (t.pop > 0 && lock <= 0) t.pop = Math.max(0, t.pop - dt * 5);
        const s = t.dead ? 1 : 1 + Math.sin(t.pop * Math.PI) * 0.18;
        t.g.scale.setScalar(damp(t.g.scale.x, s, 20, dt));
      }
      if (over) return;
      if (ctx.input.swipe && queue.length < 2) queue.push(ctx.input.swipe);
      if (lock > 0) { lock -= dt; if (lock <= 0) settle(); return; }
      const d = queue.shift(); if (d) move(d);
    },
    bot(dt) {
      if (over || lock > 0 || (botT -= dt) > 0) return;
      botT = ctx.attract ? 0.42 : 0.16;
      // One-step look-ahead: keep the board open and the big tiles in the bottom-left corner.
      const g = grid(); let best: Swipe = 'down', bs = -1e9;
      for (const d of ['down', 'left', 'right', 'up'] as Swipe[]) {
        const r = slide(g, d); if (!r.moved) continue;
        let s = r.gain * 1.2 + (d === 'up' ? -40 : d === 'right' ? -8 : 0);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = r.g[y][x]; if (!v) s += 12; else s += Math.log2(v) * (y * 1.5 + (y % 2 ? x : N - 1 - x)) * 0.6; }
        if (!ctx.attract) s += ctx.rand() * 14;
        if (s > bs) { bs = s; best = d; }
      }
      queue.push(best);
    },
  };
}
