import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, mat } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, label, shuffle } from '../engine/kit';

// Colour Sort. Tap a stack, then tap where its top should go. Like goes on like, or into an empty space.
//  potion-pour  pour liquid between bottles: the whole top layer moves
//  ring-sort    one ring at a time between poles
//  bird-sort    birds hop between branches and a full flock flies away
//  bolt-sort    nuts on bolts of different lengths
//  hidden-sort  potions whose lower layers stay hidden until uncovered
const COLS = [P.coral, P.sky, P.sun, P.mint, P.grape, P.rose, P.leaf];
function solveSort(start: number[][], caps: number[], run: boolean, fly: boolean, cap = 40000): [number, number][] | null {
  const H = Math.max(...caps), done = (t: number[], c: number) => t.length === c && c === H && t.every((v) => v === t[0]);
  const key = (ts: number[][]) => ts.map((t, i) => `${caps[i]}:${t.join('')}`).sort().join('|'), seen = new Set<string>([key(start)]);
  const goal = (ts: number[][]) => ts.every((t, i) => !t.length || (t.every((v) => v === t[0]) && (t.length === Math.min(H, caps[i]) || ts.every((q, j) => j === i || !q.includes(t[0])))));
  const stack: { ts: number[][]; path: [number, number][] }[] = [{ ts: start, path: [] }];
  while (stack.length && seen.size < cap) { const { ts, path } = stack.pop()!; if (goal(ts)) return path; if (path.length > 90) continue;
    for (let a = 0; a < ts.length; a++) { const A = ts[a]; if (!A.length || done(A, caps[a])) continue; const top = A[A.length - 1]; let n = 1; if (run) while (n < A.length && A[A.length - 1 - n] === top) n++; const uniform = A.every((v) => v === top);
      for (let b = 0; b < ts.length; b++) { if (a === b) continue; const B = ts[b], room = caps[b] - B.length; if (room <= 0 || (B.length && B[B.length - 1] !== top)) continue; if (!B.length && uniform && caps[b] >= caps[a]) continue; const k = Math.min(n, room), nt = ts.map((t) => t.slice()); for (let q = 0; q < k; q++) nt[b].push(nt[a].pop()!); if (fly && done(nt[b], caps[b])) nt[b] = []; const kk = key(nt); if (seen.has(kk)) continue; seen.add(kk); stack.push({ ts: nt, path: [...path, [a, b]] }); } } }
  return null;
}
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, rings = V === 'ring-sort', birds = V === 'bird-sort', bolts = V === 'bolt-sort', hidden = V === 'hidden-sort', run = !rings && !bolts, fx = new Fx(scene), g = new THREE.Group(), ROUNDS = 3, H = 4; scene.add(g);
  let tubes: number[][] = [], caps: number[] = [], seenU: boolean[][] = [], sel = -1, round = 0, moves = 0, over = false, wait = 0, useBot = false, botT = 0.8, plan: [number, number][] = [], T = 5, dirty = true; const pt = new THREE.Vector3();
  const cols = () => Math.min(T, birds ? 2 : 4), rowsN = () => Math.ceil(T / cols());
  const tx = (t: number) => { const c = cols(), r = Math.floor(t / c), inRow = Math.min(c, T - r * c); return ((t % c) - (inRow - 1) / 2) * (birds ? 4.4 : 2.1); }, ty = (t: number) => (rowsN() - 1 - Math.floor(t / cols())) * (birds ? 1.7 : 4.9);
  const pos = (t: number, k: number): [number, number] => (birds ? [tx(t) + (k - 1.5) * 0.85 * (t % 2 ? -1 : 1), ty(t) + 0.45] : [tx(t), ty(t) + 0.45 + k * 0.82]);
  const build = () => { const K = 3 + round; T = K + 2; for (;;) { caps = Array(T).fill(H); if (bolts) { caps[T - 1] = 2; caps[T - 2] = 3; caps.push(2); T = caps.length; } const units = shuffle(Array.from({ length: K * H }, (_, i) => Math.floor(i / H)), ctx.rand); tubes = Array.from({ length: caps.length }, () => []); let t = 0; for (const u of units) { while (tubes[t].length >= H || t >= K) t = (t + 1) % K; tubes[t].push(u); t = (t + 1) % K; } const s = solveSort(tubes, caps, run, birds); if (s && s.length >= K * 2) { plan = s; break; } if (bolts) T = K + 2; }
    seenU = tubes.map((t) => t.map((_, k) => !hidden || k === t.length - 1)); sel = -1; moves = 0; dirty = true; };
  const legal = (a: number, b: number) => { const A = tubes[a], B = tubes[b]; if (a === b || !A.length || B.length >= caps[b]) return 0; const top = A[A.length - 1]; if (B.length && B[B.length - 1] !== top) return 0; let n = 1; if (run) while (n < A.length && A[A.length - 1 - n] === top && (!hidden || seenU[a][A.length - 1 - n])) n++; return Math.min(n, caps[b] - B.length); };
  const move = (a: number, b: number) => { const n = legal(a, b); if (!n) { ctx.sfx('hit', 0.8); return false; } for (let q = 0; q < n; q++) { tubes[b].push(tubes[a].pop()!); seenU[a].pop(); seenU[b].push(true); } if (tubes[a].length) seenU[a][tubes[a].length - 1] = true; moves++; ctx.sfx(run && !birds ? 'whoosh' : 'tap', 1.2); dirty = true;
    if (birds && tubes[b].length === H && tubes[b].every((v) => v === tubes[b][0])) { const [x, y] = pos(b, 1.5); fx.burst(x, y, 0, COLS[tubes[b][0]], 14, 6); tubes[b] = []; seenU[b] = []; ctx.addScore(10); ctx.sfx('coin'); }
    const ok = tubes.every((t, i) => !t.length || (t.every((v) => v === t[0]) && (t.length === Math.min(H, caps[i]) || tubes.every((q, j) => j === i || !q.includes(t[0]))))); if (ok) { ctx.addScore(Math.max(20, 80 - moves)); ctx.sfx('win'); wait = 1.2; } return true; };
  const draw = () => { g.clear(); tubes.forEach((t, i) => { const c = caps[i], [bx, by] = [tx(i), ty(i)];
      if (birds) { const br = cyl(0.12, 0.16, 4, P.bark, 6); br.rotation.z = Math.PI / 2; br.position.set(bx, by, 0); g.add(br); }
      else if (rings || bolts) { const pole = cyl(bolts ? 0.16 : 0.1, bolts ? 0.16 : 0.1, c * 0.82 + 0.5, bolts ? P.stone : P.bark, 8), base = box(1.5, 0.2, 1.2, bolts ? P.slate : P.wood, 0.05); pole.position.set(bx, by + (c * 0.82 + 0.5) / 2, 0); base.position.set(bx, by - 0.05, 0); g.add(pole, base); }
      else { const glass = box(1.25, c * 0.82 + 0.5, 1, mat(0xffffff, { opacity: 0.22 }), 0.2); glass.castShadow = false; glass.position.set(bx, by + (c * 0.82 + 0.5) / 2, 0); g.add(glass); }
      t.forEach((u, k) => { const [x, y] = pos(i, k), lift = i === sel && k >= t.length - Math.max(1, sel >= 0 ? topRun(i) : 1) ? 0.45 : 0, show = seenU[i][k], col = show ? COLS[u] : 0x8a8f98; let m: THREE.Object3D;
        if (birds) { const o = new THREE.Group(), b = ball(0.36, col, 1), beak = cone(0.09, 0.2, P.sun, 4), e = ball(0.06, P.ink, 0); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.02, 0.38); e.position.set(0.14, 0.14, 0.3); const e2 = e.clone(); e2.position.x = -0.14; o.add(b, beak, e, e2); m = o; } else if (rings) { m = cyl(0.55, 0.55, 0.5, col, 16); } else if (bolts) { m = cyl(0.5, 0.5, 0.55, col, 6); } else { m = box(1.05, 0.8, 0.8, col, k === 0 ? 0.2 : 0.04); if (!show) { const q = label('?', 0.6, '#ffffff', true); q.position.z = 0.42; m.add(q); } }
        m.position.set(x, y + lift, 0); g.add(m); }); }); };
  const topRun = (i: number) => { const t = tubes[i]; if (!t.length) return 0; let n = 1; if (run) while (n < t.length && t[t.length - 1 - n] === t[t.length - 1] && (!hidden || seenU[i][t.length - 1 - n])) n++; return n; };
  const tap = (i: number) => { if (over || wait > 0) return; if (sel < 0) { if (tubes[i].length) { sel = i; ctx.sfx('blip'); dirty = true; } } else if (sel === i) { sel = -1; dirty = true; } else { if (!move(sel, i) && tubes[i].length) { sel = i; dirty = true; return; } sel = -1; dirty = true; } };
  build();
  ctx.buttons([{ id: 'reset', label: 'New mix' }], () => { if (!over && wait <= 0) build(); });
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input, w = birds ? 9.6 : cols() * 2.1 + 0.8, hgt = birds ? rowsN() * 1.7 + 1 : rowsN() * 4.9; stage.setView({ target: [0, hgt / 2 - 0.3, 0], dir: [0, 0.1, 1], width: w, height: hgt + 4.2 }); stage.shadowArea(12, 0, 0, 0);
      if (dirty) { draw(); dirty = false; }
      if (over) return; if (wait > 0) { wait -= dt; if (wait <= 0) { round++; if (round >= ROUNDS) { over = true; ctx.end({ won: true, note: 'Three mixes sorted.' }); return; } ctx.toast(`Mix ${round + 1}`); build(); } return; }
      if (!useBot && inp.tap && inp.wall(0, pt)) { let bi = -1, bd = 1e9; for (let i = 0; i < tubes.length; i++) { const dx = Math.abs(pt.x - tx(i)), cy = ty(i) + (birds ? 0.4 : caps[i] * 0.41 + 0.2), dy = Math.abs(pt.y - cy); if (dx < (birds ? 2.1 : 1) && dy < (birds ? 0.85 : 2.4) && dx + dy < bd) { bd = dx + dy; bi = i; } } if (bi >= 0) tap(bi); }
      ctx.info(`Mix ${round + 1}/${ROUNDS}  ·  Moves ${moves}`);
    },
    bot(dt) { useBot = true; if (over || wait > 0) return; botT -= dt; if (botT > 0) return; botT = 0.22; if (!plan.length) { plan = solveSort(tubes, caps, run && !hidden, birds) ?? []; if (!plan.length) { build(); return; } } const [a, b] = plan.shift()!; sel = -1; if (!move(a, b)) plan = []; },
  };
}
