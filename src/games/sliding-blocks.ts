import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, Grid, tile } from '../engine/kit';

// Sliding Blocks. Slide pieces out of the way.
//  parking-jam     drag cars forwards and backwards to free the red one
//  klotski-castle  shuffle the blocks until the golden king reaches the gate
//  number-slide    put the numbers in order
//  picture-slide   rebuild the picture shown above the board
//  ice-slide       swipe: the penguin glides until something stops it
export default function create(ctx: Ctx): Game { const V = ctx.variant; return V === 'number-slide' || V === 'picture-slide' ? fifteen(ctx) : V === 'ice-slide' ? ice(ctx) : blocks(ctx); }
interface Pc { x: number; y: number; w: number; h: number; main?: boolean }
type Mv = [number, number, number];
function solveBlocks(ps: Pc[], W: number, H: number, cars: boolean, gx: number, gy: number, cap = 25000): Mv[] | null {
  const shapes = [...new Set(ps.map((p) => `${p.w}${p.h}${p.main ? 'm' : ''}`))], members = shapes.map((sh) => ps.map((p, i) => (`${p.w}${p.h}${p.main ? 'm' : ''}` === sh ? i : -1)).filter((i) => i >= 0)), key = (s: number[]) => members.map((m) => m.map((i) => s[i]).sort((a, b) => a - b).join(',')).join('|'), start = ps.map((p) => p.x + p.y * W), seen = new Map<string, [string, Mv] | null>([[key(start), null]]), q: number[][] = [start], mi = ps.findIndex((p) => p.main);
  let head = 0; while (head < q.length && seen.size < cap) { const s = q[head++], k = key(s); if (s[mi] === gx + gy * W) { const out: Mv[] = []; let c = k; for (;;) { const e = seen.get(c); if (!e) break; out.unshift(e[1]); c = e[0]; } return out; }
    const occ = new Int8Array(W * H).fill(-1); s.forEach((v, i) => { const x = v % W, y = Math.floor(v / W); for (let a = 0; a < ps[i].w; a++) for (let b = 0; b < ps[i].h; b++) occ[x + a + (y + b) * W] = i; });
    for (let i = 0; i < ps.length; i++) { const p = ps[i], x = s[i] % W, y = Math.floor(s[i] / W); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (cars && ((p.w > p.h && dy) || (p.h > p.w && dx))) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx + p.w > W || ny + p.h > H) continue; let ok = true; for (let a = 0; a < p.w && ok; a++) for (let b = 0; b < p.h; b++) { const o = occ[nx + a + (ny + b) * W]; if (o !== -1 && o !== i) { ok = false; break; } } if (!ok) continue; const n = s.slice(); n[i] = nx + ny * W; const nk = key(n); if (!seen.has(nk)) { seen.set(nk, [k, [i, dx, dy]]); q.push(n); } } } }
  return null;
}
function blocks(ctx: Ctx): Game {
  const { scene } = ctx, cars = ctx.variant === 'parking-jam', W = cars ? 6 : 4, H = cars ? 6 : 5, grid = new Grid(W, H, cars ? 1.25 : 1.7), fx = new Fx(scene), g = new THREE.Group(), LEVELS = 4, C = grid.cell; scene.add(g);
  grid.floor(scene, cars ? 0x5a5f6b : 0xe9dcc0, cars ? 0x646a77 : 0xf3e8cf); const frame = box(W * C + 0.5, 0.3, H * C + 0.5, cars ? P.slate : P.bark, 0.08); frame.position.y = -0.26; scene.add(frame);
  let ps: Pc[] = [], ms: THREE.Object3D[] = [], sol: Mv[] = [], level = 0, moves = 0, par = 0, over = false, grab: { i: number; oc: number; or: number; moved: boolean } | null = null, useBot = false, botT = 1, gx = 0, gy = 0, wait = 0;
  const COLS = [P.sky, P.mint, P.sun, P.grape, P.rose, P.leaf, P.sand, P.stone, P.white, P.moss];
  const exit = cone(0.3, 0.6, P.mint, 4); scene.add(exit);
  const free = (i: number, nx: number, ny: number) => { const p = ps[i]; if (nx < 0 || ny < 0 || nx + p.w > W || ny + p.h > H) return false; return !ps.some((q, j) => j !== i && nx < q.x + q.w && nx + p.w > q.x && ny < q.y + q.h && ny + p.h > q.y); };
  const gen = () => { let best: Pc[] = [], bs: Mv[] = []; for (let t = 0; t < (cars ? 14 : 8); t++) { const list: Pc[] = []; const put = (p: Pc) => { if (p.x < 0 || p.y < 0 || p.x + p.w > W || p.y + p.h > H) return false; if (list.some((q) => p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y)) return false; list.push(p); return true; };
      if (cars) { gx = W - 2; gy = 2; put({ x: Math.floor(ctx.rand() * 2), y: 2, w: 2, h: 1, main: true }); const n = 7 + level * 2; for (let k = 0; k < 60 && list.length < n; k++) { const hz = ctx.rand() < 0.5, len = ctx.rand() < 0.3 ? 3 : 2, p = { x: Math.floor(ctx.rand() * W), y: Math.floor(ctx.rand() * H), w: hz ? len : 1, h: hz ? 1 : len }; if (hz && p.y === 2) continue; put(p); } }
      else { gx = 1; gy = 3; put({ x: 1, y: 3, w: 2, h: 2, main: true }); const blanks = 6 - Math.min(level, 2); for (let k = 0; k < 80; k++) { const r = ctx.rand(), p = r < 0.3 ? { w: 1, h: 2 } : r < 0.5 ? { w: 2, h: 1 } : { w: 1, h: 1 }; put({ x: Math.floor(ctx.rand() * W), y: Math.floor(ctx.rand() * H), ...p }); const area = list.reduce((a, q) => a + q.w * q.h, 0); if (area >= W * H - blanks) break; }
        const can = (i: number, nx: number, ny: number) => { const p = list[i]; return nx >= 0 && ny >= 0 && nx + p.w <= W && ny + p.h <= H && !list.some((q, j) => j !== i && nx < q.x + q.w && nx + p.w > q.x && ny < q.y + q.h && ny + p.h > q.y); };
        for (let k = 0; k < 4000 && list[0].y > 0; k++) { if (can(0, list[0].x, list[0].y - 1)) { list[0].y--; continue; } const i = Math.floor(ctx.rand() * list.length), [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(ctx.rand() * 4)]; if (i === 0 && dy > 0) continue; if (can(i, list[i].x + dx, list[i].y + dy)) { list[i].x += dx; list[i].y += dy; } } if (list[0].y > 1) continue; }
      const s = solveBlocks(list, W, H, cars, gx, gy, cars ? 12000 : 40000); if (s && s.length > bs.length && s.length <= 60) { best = list; bs = s; if (s.length >= (cars ? 10 + level * 4 : 8 + level * 4)) break; } }
    if (!bs.length) { best = cars ? [{ x: 0, y: 2, w: 2, h: 1, main: true }, { x: 3, y: 1, w: 1, h: 3 }] : [{ x: 1, y: 0, w: 2, h: 2, main: true }, { x: 0, y: 0, w: 1, h: 2 }, { x: 3, y: 0, w: 1, h: 2 }, { x: 1, y: 2, w: 2, h: 1 }, { x: 0, y: 2, w: 1, h: 1 }, { x: 3, y: 2, w: 1, h: 1 }, { x: 1, y: 3, w: 1, h: 1 }, { x: 2, y: 3, w: 1, h: 1 }]; bs = solveBlocks(best, W, H, cars, gx, gy) ?? []; }
    ps = best.map((p) => ({ ...p })); sol = bs; par = bs.length; moves = 0; g.clear(); let ci = 0;
    ms = ps.map((p) => { const o = new THREE.Group(), col = p.main ? (cars ? P.coral : P.sun) : COLS[ci++ % COLS.length], b = box(p.w * C - 0.1, cars ? 0.5 : 0.6, p.h * C - 0.1, col, 0.12); b.position.y = cars ? 0.3 : 0.3; o.add(b); if (cars) { const top = box(Math.max(0.5, p.w * C - 0.6), 0.25, Math.max(0.5, p.h * C - 0.6), P.white, 0.08); top.position.y = 0.62; o.add(top); } else if (p.main) { const cr = cone(0.5, 0.6, P.coral, 5); cr.position.y = 0.85; o.add(cr); } g.add(o); return o; });
    exit.position.set(cars ? grid.x(W - 1) + C * 0.8 : grid.x(1) + C / 2, 0.2, cars ? grid.z(2) : grid.z(H - 1) + C * 0.75); exit.rotation.set(cars ? 0 : Math.PI / 2, 0, cars ? -Math.PI / 2 : 0); };
  gen();
  const step = (i: number, dx: number, dy: number) => { if (!free(i, ps[i].x + dx, ps[i].y + dy)) return false; ps[i].x += dx; ps[i].y += dy; ctx.sfx('tap', 0.9); return true; };
  const check = () => { const m = ps.find((p) => p.main)!; if (m.x === gx && m.y === gy && wait <= 0) { ctx.addScore(Math.max(20, 100 - Math.max(0, moves - par) * 2)); ctx.sfx('win'); wait = 0.9; } };
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; grid.view(ctx, 0.45, 1.6, 4.5);
      ps.forEach((p, i) => { const tx = grid.x(p.x) + (p.w - 1) * C / 2, tz = grid.z(p.y) + (p.h - 1) * C / 2, m = ms[i]; m.position.x += (tx - m.position.x) * Math.min(1, dt * 20); m.position.z += (tz - m.position.z) * Math.min(1, dt * 20); });
      if (over) return; if (wait > 0) { wait -= dt; if (wait <= 0) { level++; if (level >= LEVELS) { over = true; ctx.end({ won: true, note: 'Four boards solved.' }); return; } ctx.toast(`Board ${level + 1}`); gen(); } return; }
      if (!useBot) { const c = grid.pick(inp); if (inp.justDown && c) { const i = ps.findIndex((p) => c.c >= p.x && c.c < p.x + p.w && c.r >= p.y && c.r < p.y + p.h); grab = i >= 0 ? { i, oc: c.c - ps[i].x, or: c.r - ps[i].y, moved: false } : null; }
        if (inp.down && grab && c) { const p = ps[grab.i]; for (let k = 0; k < 3; k++) { const dx = Math.sign(c.c - grab.oc - p.x), dy = Math.sign(c.r - grab.or - p.y); const okX = !(cars && p.h > p.w), okY = !(cars && p.w > p.h); if (dx && okX && step(grab.i, dx, 0)) grab.moved = true; else if (dy && okY && step(grab.i, 0, dy)) grab.moved = true; else break; } }
        if (inp.justUp && grab) { if (grab.moved) { moves++; check(); } grab = null; } }
      ctx.info(`Board ${level + 1}/${LEVELS}  ·  Moves ${moves}  ·  Par ${par}`);
    },
    bot(dt) { useBot = true; if (over || wait > 0) return; botT -= dt; if (botT > 0) return; botT = 0.14; const m = (solveBlocks(ps, W, H, cars, gx, gy, 60000) ?? sol)[0]; if (m) { step(m[0], m[1], m[2]); moves++; check(); } },
  };
}
function fifteen(ctx: Ctx): Game {
  const { scene } = ctx, pic = ctx.variant === 'picture-slide', fx = new Fx(scene), g = new THREE.Group(), LEVELS = 3; scene.add(g);
  let N = 3, grid = new Grid(3, 3, 2), cells: number[] = [], ms: (THREE.Object3D | null)[] = [], level = 0, moves = 0, over = false, hist: number[] = [], useBot = false, botT = 1, wait = 0; const frame = new THREE.Group(); scene.add(frame);
  // A small picture made of coloured squares: sky, sun, hills and a house.
  const art = (px: number, py: number, n: number): number => { const u = px / (n - 1), v = py / (n - 1); if (Math.hypot(u - 0.78, v - 0.2) < 0.14) return P.sun; if (u > 0.2 && u < 0.5 && v > 0.5 && v < 0.82) return v < 0.6 ? P.coral : u > 0.3 && u < 0.4 && v > 0.68 ? P.bark : P.cream; if (v > 0.75 + Math.sin(u * 5) * 0.06) return P.leaf; if (v > 0.6 + Math.sin(u * 4 + 1) * 0.08) return P.mint; return v < 0.3 ? 0x8fd3ff : P.sky; };
  const tileM = (v: number): THREE.Object3D => { const C = grid.cell; if (!pic) return tile(C - 0.12, 0.4, C - 0.12, v % 2 ? P.cream : P.sun, String(v + 1)); const o = new THREE.Group(), K = 4, base = box(C - 0.1, 0.3, C - 0.1, P.ink, 0.06); base.position.y = 0.15; o.add(base); const tx = v % N, ty = Math.floor(v / N), s = (C - 0.2) / K; for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) { const m = box(s, 0.1, s, art(tx * K + a, ty * K + b, N * K), 0); m.castShadow = false; m.position.set((a - (K - 1) / 2) * s, 0.34, (b - (K - 1) / 2) * s); o.add(m); } return o; };
  const slide = (i: number, quiet = false) => { const b = cells.indexOf(-1), bx = b % N, by = Math.floor(b / N), x = i % N, y = Math.floor(i / N); if (Math.abs(bx - x) + Math.abs(by - y) !== 1) return false; cells[b] = cells[i]; cells[i] = -1; [ms[b], ms[i]] = [ms[i], ms[b]]; if (!quiet) { ctx.sfx('tap'); moves++; } return true; };
  const build = () => { N = level < 2 ? 3 : 4; grid = new Grid(N, N, N === 3 ? 2 : 1.55); g.clear(); frame.clear(); const C = grid.cell, f = box(N * C + 0.4, 0.3, N * C + 0.4, P.bark, 0.08); f.position.y = -0.16; frame.add(f); cells = Array.from({ length: N * N }, (_, i) => (i === N * N - 1 ? -1 : i)); ms = cells.map((v) => { if (v < 0) return null; const m = tileM(v); g.add(m); return m; }); hist = []; let last = -1; const n = level === 0 ? 14 : level === 1 ? 30 : 50; for (let k = 0; k < n; k++) { const b = cells.indexOf(-1), opts = [b - 1, b + 1, b - N, b + N].filter((i) => i >= 0 && i < N * N && i !== last && (Math.abs(i % N - b % N) + Math.abs(Math.floor(i / N) - Math.floor(b / N)) === 1)); const i = opts[Math.floor(ctx.rand() * opts.length)]; last = b; slide(i, true); hist.push(b); } moves = 0; ms.forEach((m, i) => m?.position.set(grid.x(i % N), 0, grid.z(Math.floor(i / N))));
    if (pic) { const K = N * 4, s = 2.4 / K, ref = new THREE.Group(); for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) { const m = box(s, 0.05, s, art(a, b, K), 0); m.castShadow = false; m.position.set((a - (K - 1) / 2) * s, 0, (b - (K - 1) / 2) * s); ref.add(m); } ref.position.set(0, 0.1, grid.z(0) - C / 2 - 1.9); frame.add(ref); } };
  build();
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; grid.view(ctx, 0.4, 1.2, pic ? 7.5 : 4, pic ? -1.4 : -0.2);
      ms.forEach((m, i) => { if (!m) return; const tx = grid.x(i % N), tz = grid.z(Math.floor(i / N)); m.position.x += (tx - m.position.x) * Math.min(1, dt * 20); m.position.z += (tz - m.position.z) * Math.min(1, dt * 20); });
      if (over) return; if (wait > 0) { wait -= dt; if (wait <= 0) { level++; if (level >= LEVELS) { over = true; ctx.end({ won: true, note: 'Three boards put in order.' }); return; } ctx.toast(`Board ${level + 1}`); build(); } return; }
      if (!useBot && inp.tap) { const c = grid.pick(inp); if (c) { const i = c.c + c.r * N, b = cells.indexOf(-1); if (!slide(i)) { const bx = b % N, by = Math.floor(b / N); if (c.c === bx || c.r === by) { const d = c.c === bx ? Math.sign(c.r - by) * N : Math.sign(c.c - bx); for (let k = b + d; ; k += d) { slide(k); if (k === i) break; } } } hist = []; } }
      if (cells.every((v, i) => v === (i === N * N - 1 ? -1 : i))) { ctx.addScore(Math.max(30, 150 - moves)); ctx.sfx('win'); wait = 1; }
      ctx.info(`Board ${level + 1}/${LEVELS}  ·  Moves ${moves}`);
    },
    bot(dt) { useBot = true; if (over || wait > 0) return; botT -= dt; if (botT > 0) return; botT = 0.1; const i = hist.pop(); if (i !== undefined) slide(i); },
  };
}
function ice(ctx: Ctx): Game {
  const { scene } = ctx, W = 7, H = 9, grid = new Grid(W, H, 1.15), fx = new Fx(scene), g = new THREE.Group(), LEVELS = 6; scene.add(g); scene.add(slab(40, 40, 0xdff3ff, -0.12)); grid.floor(scene, 0xcfeaff, 0xe6f6ff);
  let rock: boolean[] = [], px = 0, py = 0, gx = 0, gy = 0, level = 0, moves = 0, par = 0, over = false, sol: number[] = [], useBot = false, botT = 1, sliding = false, wait = 0; const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const pen = new THREE.Group(), body = ball(0.38, P.ink, 1), belly = ball(0.28, P.white, 1), beak = cone(0.1, 0.2, P.sun, 4); body.position.y = 0.4; body.scale.y = 1.2; belly.position.set(0, 0.36, 0.16); beak.position.set(0, 0.55, 0.36); beak.rotation.x = Math.PI / 2; pen.add(body, belly, beak); scene.add(pen); const goal = box(0.9, 0.08, 0.9, mat(P.mint, { emissive: P.mint }), 0.05); scene.add(goal);
  const end = (x: number, y: number, d: number): [number, number] => { for (;;) { const nx = x + DX[d], ny = y + DY[d]; if (nx < 0 || ny < 0 || nx >= W || ny >= H || rock[nx + ny * W]) return [x, y]; x = nx; y = ny; if (x === gx && y === gy) return [x, y]; } };
  const solve = (): number[] | null => { const prev = new Map<number, [number, number]>([[px + py * W, [-1, -1]]]), q = [px + py * W]; while (q.length) { const c = q.shift()!; if (c === gx + gy * W) { const out: number[] = []; let k = c; while (prev.get(k)![0] >= 0) { out.unshift(prev.get(k)![1]); k = prev.get(k)![0]; } return out; } for (let d = 0; d < 4; d++) { const [x, y] = end(c % W, Math.floor(c / W), d), n = x + y * W; if (!prev.has(n)) { prev.set(n, [c, d]); q.push(n); } } } return null; };
  const build = () => { let best: number[] = [], state: [boolean[], number, number, number, number] | null = null; for (let t = 0; t < 80; t++) { rock = Array.from({ length: W * H }, () => ctx.rand() < 0.14); px = Math.floor(ctx.rand() * W); py = H - 1; gx = Math.floor(ctx.rand() * W); gy = Math.floor(ctx.rand() * 3); rock[px + py * W] = rock[gx + gy * W] = false; const s = solve(); if (s && s.length > best.length) { best = s; state = [rock.slice(), px, py, gx, gy]; if (s.length >= 4 + level) break; } } if (state) [rock, px, py, gx, gy] = state; sol = best; par = best.length; moves = 0; g.clear(); rock.forEach((r, i) => { if (!r) return; const m = box(1, 0.8, 1, 0x9fd3f0, 0.2); m.position.set(grid.x(i % W), 0.4, grid.z(Math.floor(i / W))); g.add(m); }); goal.position.set(grid.x(gx), 0.03, grid.z(gy)); pen.position.set(grid.x(px), 0, grid.z(py)); };
  build();
  const go = (d: number) => { if (sliding || over || wait > 0) return; const [x, y] = end(px, py, d); if (x === px && y === py) return; const dist = Math.abs(x - px) + Math.abs(y - py); px = x; py = y; moves++; sliding = true; pen.rotation.y = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][d]; ctx.sfx('whoosh', 1.3); fx.to(pen.position, { x: grid.x(x), z: grid.z(y) }, 0.05 + dist * 0.045, (t) => t, () => { sliding = false; ctx.sfx('thud', 1.2); if (px === gx && py === gy) { ctx.addScore(Math.max(10, 40 - Math.max(0, moves - par) * 5)); ctx.sfx('win'); wait = 0.7; } }); };
  ctx.buttons([{ id: 'reset', label: 'New board' }], () => { if (!over && !sliding) build(); });
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; grid.view(ctx, 0.5, 1, 4.4);
      if (over) return; if (wait > 0) { wait -= dt; if (wait <= 0) { level++; if (level >= LEVELS) { over = true; ctx.end({ won: true, note: 'Six ice fields crossed.' }); return; } ctx.toast(`Field ${level + 1}`); build(); } return; }
      if (!useBot) { const sw = inp.swipe; if (sw) go(['up', 'right', 'down', 'left'].indexOf(sw)); }
      ctx.info(`Field ${level + 1}/${LEVELS}  ·  Moves ${moves}  ·  Par ${par}`);
    },
    bot(dt) { useBot = true; if (over || sliding || wait > 0) return; botT -= dt; if (botT > 0) return; botT = 0.25; const d = sol.shift(); if (d !== undefined) go(d); else { sol = solve() ?? []; } },
  };
}
