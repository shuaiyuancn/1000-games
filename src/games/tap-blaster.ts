import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx } from '../engine/kit';

// Tap Blaster. Tap a group of touching blocks of one colour to pop it.
//  block-pop      twenty taps: big groups score far more
//  toy-pop        big groups leave boosters: rockets, bombs and colour wheels
//  rising-pop     new rows push up from below: do not let them reach the top
//  exact-pop      nothing refills: clear the whole board
//  balloon-chain  one tap: each pop sets off its neighbours of the next colour
const COL = [P.coral, P.sky, P.sun, P.mint, P.grape];
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, toy = V === 'toy-pop', rising = V === 'rising-pop', exact = V === 'exact-pop', chainV = V === 'balloon-chain', fx = new Fx(scene);
  const W = chainV ? 8 : 8, H = chainV ? 10 : rising ? 12 : 10, NC = exact ? 4 : chainV ? 4 : 5, S = 1; scene.add(slab(60, 60, 0x2b2540, -0.6)); const back = box(W + 0.4, H + 0.4, 0.3, 0x3b3350, 0.08); back.position.set(0, H / 2, -0.6); scene.add(back);
  // Cell value: 0..4 colour, 10 rocket, 11 bomb, 12 wheel. Row 0 is the bottom.
  const cells: number[] = Array(W * H).fill(-1), ms: (THREE.Object3D | null)[] = Array(W * H).fill(null), mats = COL.map((c) => mat(c)), geo = chainV ? null : null;
  void geo; const mk = (k: number): THREE.Object3D => { const m = k === 10 ? box(0.8, 0.4, 0.5, P.white, 0.1) : k === 11 ? ball(0.42, P.ink, 1) : k === 12 ? ball(0.42, P.white, 0) : chainV ? ball(0.45, mats[k], 1) : box(0.9, 0.9, 0.6, mats[k], 0.14); scene.add(m); return m; };
  const px = (c: number) => (c - (W - 1) / 2) * S, py = (r: number) => (r + 0.5) * S;
  const put = (i: number, k: number, fromY?: number) => { if (ms[i]) scene.remove(ms[i]!); cells[i] = k; if (k < 0) { ms[i] = null; return; } const m = mk(k); m.position.set(px(i % W), fromY ?? py(Math.floor(i / W)), 0); ms[i] = m; };
  const rndK = () => Math.floor(ctx.rand() * NC);
  for (let i = 0; i < W * H; i++) if (!rising || Math.floor(i / W) < 5) put(i, rndK());
  let taps = chainV ? 3 : 20, over = false, useBot = false, botT = 1, tm = 0, riseT = 5, busy = 0, popped = 0; const wave: { i: number; t: number; k: number }[] = [];
  const group = (i: number): number[] => { const k = cells[i]; if (k < 0 || k >= 10) return k >= 10 ? [i] : []; const out = [i], seen = new Set([i]), q = [i]; while (q.length) { const j = q.pop()!, c = j % W; for (const n of [j - 1, j + 1, j - W, j + W]) { if (n < 0 || n >= W * H || seen.has(n) || cells[n] !== k) continue; if (Math.abs(n % W - c) > 1) continue; seen.add(n); out.push(n); q.push(n); } } return out; };
  const kill = (i: number) => { if (cells[i] < 0) return; const k = cells[i]; fx.burst(px(i % W), py(Math.floor(i / W)), 0.4, k < 10 ? COL[k] : P.white, 3); put(i, -1); popped++; if (k >= 10) boost(i, k); };
  const boost = (i: number, k: number) => { const c = i % W, r = Math.floor(i / W); ctx.sfx('shoot'); stage.shake(0.1, 0.15); if (k === 10) { for (let x = 0; x < W; x++) kill(x + r * W); ctx.addScore(60); } else if (k === 11) { for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) if (x >= 0 && y >= 0 && x < W && y < H) kill(x + y * W); ctx.addScore(60); } else { const cnt = COL.map((_, q) => cells.filter((v) => v === q).length), top = cnt.indexOf(Math.max(...cnt)); for (let j = 0; j < W * H; j++) if (cells[j] === top) kill(j); ctx.addScore(100); } };
  const fall = () => { for (let c = 0; c < W; c++) { let w = 0; for (let r = 0; r < H; r++) { const i = c + r * W; if (cells[i] < 0) continue; if (w !== r) { cells[c + w * W] = cells[i]; ms[c + w * W] = ms[i]; cells[i] = -1; ms[i] = null; } w++; } if (!exact && !rising && !chainV) for (let r = w; r < H; r++) put(c + r * W, rndK(), py(H + r - w)); }
    if (exact) { let w = 0; for (let c = 0; c < W; c++) { if (cells[c] < 0) continue; if (w !== c) for (let r = 0; r < H; r++) { cells[w + r * W] = cells[c + r * W]; ms[w + r * W] = ms[c + r * W]; cells[c + r * W] = -1; ms[c + r * W] = null; } w++; } } };
  const anyMove = () => { for (let i = 0; i < W * H; i++) if (cells[i] >= 10 || (cells[i] >= 0 && group(i).length >= 2)) return true; return false; };
  const endCheck = () => { if (over) return; const left = cells.filter((v) => v >= 0).length; if (exact) { if (left === 0) { over = true; ctx.addScore(500); ctx.end({ won: true, note: 'Every block cleared.' }); } else if (!anyMove()) { over = true; ctx.addScore(Math.max(0, 200 - left * 20)); ctx.end({ won: left <= 3, note: `${left} blocks left with no groups.` }); } } else if (rising) { if (!anyMove() && left) riseT = 0; } else if (!chainV && taps <= 0) { over = true; ctx.end({ note: `Twenty taps popped ${popped} blocks.` }); } };
  const tapAt = (i: number) => { if (over || busy > 0 || cells[i] < 0) return; if (chainV) { if (taps <= 0 || wave.length) return; taps--; wave.push({ i, t: 0, k: cells[i] }); ctx.sfx('tap'); return; } const g = group(i); if (cells[i] < 10 && g.length < 2) { ctx.sfx('hit', 0.6); return; } const n = g.length, k = cells[i]; for (const j of g) kill(j); if (k < 10) ctx.addScore(n * n * 5); ctx.sfx('pop', 0.8 + Math.min(1, n * 0.05)); if (!rising) taps--; if (toy && k < 10 && n >= 5) put(i, n >= 9 ? 12 : n >= 7 ? 11 : 10); fall(); busy = 0.18; endCheck(); };
  return {
    update(dt) {
      fx.update(dt); tm += dt; busy -= dt; const inp = ctx.input; stage.setView({ target: [0, H / 2 - 0.3, 0], dir: [0, 0.03, 1], width: W + 1, height: H + 4.6 }); stage.shadowArea(12, 0, 5, 0);
      for (let i = 0; i < W * H; i++) { const m = ms[i]; if (!m) continue; const ty = py(Math.floor(i / W)), tx = px(i % W); m.position.y += (ty - m.position.y) * Math.min(1, dt * 14); m.position.x += (tx - m.position.x) * Math.min(1, dt * 14); if (cells[i] >= 10) m.rotation.z += dt * 2; if (chainV) m.position.z = Math.sin(tm * 2 + i) * 0.08; }
      if (over) return;
      if (chainV) { for (const w of wave.slice()) { w.t -= dt; if (w.t > 0) continue; wave.splice(wave.indexOf(w), 1); if (cells[w.i] !== w.k) continue; put(w.i, -1); popped++; ctx.addScore(10); ctx.sfx('pop', 0.8 + (popped % 12) * 0.05); fx.burst(px(w.i % W), py(Math.floor(w.i / W)), 0.4, COL[w.k], 4); const c = w.i % W, nk = (w.k + 1) % NC; for (const n of [w.i - 1, w.i + 1, w.i - W, w.i + W]) { if (n < 0 || n >= W * H || Math.abs(n % W - c) > 1) continue; if ((cells[n] === nk || cells[n] === w.k) && !wave.some((q) => q.i === n)) wave.push({ i: n, t: 0.09, k: cells[n] }); } }
        if (!wave.length && taps <= 0) { over = true; const left = cells.filter((v) => v >= 0).length; ctx.end({ won: left <= W * H * 0.35, note: `${W * H - left} of ${W * H} balloons popped in three taps.` }); return; } }
      if (rising) { riseT -= dt; if (riseT <= 0) { riseT = Math.max(1.6, 5 - tm * 0.03); for (let c = 0; c < W; c++) if (cells[c + (H - 1) * W] >= 0) { over = true; ctx.sfx('lose'); ctx.end({ note: `The blocks reached the top after ${popped} pops.` }); return; } for (let r = H - 1; r > 0; r--) for (let c = 0; c < W; c++) { cells[c + r * W] = cells[c + (r - 1) * W]; ms[c + r * W] = ms[c + (r - 1) * W]; } for (let c = 0; c < W; c++) { ms[c] = null; cells[c] = -1; put(c, rndK(), -0.5); } ctx.sfx('thud'); } }
      if (!useBot && inp.tap) { const p = inp.wall(0); if (p) { const c = Math.round(p.x / S + (W - 1) / 2), r = Math.round(p.y / S - 0.5); if (c >= 0 && r >= 0 && c < W && r < H) tapAt(c + r * W); } }
      ctx.info(chainV ? `Taps left ${taps}  ·  Popped ${popped}` : rising ? `Popped ${popped}` : exact ? `Blocks ${cells.filter((v) => v >= 0).length}` : `Taps left ${taps}`);
    },
    bot(dt) { useBot = true; if (over || busy > 0 || wave.length) return; botT -= dt; if (botT > 0) return; botT = rising ? (ctx.attract ? 0.5 : 0.9 + tm * 0.01) : 0.6; if (chainV) { tapAt(Math.floor(ctx.rand() * W * H)); return; } const seen = new Set<number>(), opts: { i: number; n: number }[] = []; for (let i = 0; i < W * H; i++) { if (cells[i] < 0 || seen.has(i)) continue; const g = group(i); g.forEach((j) => seen.add(j)); if (cells[i] >= 10) opts.push({ i, n: 8 }); else if (g.length >= 2) opts.push({ i, n: g.length }); } if (!opts.length) return; opts.sort((a, b) => (exact ? a.n - b.n : b.n - a.n)); const pickI = ctx.attract || ctx.rand() < 0.6 ? (exact ? Math.floor(ctx.rand() * Math.min(3, opts.length)) : 0) : Math.floor(ctx.rand() * opts.length); tapAt(opts[pickI].i); },
  };
}
