import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, Grid, person, shuffle, tile, tileBody } from '../engine/kit';

// Memory.
//  pair-lodge    turn over two cards at a time and find the ten pairs
//  simon-lights  watch the pads light up, then repeat the pattern as it grows
//  moving-cups   follow the cup with the ball while they swap
//  what-changed  study the tiles: one changes colour while they are covered
//  path-memory   the safe route shows for a moment, then you walk it unseen
const own = (m: THREE.Mesh) => { if (!m.userData.own) { m.material = (m.material as THREE.Material).clone(); m.userData.own = true; } return m.material as THREE.MeshStandardMaterial; };
const COLS = [P.coral, P.sky, P.sun, P.mint, P.grape], BACK = 0x6b6880;
export default function create(ctx: Ctx): Game { const v = ctx.variant; return v === 'simon-lights' ? simon(ctx) : v === 'moving-cups' ? cups(ctx) : v === 'what-changed' ? changed(ctx) : v === 'path-memory' ? pathM(ctx) : pairs(ctx); }

function pairs(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene), G = new Grid(4, 5, 2.05); scene.add(slab(60, 60, 0x5f4a3a, -0.05)); const ids = shuffle([...Array(10).keys(), ...Array(10).keys()], ctx.rand), cards = ids.map((id, i) => { const t = tile(1.85, 0.2, 1.85, BACK), icon = id % 2 ? cone(0.5, 0.9, COLS[id >> 1], 5) : ball(0.5, COLS[id >> 1], 1); icon.position.y = id % 2 ? 0.65 : 0.7; icon.visible = false; t.add(icon); t.position.set(G.x(i % 4), 0, G.z(Math.floor(i / 4))); scene.add(t); return { id, t, icon, up: false, done: false }; });
  let open: number[] = [], lock = 0, turns = 0, found = 0, over = false, useBot = false, botT = 0.8; const LIMIT = 26, seen = new Map<number, number>();
  const show = (i: number, up: boolean) => { const c = cards[i]; c.up = up; c.icon.visible = up; own(tileBody(c.t)).color.setHex(up ? 0xf4efe6 : BACK); fx.to(c.t.position, { y: up ? 0.25 : 0 }, 0.12); };
  const flip = (i: number) => { if (over || lock > 0 || cards[i].up || cards[i].done) return; show(i, true); ctx.sfx('tap', 1.2); seen.set(i, cards[i].id); open.push(i); if (open.length < 2) return; turns++; const [a, b] = open; if (cards[a].id === cards[b].id) { cards[a].done = cards[b].done = true; found++; open = []; ctx.addScore(50); ctx.sfx('coin'); fx.burst(cards[b].t.position.x, 0.8, cards[b].t.position.z, COLS[cards[b].id >> 1], 10); if (found >= 10) { over = true; ctx.addScore((LIMIT - turns) * 20); ctx.sfx('win'); ctx.end({ won: true, note: `All ten pairs in ${turns} turns.` }); return; } } else { lock = 0.8; fx.after(0.8, () => { show(a, false); show(b, false); open = []; }); }
    if (turns >= LIMIT && !over) { over = true; ctx.sfx('lose'); ctx.end({ won: ctx.score > 0 ? undefined : false, note: `${found} of 10 pairs found.` }); } };
  return {
    update(dt) { fx.update(dt); lock -= dt; G.view(ctx, 0.75, 1.6, 2.6); ctx.info(`Pairs ${found}/10  ·  Turns left ${Math.max(0, LIMIT - turns)}`); if (over || useBot) return; if (ctx.input.tap) { const p = G.pick(ctx.input, 0.2); if (p) flip(p.c + p.r * 4); } },
    bot(dt) { useBot = true; if (over || lock > 0) return; botT -= dt; if (botT > 0) return; botT = 0.4; const free = cards.map((_, i) => i).filter((i) => !cards[i].done && !cards[i].up), know = (i: number) => seen.has(i) && (ctx.attract || (i * 7 + turns) % 10 < 8); if (open.length === 1) { const m = free.find((i) => know(i) && seen.get(i) === cards[open[0]].id); flip(m ?? free.find((i) => !seen.has(i)) ?? free[0]); return; } for (const i of free) if (know(i)) { const j = free.find((k) => k !== i && know(k) && seen.get(k) === seen.get(i)); if (j !== undefined) { flip(i); return; } } flip(free.find((i) => !seen.has(i)) ?? free[0]); },
  };
}

function simon(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x2b2540, -0.05)); const pads = [0, 1, 2, 3].map((i) => { const p = box(3.6, 0.5, 3.6, COLS[i], 0.2); own(p).emissive = new THREE.Color(COLS[i]); own(p).emissiveIntensity = 0; p.position.set((i % 2 ? 1 : -1) * 2, 0.25, (i < 2 ? -1 : 1) * 2); scene.add(p); return p; }), lit = [0, 0, 0, 0], seq: number[] = [], GOAL = 8;
  let phase: 'show' | 'play' = 'show', k = 0, t = 0.8, pos = 0, over = false, useBot = false, botT = 0.5; const flash = (i: number) => { lit[i] = 0.32; ctx.sfx('blip', 0.8 + i * 0.2); }, grow = () => { seq.push(Math.floor(ctx.rand() * 4)); phase = 'show'; k = 0; t = 0.7; pos = 0; }; grow();
  const press = (i: number) => { if (over || phase !== 'play') return; flash(i); if (seq[pos] !== i) { over = true; ctx.sfx('lose'); ctx.stage.shake(0.3, 0.3); ctx.end({ won: ctx.score > 0 ? undefined : false, note: `Slipped on a pattern of ${seq.length}.` }); return; } pos++; if (pos >= seq.length) { ctx.addScore(seq.length * 20); if (seq.length >= GOAL) { over = true; ctx.sfx('win'); ctx.end({ won: true, note: `A pattern of ${GOAL} remembered.` }); } else fx.after(0.5, grow), (phase = 'show'), (t = 9); } };
  return {
    update(dt) { fx.update(dt); ctx.stage.setView({ target: [0, 0, 0], dir: [0, 1, 0.7], width: 9, height: 10 }); ctx.stage.shadowArea(10, 0, 0, 0); pads.forEach((p, i) => { lit[i] -= dt; own(p).emissiveIntensity = lit[i] > 0 ? 0.9 : 0; p.position.y = lit[i] > 0 ? 0.4 : 0.25; }); ctx.info(`Pattern ${seq.length}/${GOAL}  ·  ${phase === 'show' ? 'Watch' : 'Your turn'}`); if (over) return;
      if (phase === 'show') { t -= dt; if (t <= 0 && k < seq.length) { flash(seq[k++]); t = Math.max(0.3, 0.55 - seq.length * 0.02); } else if (t <= 0) phase = 'play'; return; } if (!useBot && ctx.input.tap) { const g = ctx.input.ground(0.5); if (g && Math.abs(g.x) < 4 && Math.abs(g.z) < 4) press((g.x > 0 ? 1 : 0) + (g.z > 0 ? 2 : 0)); } },
    bot(dt) { useBot = true; if (over || phase !== 'play') { botT = 0.5; return; } botT -= dt; if (botT > 0) return; botT = 0.38; press(!ctx.attract && ctx.rand() < 0.015 ? (seq[pos] + 1) % 4 : seq[pos]); },
  };
}

function cups(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x4a6f5a, -0.05)); const table = cyl(4.6, 4.6, 0.3, 0x7a5a3a, 24); table.position.y = -0.1; scene.add(table); const pea = ball(0.35, P.sun, 1); scene.add(pea); let cupsM: THREE.Mesh[] = [], slot: number[] = [], has = 0, n = 3, round = 0, miss = 0, phase: 'show' | 'mix' | 'pick' | 'reveal' = 'show', t = 1.2, swaps = 0, over = false, useBot = false, botT = 0.6; const TOTAL = 6, SX = (s: number) => (s - (n - 1) / 2) * (n === 3 ? 2.6 : 2.1);
  const setup = () => { cupsM.forEach((c) => scene.remove(c)); n = round >= 3 ? 4 : 3; cupsM = Array.from({ length: n }, (_, i) => { const c = cyl(0.55, 0.85, 1.4, P.coral, 12); c.position.set(SX(i), 0.75, 0); scene.add(c); return c; }); slot = cupsM.map((_, i) => i); has = Math.floor(ctx.rand() * n); phase = 'show'; t = 1.2; swaps = 4 + round * 2; };
  const swap = () => { const a = Math.floor(ctx.rand() * n); let b = Math.floor(ctx.rand() * (n - 1)); if (b >= a) b++; const d = Math.max(0.2, 0.5 - round * 0.05), ca = cupsM[slot.indexOf(a)], cb = cupsM[slot.indexOf(b)], ia = slot.indexOf(a), ib = slot.indexOf(b); slot[ia] = b; slot[ib] = a; fx.to(ca.position, { x: SX(b) }, d); fx.to(cb.position, { x: SX(a) }, d); fx.to(ca.position, { z: 0.9 }, d / 2, undefined, () => fx.to(ca.position, { z: 0 }, d / 2)); fx.to(cb.position, { z: -0.9 }, d / 2, undefined, () => fx.to(cb.position, { z: 0 }, d / 2)); ctx.sfx('whoosh', 1.3); t = d + 0.08; };
  const pick = (ci: number) => { if (over || phase !== 'pick') return; phase = 'reveal'; t = 1.3; const ok = ci === has; if (ok) { ctx.addScore(100 + round * 20); ctx.sfx('coin'); } else { miss++; ctx.sfx('hit'); ctx.toast('Not that one'); } };
  setup();
  return {
    update(dt) { fx.update(dt); ctx.stage.setView({ target: [0, 0.5, 0], dir: [0, 1, 1.1], width: 9.4, height: 9 }); ctx.stage.shadowArea(10, 0, 0, 0); const lift = phase === 'show' || phase === 'reveal'; cupsM.forEach((c, i) => { const y = lift && (i === has || phase === 'reveal') ? 1.9 : 0.75; c.position.y += (y - c.position.y) * Math.min(1, dt * 10); }); pea.position.set(cupsM[has].position.x, 0.35, cupsM[has].position.z); pea.visible = cupsM[has].position.y > 1; ctx.info(`Round ${Math.min(TOTAL, round + 1)}/${TOTAL}  ·  Misses ${miss}/2`); if (over) return; t -= dt;
      if (phase === 'show' && t <= 0) { phase = 'mix'; t = 0.4; } else if (phase === 'mix' && t <= 0) { if (swaps-- > 0) swap(); else phase = 'pick'; } else if (phase === 'reveal' && t <= 0) { round++; if (miss > 2) { over = true; ctx.sfx('lose'); ctx.end({ won: ctx.score > 0 ? undefined : false, note: `Lost track three times.` }); } else if (round >= TOTAL) { over = true; ctx.addScore((2 - miss) * 100); ctx.sfx('win'); ctx.end({ won: true, note: `Six rounds with ${miss} ${miss === 1 ? 'miss' : 'misses'}.` }); } else setup(); }
      if (!useBot && phase === 'pick' && ctx.input.tap) { const g = ctx.input.ground(0.7); if (g) { let bi = -1, bd = 1.2; cupsM.forEach((c, i) => { const d = Math.abs(c.position.x - g.x); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) pick(bi); } } },
    bot(dt) { useBot = true; if (over || phase !== 'pick') { botT = 0.6; return; } botT -= dt; if (botT > 0) return; pick(!ctx.attract && ctx.rand() < 0.12 ? (has + 1) % n : has); },
  };
}

function changed(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x3d4a6a, -0.05)); let tiles: THREE.Group[] = [], cols: number[] = [], n = 3, diff = 0, phase: 'look' | 'cover' | 'pick' | 'after' = 'look', t = 2.6, round = 0, lives = 3, over = false, useBot = false, botT = 0.7; const TOTAL = 8, C5 = [...COLS, P.rose], S = () => 7.6 / n, X = (i: number) => ((i % n) - (n - 1) / 2) * S(), Z = (i: number) => (Math.floor(i / n) - (n - 1) / 2) * S();
  const setup = () => { tiles.forEach((q) => scene.remove(q)); n = round < 3 ? 3 : round < 6 ? 4 : 5; cols = Array.from({ length: n * n }, () => Math.floor(ctx.rand() * C5.length)); tiles = cols.map((c, i) => { const q = tile(S() - 0.15, 0.3, S() - 0.15, C5[c]); q.position.set(X(i), 0, Z(i)); scene.add(q); return q; }); phase = 'look'; t = 2 + n * 0.5; };
  const pick = (i: number) => { if (over || phase !== 'pick') return; phase = 'after'; t = 1; fx.to(tiles[diff].position, { y: 0.6 }, 0.2); if (i === diff) { ctx.addScore(60 + n * 20); ctx.sfx('coin'); fx.burst(X(diff), 0.8, Z(diff), P.sun, 10); } else { lives--; ctx.sfx('hit'); ctx.stage.shake(0.2, 0.2); } };
  setup();
  return {
    update(dt) { fx.update(dt); ctx.stage.setView({ target: [0, 0, 0], dir: [0, 1, 0.7], width: 9, height: 10 }); ctx.stage.shadowArea(10, 0, 0, 0); ctx.info(`Round ${Math.min(TOTAL, round + 1)}/${TOTAL}  ·  Lives ${Math.max(0, lives)}  ·  ${phase === 'look' ? 'Study' : phase === 'cover' ? '...' : 'What changed?'}`); if (over) return; t -= dt;
      if (phase === 'look' && t <= 0) { phase = 'cover'; t = 0.8; tiles.forEach((q) => own(tileBody(q)).color.setHex(BACK)); ctx.sfx('whoosh'); } else if (phase === 'cover' && t <= 0) { diff = Math.floor(ctx.rand() * n * n); cols[diff] = (cols[diff] + 1 + Math.floor(ctx.rand() * (C5.length - 1))) % C5.length; tiles.forEach((q, i) => own(tileBody(q)).color.setHex(C5[cols[i]])); phase = 'pick'; } else if (phase === 'after' && t <= 0) { round++; if (lives <= 0) { over = true; ctx.sfx('lose'); ctx.end({ won: ctx.score > 0 ? undefined : false, note: `Out of lives on round ${round}.` }); } else if (round >= TOTAL) { over = true; ctx.addScore(lives * 50); ctx.sfx('win'); ctx.end({ won: true, note: `Eight rounds with ${lives} lives left.` }); } else setup(); }
      if (!useBot && phase === 'pick' && ctx.input.tap) { const g = ctx.input.ground(0.3); if (g) { const c = Math.round(g.x / S() + (n - 1) / 2), r = Math.round(g.z / S() + (n - 1) / 2); if (c >= 0 && r >= 0 && c < n && r < n) pick(c + r * n); } } },
    bot(dt) { useBot = true; if (over || phase !== 'pick') { botT = 0.7; return; } botT -= dt; if (botT > 0) return; pick(!ctx.attract && ctx.rand() < 0.15 ? (diff + 1) % (n * n) : diff); },
  };
}

function pathM(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene), C = 5, R = 7, G = new Grid(C, R, 1.45); scene.add(slab(60, 60, 0x2b2540, -0.05)); const tiles = Array.from({ length: C * R }, (_, i) => { const q = tile(1.32, 0.2, 1.32, BACK); q.position.set(G.x(i % C), 0, G.z(Math.floor(i / C))); scene.add(q); return q; }), hero = person(P.sun); hero.scale.setScalar(0.8); scene.add(hero);
  let path: number[] = [], k = 0, show = 0, round = 0, lives = 3, over = false, useBot = false, botT = 0.6; const TOTAL = 4;
  const setup = () => { let c = Math.floor(ctx.rand() * C), r = R - 1; path = [c + r * C]; while (r > 0) { const side = ctx.rand() < 0.3 + round * 0.12 ? (ctx.rand() < 0.5 ? -1 : 1) : 0, nc = c + side; if (side && nc >= 0 && nc < C && !path.includes(nc + r * C)) c = nc; else r--; path.push(c + r * C); } k = 0; show = 1.6 + path.length * 0.16; };
  const step = (i: number) => { if (over || show > 0) return; const cur = path[k], dc = Math.abs((i % C) - (cur % C)), dr = Math.abs(Math.floor(i / C) - Math.floor(cur / C)); if (dc + dr !== 1) return; if (i === path[k + 1]) { k++; ctx.addScore(10); ctx.sfx('tap', 1 + k * 0.05); if (k >= path.length - 1) { ctx.addScore(100); ctx.sfx('coin'); round++; if (round >= TOTAL) { over = true; ctx.addScore(lives * 50); ctx.sfx('win'); ctx.end({ won: true, note: `Four routes walked with ${lives} lives left.` }); } else { ctx.toast(`Route ${round + 1}`); setup(); } } } else { lives--; ctx.sfx('hit'); ctx.stage.shake(0.2, 0.2); fx.burst(G.x(i % C), 0.4, G.z(Math.floor(i / C)), P.coral, 8); if (lives <= 0) { over = true; ctx.sfx('lose'); ctx.end({ won: ctx.score > 0 ? undefined : false, note: `Lost the way on route ${round + 1}.` }); } else show = 0.9; } };
  setup();
  return {
    update(dt) { fx.update(dt); show -= dt; G.view(ctx, 0.6, 0.8, 3); tiles.forEach((q, i) => { const pi = path.indexOf(i); own(tileBody(q)).color.setHex(pi >= 0 && (show > 0 || pi <= k) ? (pi <= k && show <= 0 ? P.mint : P.sun) : BACK); }); const cur = path[k], p = hero.position; p.x += (G.x(cur % C) - p.x) * Math.min(1, dt * 14); p.z += (G.z(Math.floor(cur / C)) - p.z) * Math.min(1, dt * 14); p.y = 0.2; ctx.info(`Route ${Math.min(TOTAL, round + 1)}/${TOTAL}  ·  Lives ${Math.max(0, lives)}  ·  ${show > 0 ? 'Remember' : 'Walk'}`); if (over || useBot) return;
      const i = ctx.input, s = i.swipe, d = s === 'left' ? [-1, 0] : s === 'right' ? [1, 0] : s === 'up' ? [0, -1] : s === 'down' ? [0, 1] : null; if (d) { const c = (cur % C) + d[0], r = Math.floor(cur / C) + d[1]; if (G.inside(c, r)) step(c + r * C); } else if (i.tap) { const q = G.pick(i, 0.2); if (q) { const dc = q.c - (cur % C), dr = q.r - Math.floor(cur / C); if (dc || dr) { const c = (cur % C) + (Math.abs(dc) >= Math.abs(dr) ? Math.sign(dc) : 0), r = Math.floor(cur / C) + (Math.abs(dc) >= Math.abs(dr) ? 0 : Math.sign(dr)); step(c + r * C); } } } },
    bot(dt) { useBot = true; if (over || show > 0) return; botT -= dt; if (botT > 0) return; botT = 0.3; const cur = path[k]; if (!ctx.attract && ctx.rand() < 0.04) { const c = cur % C, wrong = [cur - 1, cur + 1].filter((j) => j !== path[k + 1] && Math.floor(j / C) === Math.floor(cur / C) && j >= 0 && Math.abs((j % C) - c) === 1)[0]; if (wrong !== undefined) { step(wrong); return; } } step(path[k + 1]); },
  };
}
