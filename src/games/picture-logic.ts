import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, cone, cyl, mat } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, label, shuffle } from '../engine/kit';

// Picture Logic. Work out which squares are filled from the number clues.
//  pixel-orchard  row and column clues give the lengths of the filled runs
//  colour-pixels  the same with coloured runs
//  mine-meadow    numbers count the hidden mines next to them
//  hex-mines      the same on six-sided tiles
//  island-logic   each number counts the land squares around and under it
export default function create(ctx: Ctx): Game { const V = ctx.variant; return V === 'mine-meadow' || V === 'hex-mines' ? mines(ctx) : V === 'island-logic' ? islands(ctx) : nonogram(ctx); }
const ART: [string, number][] = [['.XX..XX.XXXXXXXXXXXXXXXXXXXXXXXX.XXXXXX...XXXX.....XX...........', 3], ['...XX.....XXXX...XXXXXX.XXXXXXXX.XXXXXX....XX......XX.....XXXX..', 5], ['...XX.....XXXX...XXXXXX.XXXXXXXX.X.XX.X..X.XX.X..XXX.XX..XXXXXX.', 4], ['..XXXX...XXXXXX.XX.XX.XXXXXXXXXX...XX......XX.....XXXX..........', 4], ['..........XX...X.XXXX.XXXX.XXXXXXXXXXXXX.XXXX.XX..XX...X........', 4]];
function nonogram(ctx: Ctx): Game {
  const { scene } = ctx, colour = ctx.variant === 'colour-pixels', fx = new Fx(scene), g = new THREE.Group(), SIZES = [5, 8]; scene.add(g);
  const COL = [0, colour ? P.coral : P.ink, P.leaf, P.sky];
  let N = 5, S = 1, sol: number[] = [], cur: number[] = [], tiles: THREE.Mesh[] = [], round = 0, mistakes = 0, over = false, tool = 1, useBot = false, botT = 1, wait = 0, x0 = 0, z0 = 0, lastCell = -1;
  const names = colour ? ['c1', 'c2', 'x'] : ['c1', 'x'];
  const btn = ctx.buttons(colour ? [{ id: 'c1', label: 'Red' }, { id: 'c2', label: 'Green' }, { id: 'x', label: 'Cross' }] : [{ id: 'c1', label: 'Fill' }, { id: 'x', label: 'Cross' }], (id) => { tool = id === 'x' ? 0 : id === 'c1' ? 1 : 2; names.forEach((n) => btn.set(n, { active: n === id })); }); btn.set('c1', { active: true });
  const cx = (c: number) => x0 + c * S, cz = (r: number) => z0 + r * S;
  const runs = (line: number[]) => { const out: [number, number][] = []; let k = 0; while (k < line.length) { if (!line[k]) { k++; continue; } let j = k; while (j < line.length && line[j] === line[k]) j++; out.push([j - k, line[k]]); k = j; } return out; };
  const build = () => { g.clear(); N = SIZES[round]; if (N === 5) { do sol = Array.from({ length: 25 }, () => (ctx.rand() < 0.6 ? (colour && ctx.rand() < 0.4 ? 2 : 1) : 0)); while (sol.filter(Boolean).length < 10); } else { const [a, split] = ART[Math.floor(ctx.rand() * ART.length)], flip = ctx.rand() < 0.5; sol = Array.from({ length: 64 }, (_, i) => { const r = Math.floor(i / 8), c = flip ? 7 - (i % 8) : i % 8; return a[r * 8 + c] === 'X' ? (colour && r >= split ? 2 : 1) : 0; }); }
    cur = Array(N * N).fill(-1); mistakes = 0; S = N === 5 ? 1.25 : 0.86; const M = Math.ceil(N / 2) * S * 0.52; x0 = -((N - 1) * S) / 2 + M / 2; z0 = -((N - 1) * S) / 2 + M / 2;
    const base = box(N * S + 0.2, 0.2, N * S + 0.2, P.bark, 0.05); base.position.set(x0 + (N - 1) * S / 2, -0.12, z0 + (N - 1) * S / 2); g.add(base);
    tiles = sol.map((_, i) => { const t = box(S - 0.06, 0.16, S - 0.06, mat(P.cream).clone(), 0.04); t.position.set(cx(i % N), 0.06, cz(Math.floor(i / N))); g.add(t); return t; });
    for (let k = 0; k < N; k++) { const rr = runs(sol.slice(k * N, k * N + N)), cc = runs(Array.from({ length: N }, (_, q) => sol[q * N + k])); const put = (list: [number, number][], row: boolean) => { const L = list.length ? list : [[0, 1] as [number, number]]; L.forEach(([n, c], j) => { const l = label(String(n), S * 0.62, colour ? (c === 2 ? '#2e8b3d' : '#d9483b') : '#ffffff'); const off = (L.length - j) * S * 0.52 + S * 0.12; l.position.set(row ? cx(0) - S / 2 - off + S * 0.2 : cx(k), 0.02, row ? cz(k) : cz(0) - S / 2 - off + S * 0.2); g.add(l); }); }; put(rr, true); put(cc, false); } };
  const paint = (i: number) => { const v = cur[i], t = tiles[i], m = t.material as THREE.MeshStandardMaterial; m.color.setHex(v > 0 ? COL[v] : v === 0 ? 0xd9cdb0 : P.cream); t.scale.y = v > 0 ? 2.2 : 1; t.position.y = v > 0 ? 0.16 : 0.06; };
  const mark = (i: number, v: number) => { if (cur[i] !== -1 || over || wait > 0) return; if (sol[i] === v) { cur[i] = v; if (v) ctx.addScore(2); ctx.sfx('tap', v ? 1.2 : 0.8); } else { cur[i] = sol[i]; mistakes++; ctx.sfx('hit'); ctx.buzz(40); if (mistakes >= 4) { paint(i); over = true; ctx.end({ won: false, note: 'Four wrong squares.' }); return; } } paint(i);
    if (sol.every((s, j) => !s || cur[j] === s)) { cur = sol.slice(); cur.forEach((_, j) => paint(j)); ctx.addScore(40 - mistakes * 5); ctx.sfx('win'); wait = 1.6; } };
  build();
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input, span = N * S + Math.ceil(N / 2) * S * 0.52; ctx.stage.setView({ target: [0, 0, 0.2], dir: [0, 1, 0.3], width: span + 0.8, height: span + 4.4 }); ctx.stage.shadowArea(12, 0, 0, 0);
      if (over) return; if (wait > 0) { wait -= dt; if (wait <= 0) { round++; if (round >= SIZES.length) { over = true; ctx.end({ won: true, note: 'Both pictures revealed.' }); return; } ctx.toast('A bigger picture'); build(); } return; }
      if (!useBot && inp.down) { const p = inp.ground(0.1); if (p) { const c = Math.round((p.x - x0) / S), r = Math.round((p.z - z0) / S), i = c + r * N; if (c >= 0 && r >= 0 && c < N && r < N && i !== lastCell) { lastCell = i; mark(i, tool); } } } if (!inp.down) lastCell = -1;
      ctx.info(`Picture ${round + 1}/${SIZES.length}  ·  Mistakes ${mistakes}/4`);
    },
    bot(dt) { useBot = true; if (over || wait > 0) return; botT -= dt; if (botT > 0) return; botT = 0.12; const open = cur.map((v, i) => (v === -1 && sol[i] ? i : -1)).filter((i) => i >= 0); if (!open.length) return; const i = open[Math.floor(ctx.rand() * open.length)]; if (!ctx.attract && ctx.rand() < 0.04) { const e = cur.findIndex((v, j) => v === -1 && !sol[j]); if (e >= 0) { mark(e, 1); return; } } mark(i, sol[i]); },
  };
}
function mines(ctx: Ctx): Game {
  const { scene } = ctx, hex = ctx.variant === 'hex-mines', fx = new Fx(scene), g = new THREE.Group(), W = 8, H = 10, S = 1.1, NM = hex ? 13 : 12; scene.add(g);
  let mine: boolean[] = [], open: boolean[] = [], flag: boolean[] = [], tiles: THREE.Object3D[] = [], lives = 3, over = false, started = false, flagMode = false, useBot = false, botT = 1;
  const btn = ctx.buttons([{ id: 'dig', label: 'Dig' }, { id: 'flag', label: 'Flag' }], (id) => { flagMode = id === 'flag'; btn.set('dig', { active: !flagMode }); btn.set('flag', { active: flagMode }); }); btn.set('dig', { active: true });
  const px = (i: number) => ((i % W) - (W - 1) / 2 + (hex ? (Math.floor(i / W) % 2 ? 0.25 : -0.25) : 0)) * S, pz = (i: number) => (Math.floor(i / W) - (H - 1) / 2) * S * (hex ? 0.87 : 1);
  const nb = (i: number): number[] => { const c = i % W, r = Math.floor(i / W), out: number[] = [], d = hex ? (r % 2 ? [[-1, 0], [1, 0], [0, -1], [1, -1], [0, 1], [1, 1]] : [[-1, 0], [1, 0], [0, -1], [-1, -1], [0, 1], [-1, 1]]) : [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]; for (const [dx, dy] of d) { const x = c + dx, y = r + dy; if (x >= 0 && y >= 0 && x < W && y < H) out.push(x + y * W); } return out; };
  const count = (i: number) => nb(i).filter((j) => mine[j]).length;
  const draw = (i: number) => { g.remove(tiles[i]); const o = new THREE.Group(); if (!open[i]) { const b = hex ? cyl(S * 0.54, S * 0.54, 0.4, (i % W + Math.floor(i / W)) % 2 ? 0x7ccf8a : 0x8fd99a, 6) : box(S - 0.06, 0.4, S - 0.06, (i % W + Math.floor(i / W)) % 2 ? 0x7ccf8a : 0x8fd99a, 0.08); b.position.y = 0.2; o.add(b); if (flag[i]) { const f = cone(0.2, 0.45, P.coral, 4); f.position.y = 0.6; o.add(f); } } else { const b = hex ? cyl(S * 0.54, S * 0.54, 0.1, 0xe8d8b0, 6) : box(S - 0.06, 0.1, S - 0.06, 0xe8d8b0, 0.03); b.position.y = 0.05; b.castShadow = false; o.add(b); if (mine[i]) { const m = cyl(0.25, 0.25, 0.25, P.ink, 8); m.position.y = 0.2; o.add(m); } else { const n = count(i); if (n) { const l = label(String(n), S * 0.7, ['', '#1f6fd0', '#2e8b3d', '#d9483b', '#7a3fb5', '#a0522d', '#00838f', '#2b2540', '#555'][n]); l.position.y = 0.11; o.add(l); } } } o.position.set(px(i), 0, pz(i)); g.add(o); tiles[i] = o; };
  const reset = () => { mine = Array(W * H).fill(false); open = Array(W * H).fill(false); flag = Array(W * H).fill(false); started = false; g.clear(); tiles = []; for (let i = 0; i < W * H; i++) draw(i); };
  const dig = (i: number) => { if (over || open[i] || flag[i]) return; if (!started) { started = true; const safe = new Set([i, ...nb(i)]); let n = 0; while (n < NM) { const k = Math.floor(ctx.rand() * W * H); if (!mine[k] && !safe.has(k)) { mine[k] = true; n++; } } }
    if (mine[i]) { open[i] = true; draw(i); lives--; ctx.sfx('lose'); ctx.buzz(80); ctx.stage.shake(0.2, 0.25); fx.burst(px(i), 0.4, pz(i), P.coral, 12); if (lives <= 0) { over = true; mine.forEach((m, j) => { if (m) { open[j] = true; draw(j); } }); ctx.end({ won: false, note: 'Three mines set off.' }); } else ctx.toast(`Mine! ${lives} lives left`); return; }
    const st = [i]; let n = 0; while (st.length) { const k = st.pop()!; if (open[k] || flag[k]) continue; open[k] = true; n++; draw(k); if (count(k) === 0) st.push(...nb(k)); } ctx.addScore(n); ctx.sfx('tap', 1 + Math.min(n, 10) * 0.05);
    if (open.every((o, j) => o || mine[j])) { over = true; ctx.addScore(50 + lives * 20); ctx.sfx('win'); ctx.end({ won: true, note: 'Every safe square uncovered.' }); } };
  const toggle = (i: number) => { if (open[i] || over) return; flag[i] = !flag[i]; draw(i); ctx.sfx('blip'); };
  reset();
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; ctx.stage.setView({ target: [0, 0, 0.3], dir: [0, 1, 0.35], width: W * S + 1.2, height: H * S * (hex ? 0.87 : 1) + 4.6 }); ctx.stage.shadowArea(12, 0, 0, 0);
      if (over) return; if (inp.hit('KeyF')) { flagMode = !flagMode; btn.set('dig', { active: !flagMode }); btn.set('flag', { active: flagMode }); }
      if (!useBot && inp.tap) { const p = inp.ground(0.3); if (p) { let bi = -1, bd = S * 0.62; for (let i = 0; i < W * H; i++) { const d = Math.hypot(p.x - px(i), p.z - pz(i)); if (d < bd) { bd = d; bi = i; } } if (bi >= 0) (flagMode ? toggle : dig)(bi); } }
      ctx.info(`Mines ${NM - flag.filter(Boolean).length - mine.filter((m, i) => m && open[i]).length}  ·  Lives ${lives}`);
    },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = 0.12; if (!started) { dig(Math.floor(W * H / 2) + 3); return; }
      for (let i = 0; i < W * H; i++) { if (!open[i] || mine[i]) continue; const ns = nb(i), hid = ns.filter((j) => !open[j] && !flag[j]), fl = ns.filter((j) => flag[j] || (open[j] && mine[j])).length, n = count(i); if (!hid.length) continue; if (n === fl) { dig(hid[0]); return; } if (n - fl === hid.length) { toggle(hid[0]); return; } }
      const hid = open.map((o, i) => (!o && !flag[i] ? i : -1)).filter((i) => i >= 0); if (hid.length) dig(hid[Math.floor(ctx.rand() * hid.length)]); },
  };
}
function islands(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene), g = new THREE.Group(), SIZES = [5, 6]; scene.add(g);
  let N = 5, S = 1.5, sol: boolean[] = [], clue: (number | null)[] = [], cur: number[] = [], tiles: THREE.Mesh[] = [], round = 0, mistakes = 0, over = false, tool = 1, useBot = false, botT = 1, wait = 0, lastCell = -1;
  const btn = ctx.buttons([{ id: 'land', label: 'Land' }, { id: 'sea', label: 'Sea' }], (id) => { tool = id === 'land' ? 1 : 0; btn.set('land', { active: tool === 1 }); btn.set('sea', { active: tool === 0 }); }); btn.set('land', { active: true });
  const x = (i: number) => ((i % N) - (N - 1) / 2) * S, z = (i: number) => (Math.floor(i / N) - (N - 1) / 2) * S;
  const around = (i: number): number[] => { const c = i % N, r = Math.floor(i / N), out: number[] = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = c + dx, b = r + dy; if (a >= 0 && b >= 0 && a < N && b < N) out.push(a + b * N); } return out; };
  // Counts the ways to colour the grid that satisfy every clue (stops at two).
  const ways = (cl: (number | null)[]): number => { const gr: number[] = Array(N * N).fill(-1); const ok = (): boolean => { for (let i = 0; i < N * N; i++) { const k = cl[i]; if (k === null) continue; let land = 0, unk = 0; for (const j of around(i)) { if (gr[j] === 1) land++; else if (gr[j] === -1) unk++; } if (land > k || land + unk < k) return false; } return true; }; const rec = (i: number): number => { if (i === N * N) return 1; let n = 0; for (const v of [1, 0]) { gr[i] = v; if (ok()) { n += rec(i + 1); if (n >= 2) break; } } gr[i] = -1; return n; }; return rec(0); };
  const build = () => { g.clear(); N = SIZES[round]; S = N === 5 ? 1.6 : 1.35; sol = Array(N * N).fill(false); for (let k = 0; k < 3 + round; k++) { let at = Math.floor(ctx.rand() * N * N); for (let s = 0; s < 3 + Math.floor(ctx.rand() * 4); s++) { sol[at] = true; const opts = [at - 1, at + 1, at - N, at + N].filter((j) => j >= 0 && j < N * N && Math.abs(j % N - at % N) <= 1); at = opts[Math.floor(ctx.rand() * opts.length)]; } }
    clue = sol.map((_, i) => around(i).filter((j) => sol[j]).length); for (const i of shuffle(Array.from({ length: N * N }, (_, k) => k), ctx.rand)) { const keep = clue[i]; clue[i] = null; if (ways(clue) !== 1) clue[i] = keep; }
    cur = Array(N * N).fill(-1); mistakes = 0; const base = box(N * S + 0.3, 0.2, N * S + 0.3, P.bark, 0.05); base.position.y = -0.12; g.add(base);
    tiles = sol.map((_, i) => { const t = box(S - 0.07, 0.2, S - 0.07, mat(P.cream).clone(), 0.05); t.position.set(x(i), 0.08, z(i)); g.add(t); if (clue[i] !== null) { const l = label(String(clue[i]), S * 0.6, '#2b2540'); l.position.set(x(i), 0.62, z(i)); l.renderOrder = 5; g.add(l); } return t; }); };
  const paint = (i: number) => { const v = cur[i], t = tiles[i]; (t.material as THREE.MeshStandardMaterial).color.setHex(v === 1 ? 0x8fd16a : v === 0 ? 0x5db7ee : P.cream); t.scale.y = v === 1 ? 2.6 : 1; t.position.y = v === 1 ? 0.24 : 0.08; };
  const mark = (i: number, v: number) => { if (cur[i] !== -1 || over || wait > 0) return; if (sol[i] === (v === 1)) { cur[i] = v; ctx.addScore(2); ctx.sfx('tap', v ? 1.2 : 0.9); } else { cur[i] = sol[i] ? 1 : 0; mistakes++; ctx.sfx('hit'); ctx.buzz(40); if (mistakes >= 3) { paint(i); over = true; ctx.end({ won: false, note: 'Three wrong squares.' }); return; } } paint(i); if (cur.every((q) => q !== -1)) { ctx.addScore(40 - mistakes * 10); ctx.sfx('win'); wait = 1.4; } };
  build();
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; ctx.stage.setView({ target: [0, 0, 0.2], dir: [0, 1, 0.3], width: N * S + 0.9, height: N * S + 4.6 }); ctx.stage.shadowArea(12, 0, 0, 0);
      if (over) return; if (wait > 0) { wait -= dt; if (wait <= 0) { round++; if (round >= SIZES.length) { over = true; ctx.end({ won: true, note: 'Both maps charted.' }); return; } ctx.toast('A bigger map'); build(); } return; }
      if (!useBot && inp.down) { const p = inp.ground(0.2); if (p) { const c = Math.round(p.x / S + (N - 1) / 2), r = Math.round(p.z / S + (N - 1) / 2), i = c + r * N; if (c >= 0 && r >= 0 && c < N && r < N && i !== lastCell) { lastCell = i; mark(i, tool); } } } if (!inp.down) lastCell = -1;
      ctx.info(`Map ${round + 1}/${SIZES.length}  ·  Left ${cur.filter((v) => v === -1).length}  ·  Mistakes ${mistakes}/3`);
    },
    bot(dt) { useBot = true; if (over || wait > 0) return; botT -= dt; if (botT > 0) return; botT = 0.15; const open = cur.map((v, i) => (v === -1 ? i : -1)).filter((i) => i >= 0); if (!open.length) return; const i = open[Math.floor(ctx.rand() * open.length)]; mark(i, (sol[i] ? 1 : 0) ^ (!ctx.attract && ctx.rand() < 0.04 ? 1 : 0)); },
  };
}
