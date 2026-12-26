import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, Grid, label, setLabel, shuffle, tile, tileBody, tileLabel } from '../engine/kit';

// Number Grid. Tap a square, then a number. Every row and column holds each number once.
//  sudoku-grove        nine by nine with three-by-three boxes
//  mini-sudoku-sprint  six by six against the clock
//  killer-cages        coloured cages must add up to the small number
//  skyscraper-grid     edge numbers say how many towers you can see from there
//  greater-grid        arrows between squares point at the smaller number
interface Rules { cageOf?: number[]; sums?: number[]; top?: number[]; bot?: number[]; left?: number[]; right?: number[]; lt?: [number, number][] }
function makeSolver(N: number, bw: number, bh: number, R: Rules) {
  const cells = R.cageOf ? R.sums!.map((_, k) => R.cageOf!.map((c, i) => (c === k ? i : -1)).filter((i) => i >= 0)) : [];
  const seen = (line: number[]) => { let m = 0, n = 0; for (const v of line) if (v > m) { m = v; n++; } return n; };
  const extra = (g: number[], i: number): boolean => { const r = Math.floor(i / N), c = i % N;
    if (R.cageOf) { const k = R.cageOf[i]; let s = 0, full = true; for (const j of cells[k]) { if (g[j]) s += g[j]; else full = false; } if (full ? s !== R.sums![k] : s >= R.sums![k]) return false; }
    if (R.top) { const row = g.slice(r * N, r * N + N); if (!row.includes(0) && (seen(row) !== R.left![r] || seen(row.reverse()) !== R.right![r])) return false; const col = Array.from({ length: N }, (_, k) => g[k * N + c]); if (!col.includes(0) && (seen(col) !== R.top[c] || seen(col.reverse()) !== R.bot![c])) return false; }
    if (R.lt) for (const [a, b] of R.lt) if ((a === i || b === i) && g[a] && g[b] && g[a] >= g[b]) return false;
    return true; };
  const cands = (g: number[], i: number): number[] => { const r = Math.floor(i / N), c = i % N, used = new Set<number>(); for (let k = 0; k < N; k++) { used.add(g[r * N + k]); used.add(g[k * N + c]); } if (bw) { const br = Math.floor(r / bh) * bh, bc = Math.floor(c / bw) * bw; for (let a = 0; a < bh; a++) for (let b = 0; b < bw; b++) used.add(g[(br + a) * N + bc + b]); } const out: number[] = []; for (let v = 1; v <= N; v++) if (!used.has(v)) out.push(v); return out; };
  const run = (g: number[], limit: number, rand?: () => number): number => { let bi = -1, bc: number[] = []; for (let i = 0; i < N * N; i++) if (!g[i]) { const c = cands(g, i); if (bi < 0 || c.length < bc.length) { bi = i; bc = c; if (c.length <= 1) break; } } if (bi < 0) return 1; if (rand) shuffle(bc, rand); let n = 0; for (const v of bc) { g[bi] = v; if (extra(g, bi)) { n += run(g, limit - n, rand); if (n >= limit) { if (!rand) g[bi] = 0; return n; } } } g[bi] = 0; return n; };
  return { count: (g: number[]) => run(g.slice(), 2), fill: (g: number[], rand: () => number) => run(g, 1, rand) };
}
export default function create(ctx: Ctx): Game {
  const { scene } = ctx, V = ctx.variant, killer = V === 'killer-cages', sky = V === 'skyscraper-grid', greater = V === 'greater-grid', sprint = V === 'mini-sudoku-sprint', fx = new Fx(scene), g = new THREE.Group(); scene.add(g); if (sky) scene.add(slab(60, 60, 0x6fb86a, -0.3));
  const SIZES = V === 'sudoku-grove' ? [9] : sprint ? [6] : [4, 5], MAXM = V === 'sudoku-grove' ? 5 : 3;
  let N = 9, S = 1, grid = new Grid(9, 9, 1), sol: number[] = [], cur: number[] = [], given: boolean[] = [], tiles: THREE.Group[] = [], pad: THREE.Group[] = [], sel = -1, round = 0, mistakes = 0, over = false, useBot = false, botT = 1, wait = 0, time = 200, R: Rules = {}; const selM = box(1, 0.06, 1, mat(P.coral, { opacity: 0.55 }), 0.05); selM.castShadow = false; scene.add(selM);
  const CAGE = [0xffd6d6, 0xd6ecff, 0xd9f7d6, 0xfff1b8, 0xe6d9ff, 0xffe0c2, 0xcff3ee, 0xf3d6ee];
  const build = () => { g.clear(); N = SIZES[round]; S = Math.min(1.7, 9.2 / N); grid = new Grid(N, N, S); const bw = N === 9 ? 3 : N === 6 ? 3 : 0, bh = N === 9 ? 3 : N === 6 ? 2 : 0; sol = Array(N * N).fill(0); makeSolver(N, bw, bh, {}).fill(sol, ctx.rand); R = {}; given = Array(N * N).fill(false); const order = shuffle(Array.from({ length: N * N }, (_, i) => i), ctx.rand);
    if (killer) { const cageOf = Array(N * N).fill(-1); let k = 0; for (const i of order) { if (cageOf[i] >= 0) continue; cageOf[i] = k; let size = 1 + Math.floor(ctx.rand() * 3), at = i; while (--size > 0) { const nb = [at - 1, at + 1, at - N, at + N].filter((j) => j >= 0 && j < N * N && cageOf[j] < 0 && (Math.abs(j % N - at % N) + Math.abs(Math.floor(j / N) - Math.floor(at / N)) === 1)); if (!nb.length) break; at = nb[Math.floor(ctx.rand() * nb.length)]; cageOf[at] = k; } k++; } R = { cageOf, sums: Array.from({ length: k }, (_, c) => cageOf.reduce((a: number, q: number, i: number) => a + (q === c ? sol[i] : 0), 0)) }; }
    if (sky) { const vis = (l: number[]) => { let m = 0, n = 0; for (const v of l) if (v > m) { m = v; n++; } return n; }, row = (r: number) => sol.slice(r * N, r * N + N), col = (c: number) => Array.from({ length: N }, (_, q) => sol[q * N + c]); R = { top: Array.from({ length: N }, (_, c) => vis(col(c))), bot: Array.from({ length: N }, (_, c) => vis(col(c).reverse())), left: Array.from({ length: N }, (_, r) => vis(row(r))), right: Array.from({ length: N }, (_, r) => vis(row(r).reverse())) }; }
    if (greater) { const all: [number, number][] = []; for (let i = 0; i < N * N; i++) { if (i % N < N - 1) all.push(sol[i] < sol[i + 1] ? [i, i + 1] : [i + 1, i]); if (i + N < N * N) all.push(sol[i] < sol[i + N] ? [i, i + N] : [i + N, i]); } shuffle(all, ctx.rand); R = { lt: all.slice(0, Math.floor(all.length * 0.55)) }; }
    const S2 = makeSolver(N, bw, bh, R);
    if (killer || sky || greater) { const puzzle = () => sol.map((v, i) => (given[i] ? v : 0)); let oi = 0; while (S2.count(puzzle()) !== 1 && oi < order.length) given[order[oi++]] = true; }
    else { given.fill(true); const target = N === 9 ? 38 : 14; let left = N * N; for (const i of order) { if (left <= target) break; given[i] = false; if (S2.count(sol.map((v, j) => (given[j] ? v : 0))) !== 1) given[i] = true; else left--; } }
    cur = sol.map((v, i) => (given[i] ? v : 0)); mistakes = 0; sel = -1;
    const base = box(N * S + 0.3, 0.2, N * S + 0.3, sky ? 0x9c8b6c : P.ink, 0.06); base.position.y = -0.12; g.add(base);
    tiles = sol.map((_, i) => { const t = tile(S - 0.07, 0.16, S - 0.07, killer ? CAGE[R.cageOf![i] % CAGE.length] : given[i] ? 0xf1e6cc : P.white, ''); tileBody(t).material = (tileBody(t).material as THREE.Material).clone(); t.position.set(grid.x(i % N), 0, grid.z(Math.floor(i / N))); g.add(t); return t; });
    if (bw) for (let k = 1; k < N; k++) { if (k % bw === 0) { const l = box(0.09, 0.2, N * S, P.ink, 0); l.position.set(grid.x(k) - S / 2, 0.1, 0); l.castShadow = false; g.add(l); } if (k % bh === 0) { const l = box(N * S, 0.2, 0.09, P.ink, 0); l.position.set(0, 0.1, grid.z(k) - S / 2); l.castShadow = false; g.add(l); } }
    if (killer) R.sums!.forEach((sum, k) => { const first = R.cageOf!.indexOf(k), l = label(String(sum), S * 0.36, '#7a4b2a'); l.position.set(grid.x(first % N) - S * 0.28, 0.18, grid.z(Math.floor(first / N)) - S * 0.28); g.add(l); const cs = R.cageOf!; for (let i = 0; i < N * N; i++) if (cs[i] === k) { if (i % N < N - 1 && cs[i + 1] !== k) { const w = box(0.07, 0.22, S, P.ink, 0); w.position.set(grid.x(i % N) + S / 2, 0.1, grid.z(Math.floor(i / N))); w.castShadow = false; g.add(w); } if (i + N < N * N && cs[i + N] !== k) { const w = box(S, 0.22, 0.07, P.ink, 0); w.position.set(grid.x(i % N), 0.1, grid.z(Math.floor(i / N)) + S / 2); w.castShadow = false; g.add(w); } } });
    if (sky) for (let k = 0; k < N; k++) for (const [arr, x, z] of [[R.top!, grid.x(k), grid.z(0) - S * 0.85], [R.bot!, grid.x(k), grid.z(N - 1) + S * 0.85], [R.left!, grid.x(0) - S * 0.85, grid.z(k)], [R.right!, grid.x(N - 1) + S * 0.85, grid.z(k)]] as const) { const l = label(String(arr[k]), S * 0.6, '#ffffff'); l.position.set(x, 0.02, z); g.add(l); }
    if (greater) for (const [a, b] of R.lt!) { const horiz = Math.abs(a - b) === 1, lo = Math.min(a, b), l = label(horiz ? (a < b ? '<' : '>') : a < b ? '<' : '>', S * 0.42, '#c0392b'); l.position.set(grid.x(lo % N) + (horiz ? S / 2 : 0), 0.3, grid.z(Math.floor(lo / N)) + (horiz ? 0 : S / 2)); if (!horiz) l.rotation.z = -Math.PI / 2; g.add(l); }
    pad = Array.from({ length: N }, (_, k) => { const t = tile(S - 0.1, 0.25, S - 0.1, P.sun, String(k + 1)); t.position.set(grid.x(k), 0, grid.z(N - 1) + S * (sky ? 2.25 : 1.45)); g.add(t); return t; }); refresh(); };
  const refresh = () => tiles.forEach((t, i) => { const v = cur[i]; if (sky) { const h = 0.16 + v * 0.22; tileBody(t).scale.y = h / 0.16; tileLabel(t).position.y = h + 0.01; (tileBody(t).material as THREE.MeshStandardMaterial).color.setHex(v ? [0, 0xbfe3ff, 0x9fd0f5, 0x7fbbe8, 0x5fa5da, 0x4a8fc9][v] : given[i] ? 0xf1e6cc : P.white); } setLabel(tileLabel(t), v ? String(v) : '', given[i] ? '#2b2540' : '#1f6fd0'); });
  const enter = (i: number, v: number) => { if (i < 0 || given[i] || cur[i] === sol[i] || over || wait > 0) return; if (v === sol[i]) { cur[i] = v; ctx.addScore(5); ctx.sfx('tap', 1 + v * 0.05); refresh(); if (cur.every((q, j) => q === sol[j])) { ctx.addScore(50 + (sprint ? Math.round(time / 2) : 0)); ctx.sfx('win'); wait = 1.2; } } else { mistakes++; ctx.sfx('hit'); ctx.buzz(40); const b = tileBody(tiles[i]).material as THREE.MeshStandardMaterial, old = b.color.getHex(); b.color.setHex(P.coral); fx.after(0.35, () => b.color.setHex(old)); if (mistakes >= MAXM) { over = true; ctx.end({ won: false, note: `${MAXM} wrong numbers.` }); } } };
  build();
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; ctx.stage.setView({ target: [0, 0, S * (sky ? 0.9 : 0.55)], dir: [0, 1, 0.3], width: N * S + (sky ? 2.6 : 0.7), height: N * S + S * 2 + (sky ? 5.4 : 3.6) }); ctx.stage.shadowArea(12, 0, 0, 0);
      if (over) return; if (wait > 0) { wait -= dt; if (wait <= 0) { round++; if (round >= SIZES.length) { over = true; ctx.end({ won: true, note: SIZES.length > 1 ? 'Both grids solved.' : 'Grid solved.' }); return; } ctx.toast('A bigger grid'); build(); } return; }
      if (sprint) { time -= dt; if (time <= 0) { over = true; ctx.end({ won: false, note: 'Out of time.' }); return; } }
      if (!useBot) { if (inp.tap) { const c = grid.pick(inp); if (c) { sel = c.c + c.r * N; ctx.sfx('blip'); } else { const p = inp.ground(0); if (p) { const k = Math.round(p.x / S + (N - 1) / 2); if (k >= 0 && k < N && Math.abs(p.z - pad[0].position.z) < S * 0.6) enter(sel, k + 1); } } } for (let v = 1; v <= N; v++) if (inp.hit(`Digit${v}`)) enter(sel, v); const sw = inp.swipe; if (sw && sel >= 0 && inp.keys.size) { const d = { up: -N, down: N, left: -1, right: 1 }[sw]; if (sel + d >= 0 && sel + d < N * N) sel += d; } }
      selM.visible = sel >= 0; if (sel >= 0) { selM.scale.set(S, 1, S); selM.position.set(grid.x(sel % N), sky ? 0.35 + cur[sel] * 0.22 : 0.2, grid.z(Math.floor(sel / N))); }
      ctx.info(`${sprint ? `Time ${Math.ceil(time)}  ·  ` : SIZES.length > 1 ? `Grid ${round + 1}/${SIZES.length}  ·  ` : ''}Left ${cur.filter((v) => !v).length}  ·  Mistakes ${mistakes}/${MAXM}`);
    },
    bot(dt) { useBot = true; if (over || wait > 0) return; botT -= dt; if (botT > 0) return; botT = N === 9 ? 0.25 : 0.4; const empty = cur.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0); if (!empty.length) return; sel = empty[Math.floor(ctx.rand() * empty.length)]; enter(sel, !ctx.attract && ctx.rand() < 0.03 ? (sol[sel] % N) + 1 : sol[sel]); },
  };
}
