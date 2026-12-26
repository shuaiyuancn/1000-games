import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, label } from '../engine/kit';

// Dice Track. Race pieces round a track.
//  four-corners        bring all four pieces round the loop and home
//  ladders-and-slides  pick one of two cards each turn
//  backgammon-bay      race along the bay, block points and hit lone pieces
//  goose-trail         a long trail of lucky and unlucky squares
//  tactical-track      roll three dice and choose one
export default function create(ctx: Ctx): Game { const V = ctx.variant; return V === 'four-corners' ? corners(ctx) : V === 'backgammon-bay' ? gammon(ctx) : race(ctx); }
const d6 = (ctx: Ctx) => 1 + Math.floor(ctx.rand() * 6), token = (c: number) => { const g = new THREE.Group(), a = cyl(0.26, 0.32, 0.5, c, 10), b = cyl(0.2, 0.2, 0.2, c, 8); a.position.y = 0.25; b.position.y = 0.6; g.add(a, b); return g; };
function race(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, lad = V === 'ladders-and-slides', goose = V === 'goose-trail', W = lad ? 6 : goose ? 6 : 5, H = lad ? 6 : goose ? 7 : 6, n = W * H, S = 1.35, fx = new Fx(scene); scene.add(slab(60, 60, lad ? 0x4a6b8a : goose ? 0x4a6b4a : 0x3b3350, -0.06));
  const sx = (i: number) => { const r = Math.floor(i / W), c = r % 2 ? W - 1 - (i % W) : i % W; return (c - (W - 1) / 2) * S; }, sz = (i: number) => ((H - 1) / 2 - Math.floor(i / W)) * S;
  type Fxn = { to?: number; again?: boolean; skip?: boolean; add?: number; say: string; col: number }; const ev = new Map<number, Fxn>();
  if (lad) { for (const [a, b] of [[2, 14], [7, 18], [15, 27], [20, 31], [10, 22]]) ev.set(a, { to: b, say: 'Ladder!', col: P.mint }); for (const [a, b] of [[16, 5], [24, 12], [29, 19], [33, 21], [34, 9]]) ev.set(a, { to: b, say: 'Slide!', col: P.coral }); }
  else if (goose) { for (const i of [5, 14, 23, 32]) ev.set(i, { again: true, say: 'Goose: move again', col: P.cream }); ev.set(6, { to: 12, say: 'Bridge: on to 13', col: P.mint }); ev.set(19, { skip: true, say: 'Well: miss a turn', col: P.sky }); ev.set(30, { to: 24, say: 'Maze: back to 25', col: P.grape }); ev.set(38, { to: 0, say: 'Fox: back to the start', col: P.coral }); }
  else { for (const i of [4, 11, 17, 23]) ev.set(i, { add: 3, say: 'Tailwind: three more', col: P.mint }); for (const i of [8, 14, 20, 26]) ev.set(i, { add: -2, say: 'Mud: two back', col: P.coral }); }
  for (let i = 0; i < n; i++) { const e = ev.get(i), t = box(S - 0.1, 0.12, S - 0.1, e ? e.col : i === n - 1 ? P.sun : i % 2 ? 0xd9c8a8 : 0xc9b898, 0.08); t.position.set(sx(i), 0, sz(i)); t.castShadow = false; scene.add(t); const l = label(String(i + 1), 0.42, '#2b2540'); l.position.set(sx(i) - 0.36, 0.08, sz(i) - 0.36); scene.add(l); }
  if (lad) for (const [a, e] of ev) { const dx = sx(e.to!) - sx(a), dz = sz(e.to!) - sz(a), m = box(0.14, 0.08, Math.hypot(dx, dz), mat(e.col, { emissive: 0.3 })); m.position.set((sx(a) + sx(e.to!)) / 2, 0.14, (sz(a) + sz(e.to!)) / 2); m.rotation.y = Math.atan2(dx, dz); m.castShadow = false; scene.add(m); }
  const NP = goose ? 3 : 2, cols = [P.sky, P.coral, P.grape], pos: number[] = Array(NP).fill(0), shown: number[] = Array(NP).fill(0), skip: boolean[] = Array(NP).fill(false), toks = cols.slice(0, NP).map((c) => { const t = token(c); scene.add(t); return t; });
  let turn = 0, phase: 'pick' | 'walk' | 'wait' = 'pick', opts: number[] = [], target = 0, stepT = 0, lastRoll = 0, over = false, useBot = false, botT = 0.8, aiT = 0.6, turns = 0;
  const btn = ctx.buttons(lad ? [{ id: 'o0', label: '?' }, { id: 'o1', label: '?' }] : goose ? [{ id: 'o0', label: 'Roll' }] : [{ id: 'o0', label: '?' }, { id: 'o1', label: '?' }, { id: 'o2', label: '?' }], (id) => { if (turn === 0 && phase === 'pick' && !over && !useBot) choose(Number(id[1])); });
  const deal = () => { opts = goose ? [d6(ctx)] : lad ? [d6(ctx), d6(ctx)] : [d6(ctx), d6(ctx), d6(ctx)]; phase = 'pick'; opts.forEach((o, i) => btn.set('o' + i, { label: goose ? 'Roll' : lad ? `Card ${o}` : `Die ${o}`, disabled: turn !== 0 })); };
  const land = (who: number, sq: number): number => { let p = Math.min(n - 1, sq); const e = ev.get(p); if (e?.to !== undefined) p = e.to; if (e?.add) p = Math.max(0, Math.min(n - 1, p + e.add)); return p; };
  const choose = (k: number) => { lastRoll = opts[k]; target = Math.min(n - 1, pos[turn] + lastRoll); phase = 'walk'; stepT = 0; ctx.sfx('tap'); if (goose && turn === 0) ctx.toast(`You rolled ${lastRoll}`); };
  const nextTurn = () => { turn = (turn + 1) % NP; turns++; if (skip[turn]) { skip[turn] = false; ctx.toast(turn === 0 ? 'You miss this turn' : 'A rival misses a turn'); turn = (turn + 1) % NP; } deal(); aiT = 0.6; };
  const arrive = () => { const who = turn, e = ev.get(pos[who]); if (pos[who] >= n - 1) { over = true; const won = who === 0; if (won) { ctx.addScore(300); ctx.sfx('win'); } ctx.end({ won, note: won ? `Home first in ${Math.ceil(turns / NP) + 1} turns.` : `A rival got home first. You reached square ${pos[0] + 1}.` }); return; }
    if (e) { if (who === 0 || goose) ctx.toast(e.say); ctx.sfx(e.to !== undefined && e.to < pos[who] || (e.add ?? 0) < 0 || e.skip ? 'hit' : 'coin'); if (e.skip) skip[who] = true; if (e.again) { target = Math.min(n - 1, pos[who] + lastRoll); phase = 'walk'; return; } const np = land(who, pos[who]); if (np !== pos[who]) { pos[who] = np; phase = 'wait'; stepT = 0.5; return; } }
    if (!lad && !goose) for (let o = 0; o < NP; o++) if (o !== who && pos[o] === pos[who] && pos[o] > 0) { pos[o] = Math.max(0, pos[o] - 5); ctx.sfx('hit'); ctx.toast(who === 0 ? 'Bump: rival back five' : 'Bumped: back five'); }
    nextTurn(); };
  deal();
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; void inp; stage.setView({ target: [0, 0, 0.6], dir: [0, 1, 0.45], width: W * S + 1, height: H * S + 5.5 }); stage.shadowArea(12, 0, 0, 0);
      toks.forEach((t, i) => { const p = phase === 'walk' && i === turn ? shown[i] : pos[i]; if (!(phase === 'walk' && i === turn)) shown[i] = pos[i]; const ox = (i - (NP - 1) / 2) * 0.34; t.position.x += (sx(p) + ox - t.position.x) * Math.min(1, dt * 14); t.position.z += (sz(p) + 0.1 - t.position.z) * Math.min(1, dt * 14); t.position.y = 0.06; });
      if (over) return;
      if (phase === 'walk') { stepT -= dt; if (stepT <= 0) { stepT = 0.13; if (shown[turn] < target) { shown[turn]++; ctx.sfx('blip', 0.8 + shown[turn] * 0.01); } else { pos[turn] = target; if (turn === 0) ctx.setScore(Math.max(ctx.score, pos[0] * 10)); arrive(); } } }
      else if (phase === 'wait') { stepT -= dt; if (stepT <= 0) { shown[turn] = pos[turn]; const who = turn; if (pos[who] >= n - 1) arrive(); else nextTurn(); } }
      else if (turn !== 0) { aiT -= dt; if (aiT <= 0) { let bk = 0, bs = -1e9; opts.forEach((o, k) => { const l = land(turn, pos[turn] + o), s = l + (!lad && !goose && l === pos[0] ? 4 : 0) + ctx.rand() * 2; if (s > bs) { bs = s; bk = k; } }); choose(bk); } }
      ctx.info(`You ${pos[0] + 1}  ·  ${goose ? `Rivals ${pos[1] + 1}, ${pos[2] + 1}` : `Rival ${pos[1] + 1}`}  ·  Home ${n}`);
    },
    bot(dt) { useBot = true; if (over || turn !== 0 || phase !== 'pick') return; botT -= dt; if (botT > 0) return; botT = 0.4; let bk = 0, bs = -1e9; opts.forEach((o, k) => { const s = land(0, pos[0] + o) + ctx.rand() * (ctx.attract ? 1 : 5); if (s > bs) { bs = s; bk = k; } }); choose(bk); },
  };
}
function corners(ctx: Ctx): Game {
  const { scene, stage } = ctx, L = 24, S = 1.25, fx = new Fx(scene); scene.add(slab(60, 60, 0x4a6b4a, -0.06));
  const loop: [number, number][] = []; for (let i = 0; i < 6; i++) loop.push([i - 3, 3]); for (let i = 0; i < 6; i++) loop.push([3, 3 - i]); for (let i = 0; i < 6; i++) loop.push([3 - i, -3]); for (let i = 0; i < 6; i++) loop.push([-3, i - 3]);
  loop.forEach(([x, z], i) => { const t = box(S - 0.1, 0.12, S - 0.1, i === 0 ? P.sky : i === 12 ? P.coral : i % 2 ? 0xd9c8a8 : 0xc9b898, 0.08); t.position.set(x * S, 0, z * S); t.castShadow = false; scene.add(t); });
  const cols = [P.sky, P.coral], startAt = [0, 12], steps = [[-1, -1, -1, -1], [-1, -1, -1, -1]], toks = steps.map((a, p) => a.map(() => { const t = token(cols[p]); scene.add(t); return t; }));
  const spot = (p: number, k: number): [number, number] => { const s = steps[p][k]; if (s < 0) return [(p ? 1.2 : -1.2) + (k % 2) * 0.8 - 0.4, (p ? -1.2 : 1.2) + Math.floor(k / 2) * 0.8 - 0.4]; if (s >= L) return [(k - 1.5) * 0.7, p ? -0.2 : 0.2]; const [x, z] = loop[(startAt[p] + s) % L]; const same = steps[p].filter((q, j) => q === s && j < k).length; return [x * S + same * 0.22, z * S + same * 0.22]; };
  let turn = 0, roll = d6(ctx), over = false, useBot = false, botT = 0.8, aiT = 0.7, turns = 0;
  const home = (p: number) => steps[p].filter((s) => s >= L).length;
  const move = (p: number, k: number) => { if (over || steps[p][k] >= L) return false; const s = steps[p][k] < 0 ? 0 : steps[p][k] + roll; steps[p][k] = s >= L ? L : s; ctx.sfx('thud', 1.3); if (s >= L) { ctx.sfx('coin'); if (p === 0) ctx.addScore(100); } else { const sq = (startAt[p] + s) % L; steps[1 - p].forEach((q, j) => { if (q >= 0 && q < L && (startAt[1 - p] + q) % L === sq && q !== 0) { steps[1 - p][j] = -1; ctx.sfx('hit'); fx.burst(loop[sq][0] * S, 0.5, loop[sq][1] * S, cols[1 - p], 10); if (p === 0) ctx.addScore(30); ctx.toast(p === 0 ? 'Sent a rival back' : 'One of yours was sent back'); } }); }
    if (home(p) === 4) { over = true; const won = p === 0; if (won) { ctx.addScore(300); ctx.sfx('win'); } ctx.end({ won, note: won ? `All four home in ${turns + 1} turns.` : `The rival got all four home. You had ${home(0)}.` }); return true; } const again = roll === 6; if (!again) turn = 1 - turn; if (turn === 0) turns++; roll = d6(ctx); aiT = 0.7; return true; };
  const rate = (p: number, k: number) => { const s = steps[p][k]; if (s >= L) return -1e9; const ns = s < 0 ? 0 : s + roll; if (ns >= L) return 60; const sq = (startAt[p] + ns) % L; let v = ns - (s < 0 ? -4 : s) + (s < 0 ? 6 : 0); steps[1 - p].forEach((q) => { if (q > 0 && q < L && (startAt[1 - p] + q) % L === sq) v += 40 + q; }); return v; };
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; stage.setView({ target: [0, 0, 0.3], dir: [0, 1, 0.45], width: 7 * S + 1, height: 7 * S + 5.5 }); stage.shadowArea(12, 0, 0, 0);
      toks.forEach((a, p) => a.forEach((t, k) => { const [x, z] = spot(p, k); t.position.x += (x - t.position.x) * Math.min(1, dt * 10); t.position.z += (z - t.position.z) * Math.min(1, dt * 10); t.position.y = 0.06; t.scale.setScalar(steps[p][k] >= L ? 0.7 : 1); }));
      if (over) return; if (turn === 1) { aiT -= dt; if (aiT <= 0) { let bk = 0, bs = -1e9; for (let k = 0; k < 4; k++) { const v = rate(1, k) + ctx.rand() * 6; if (v > bs) { bs = v; bk = k; } } move(1, bk); } }
      else if (!useBot && inp.tap) { const p = inp.ground(0.3); if (p) { let bk = -1, bd = 0.8; for (let k = 0; k < 4; k++) { if (steps[0][k] >= L) continue; const [x, z] = spot(0, k), d = Math.hypot(x - p.x, z - p.z); if (d < bd) { bd = d; bk = k; } } if (bk >= 0) move(0, bk); } }
      ctx.info(turn === 0 ? `You rolled ${roll}: tap a blue piece  ·  Home ${home(0)}/4` : `Rival rolled ${roll}  ·  Home ${home(0)}/4`);
    },
    bot(dt) { useBot = true; if (over || turn !== 0) return; botT -= dt; if (botT > 0) return; botT = 0.4; let bk = 0, bs = -1e9; for (let k = 0; k < 4; k++) { const v = rate(0, k) + ctx.rand() * (ctx.attract ? 2 : 14); if (v > bs) { bs = v; bk = k; } } move(0, bk); },
  };
}
function gammon(ctx: Ctx): Game {
  const { scene, stage } = ctx, L = 14, fx = new Fx(scene), SX = 0.68; scene.add(slab(60, 60, 0x2f6f8f, -0.06)); const board = box(L * SX + 0.6, 0.2, 7.4, 0x8a6f58, 0.1); board.position.y = -0.1; board.castShadow = false; scene.add(board);
  for (let i = 0; i < L; i++) { const t = box(SX - 0.12, 0.04, 6.6, i % 2 ? 0xd9c8a8 : 0xb89878, 0.05); t.position.set((i - (L - 1) / 2) * SX, 0.02, 0); t.castShadow = false; scene.add(t); }
  // pts[side][point]; side 0 (you) runs left to right, side 1 runs right to left.
  const pts = [Array(L).fill(0), Array(L).fill(0)], bar = [0, 0], off = [0, 0], TOTAL = 7; pts[0][0] = 3; pts[0][1] = 2; pts[0][5] = 2; pts[1][L - 1] = 3; pts[1][L - 2] = 2; pts[1][L - 6] = 2;
  const discs = [0, 1].map((p) => Array.from({ length: TOTAL }, () => { const m = cyl(0.29, 0.29, 0.16, p ? P.coral : P.cream, 14); scene.add(m); return m; }));
  let turn = 0, dice: number[] = [], over = false, useBot = false, botT = 0.8, aiT = 0.7, turns = 0;
  const dest = (p: number, from: number, d: number) => (p === 0 ? (from < 0 ? d - 1 : from + d) : from < 0 ? L - d : from - d), offBoard = (p: number, t: number) => (p === 0 ? t >= L : t < 0);
  const can = (p: number, from: number, d: number) => { if (bar[p] ? from !== -1 : from < 0 || !pts[p][from]) return false; const t = dest(p, from, d); return offBoard(p, t) || pts[1 - p][t] < 2; };
  const froms = (p: number, d: number) => { const out: number[] = []; if (bar[p]) { if (can(p, -1, d)) out.push(-1); } else for (let i = 0; i < L; i++) if (can(p, i, d)) out.push(i); return out; };
  const roll = () => { const a = d6(ctx), b = d6(ctx); dice = a === b ? [a, a, a, a] : a > b ? [a, b] : [b, a]; };
  const settle = () => { for (let guard = 0; guard < 40; guard++) { while (dice.length && !froms(turn, dice[0]).length) { dice.shift(); if (turn === 0 && !over) ctx.toast('No move for that die'); } if (dice.length) return; turn = 1 - turn; if (turn === 0) turns++; roll(); aiT = 0.7; } };
  const move = (p: number, from: number) => { const d = dice[0]; if (over || !can(p, from, d)) { ctx.sfx('hit', 0.6); return; } if (from < 0) bar[p]--; else pts[p][from]--; const t = dest(p, from, d); if (offBoard(p, t)) { off[p]++; ctx.sfx('coin'); if (p === 0) ctx.addScore(40); } else { if (pts[1 - p][t] === 1) { pts[1 - p][t] = 0; bar[1 - p]++; ctx.sfx('hit'); fx.burst((t - (L - 1) / 2) * SX, 0.4, 0, p ? P.cream : P.coral, 10); if (p === 0) ctx.addScore(25); } else ctx.sfx('thud', 1.3); pts[p][t]++; } dice.shift(); if (off[p] >= TOTAL) { over = true; const won = p === 0; if (won) { ctx.addScore(300); ctx.sfx('win'); } ctx.end({ won, note: won ? `All seven sailed off in ${turns + 1} turns.` : `The rival cleared the bay first. You had ${off[0]} off.` }); return; } settle(); };
  const rate = (p: number, from: number, d: number) => { const t = dest(p, from, d); if (offBoard(p, t)) return 30; let v = d * 0.5; if (pts[1 - p][t] === 1) v += 40; if (pts[p][t] === 1) v += 18; if (pts[p][t] === 0) v -= 10; if (from >= 0 && pts[p][from] === 2) v -= 8; return v; };
  roll(); settle();
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; stage.setView({ target: [0, 0, 0.2], dir: [0, 1, 0.5], width: L * SX + 1, height: 13.5 }); stage.shadowArea(12, 0, 0, 0);
      for (const p of [0, 1]) { let k = 0; const place = (x: number, z: number, y = 0.1) => { const m = discs[p][k++]; m.visible = true; m.position.x += (x - m.position.x) * Math.min(1, dt * 12); m.position.z += (z - m.position.z) * Math.min(1, dt * 12); m.position.y = y; }; for (let i = 0; i < L; i++) for (let q = 0; q < pts[p][i]; q++) place((i - (L - 1) / 2) * SX, (p ? -1 : 1) * (2.9 - q * 0.6)); for (let q = 0; q < bar[p]; q++) place(0 + (q - 1) * 0.5, p ? -0.4 : 0.4, 0.3); for (let q = 0; q < off[p]; q++) place((p ? -1 : 1) * ((L / 2) * SX + 0.1 - q * 0.0), (p ? -1 : 1) * 3.2, 0.1 + q * 0.17); }
      if (over) return; if (turn === 1) { aiT -= dt; if (aiT <= 0) { aiT = 0.55; const fs = froms(1, dice[0]); let bf = fs[0], bs = -1e9; for (const f of fs) { const v = rate(1, f, dice[0]) + ctx.rand() * 6; if (v > bs) { bs = v; bf = f; } } move(1, bf); } }
      else if (!useBot && inp.tap) { const p = inp.ground(0.2); if (p) move(0, bar[0] ? -1 : Math.max(0, Math.min(L - 1, Math.round(p.x / SX + (L - 1) / 2)))); }
      ctx.info(`${turn === 0 ? 'Your' : 'Rival'} dice ${dice.join(' ')}  ·  Off ${off[0]}-${off[1]}${bar[0] ? '  ·  Tap to re-enter' : ''}`);
    },
    bot(dt) { useBot = true; if (over || turn !== 0) return; botT -= dt; if (botT > 0) return; botT = 0.4; const fs = froms(0, dice[0]); if (!fs.length) return; let bf = fs[0], bs = -1e9; for (const f of fs) { const v = rate(0, f, dice[0]) + ctx.rand() * (ctx.attract ? 3 : 16); if (v > bs) { bs = v; bf = f; } } move(0, bf); },
  };
}
