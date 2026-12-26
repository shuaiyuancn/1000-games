import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, shuffle, tile, tileBody } from '../engine/kit';

// Tile Collector. Pick matching tiles out of a pile.
//  three-in-the-tray  collect three alike in a tray that holds seven
//  mahjong-meadow     remove free pairs: a tile needs an open side and nothing on top
//  room-finder        find every object on the list in a messy heap
//  linked-pairs       join two alike with a path of at most two bends
//  tray-race          share the pile with a rival and make more sets
const SYM = ['●', '▲', '■', '◆', '★', '♥', '♣', '☀', '♪', '✿', '☂', '♞'], SC = ['#e5484d', '#2f8fd8', '#3fae5a', '#b26be0', '#e89a1c', '#e0508f', '#2b6b4a', '#d9731a', '#3a4a9a', '#c2417a', '#1f8a8a', '#6b4a2b'];
export default function create(ctx: Ctx): Game { const V = ctx.variant; return V === 'room-finder' ? finder(ctx) : V === 'linked-pairs' ? linked(ctx) : pile(ctx); }
const mkTile = (k: number, w = 0.96, d = 1.16) => { const g = tile(w, 0.3, d, P.cream, SYM[k], SC[k]); const b = tileBody(g); b.material = (b.material as THREE.Material).clone(); return g; };
const shade = (g: THREE.Group, on: boolean) => ((tileBody(g).material as THREE.MeshStandardMaterial).color.set(on ? P.cream : 0x8f8a80));
interface T { x: number; z: number; l: number; k: number; g: THREE.Group; gone: boolean }
function pile(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, mah = V === 'mahjong-meadow', race = V === 'tray-race', fx = new Fx(scene), NK = mah ? 10 : race ? 8 : 9; scene.add(slab(60, 60, mah ? 0x3f6b4a : 0x3b3350, -0.05));
  const pos: { x: number; z: number; l: number }[] = []; for (let l = 0; l < 3; l++) { const n = 6 - l; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (l === 0 || ctx.rand() < 0.85) pos.push({ x: c - (n - 1) / 2, z: (r - (n - 1) / 2) * 1.2, l }); }
  const per = mah ? 2 : 3; while (pos.length % (per * 2)) pos.splice(Math.floor(ctx.rand() * 30), 1); // trim from the bottom layer
  const covered = (t: { x: number; z: number; l: number }, live: { x: number; z: number; l: number; gone?: boolean }[]) => live.some((o) => !o.gone && o.l > t.l && Math.abs(o.x - t.x) < 0.99 && Math.abs(o.z - t.z) < 1.19);
  const side = (t: { x: number; z: number; l: number }, live: { x: number; z: number; l: number; gone?: boolean }[]) => { let L = false, R = false; for (const o of live) { if (o.gone || o === t || o.l !== t.l || Math.abs(o.z - t.z) > 1.1) continue; const dx = o.x - t.x; if (dx > 0 && dx < 1.05) R = true; if (dx < 0 && dx > -1.05) L = true; } return !(L && R); };
  const kinds: number[] = Array(pos.length).fill(0);
  if (mah) { const live = pos.map((p) => ({ ...p, gone: false })); let k = 0; for (;;) { const fr = live.map((p, i) => i).filter((i) => !live[i].gone && !covered(live[i], live) && side(live[i], live)); if (fr.length < 2) { const rest = shuffle(live.map((p, i) => i).filter((i) => !live[i].gone), ctx.rand); for (let i = 0; i + 1 < rest.length; i += 2) { kinds[rest[i]] = kinds[rest[i + 1]] = k++ % NK; } break; } shuffle(fr, ctx.rand); kinds[fr[0]] = kinds[fr[1]] = k++ % NK; live[fr[0]].gone = live[fr[1]].gone = true; } }
  else { const bag: number[] = []; for (let i = 0; i < pos.length; i++) bag.push(Math.floor(i / 3) % NK); shuffle(bag, ctx.rand); bag.forEach((k, i) => (kinds[i] = k)); }
  let tiles: T[] = pos.map((p, i) => { const g = mkTile(kinds[i]); g.position.set(p.x, 0.15 + p.l * 0.32, p.z); scene.add(g); return { ...p, k: kinds[i], g, gone: false }; });
  const tray: T[] = [], TZ = 5.6, flying: { g: THREE.Group; t: number }[] = []; let over = false, useBot = false, botT = 1, sel: T | null = null, sets = 0, rival = 0, rivalT = 2.5, shuffles = 2, tm = 0; const rivalHand: number[] = [];
  if (!mah) { const tr = box(7.7, 0.12, 1.5, 0x2b2540, 0.1); tr.position.set(0, 0.02, TZ); tr.castShadow = false; scene.add(tr); }
  const isFree = (t: T) => !t.gone && !covered(t, tiles) && (!mah || side(t, tiles));
  const recolor = () => { for (const t of tiles) if (!t.gone) shade(t.g, isFree(t)); }; recolor();
  const left = () => tiles.filter((t) => !t.gone).length;
  const finish = () => { if (over) return; over = true; if (race) ctx.end({ won: sets > rival, note: `You made ${sets} sets, the rival made ${rival}.` }); else { ctx.addScore(200); ctx.end({ won: true, note: 'The pile is cleared.' }); } };
  const vanish = (g: THREE.Group) => { fx.burst(g.position.x, g.position.y + 0.3, g.position.z, P.sun, 5); flying.push({ g, t: 0.18 }); };
  const take = (t: T) => { if (!isFree(t) || over) return; if (mah) { if (!sel) { sel = t; ctx.sfx('blip'); return; } if (sel === t) { sel = null; return; } if (sel.k !== t.k) { sel = t; ctx.sfx('blip', 0.8); return; } sel.gone = t.gone = true; vanish(sel.g); vanish(t.g); sel = null; ctx.addScore(20); ctx.sfx('pop'); recolor(); if (!left()) finish(); return; }
    t.gone = true; shade(t.g, true); let at = tray.length; for (let i = tray.length - 1; i >= 0; i--) if (tray[i].k === t.k) { at = i + 1; break; } tray.splice(at, 0, t); ctx.sfx('tap'); recolor();
    const same = tray.filter((o) => o.k === t.k); if (same.length >= 3) { for (const o of same.slice(0, 3)) { tray.splice(tray.indexOf(o), 1); const g = o.g; fx.after(0.16, () => vanish(g)); } sets++; ctx.addScore(30); ctx.sfx('coin'); }
    if (tray.length >= 7) { over = true; ctx.sfx('lose'); ctx.end({ won: false, note: race ? `Your tray filled up with ${sets} sets made.` : `The tray filled up with ${left()} tiles left.` }); return; } if (!left() && (!race || true)) finish(); };
  const mahMoves = (): [T, T][] => { const fr = tiles.filter(isFree), out: [T, T][] = []; for (let i = 0; i < fr.length; i++) for (let j = i + 1; j < fr.length; j++) if (fr[i].k === fr[j].k) out.push([fr[i], fr[j]]); return out; };
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input; stage.setView({ target: [0, 0, mah ? 0 : 1.1], dir: [0, 1, 0.42], width: 8.2, height: mah ? 10 : 13 }); stage.shadowArea(12, 0, 0, 1);
      for (const t of tiles) { if (t.gone) continue; t.g.position.y += ((0.15 + t.l * 0.32 + (t === sel ? 0.35 : 0)) - t.g.position.y) * Math.min(1, dt * 14); }
      tray.forEach((t, i) => { const p = t.g.position, k = Math.min(1, dt * 14); p.x += ((i - 3) * 1.06 - p.x) * k; p.z += (TZ - p.z) * k; p.y += (0.25 - p.y) * k; });
      for (const f of flying.slice()) { f.t -= dt; f.g.scale.setScalar(Math.max(0.01, f.t / 0.18)); if (f.t <= 0) { scene.remove(f.g); flying.splice(flying.indexOf(f), 1); } }
      if (over) return;
      if (!useBot && inp.tap) { for (let l = 2; l >= 0; l--) { const p = inp.ground(0.3 + l * 0.32); if (!p) continue; const t = tiles.find((o) => !o.gone && o.l === l && Math.abs(o.x - p.x) < 0.5 && Math.abs(o.z - p.z) < 0.6); if (t) { if (isFree(t)) take(t); else ctx.sfx('hit', 0.6); break; } } }
      if (mah && !mahMoves().length && left()) { if (shuffles > 0) { shuffles--; const live = tiles.filter((t) => !t.gone), ks = shuffle(live.map((t) => t.k), ctx.rand); live.forEach((t, i) => { t.k = ks[i]; scene.remove(t.g); const p = t.g.position.clone(); t.g = mkTile(t.k); t.g.position.copy(p); scene.add(t.g); }); recolor(); ctx.toast('No pairs free: shuffled'); } else { over = true; ctx.end({ won: false, note: `Stuck with ${left()} tiles left.` }); return; } }
      if (race) { rivalT -= dt; if (rivalT <= 0) { rivalT = 1.9; const fr = tiles.filter(isFree); if (fr.length) { const t = fr.find((o) => rivalHand.includes(o.k)) ?? fr[Math.floor(ctx.rand() * fr.length)]; t.gone = true; vanish(t.g); rivalHand.push(t.k); if (rivalHand.filter((k) => k === t.k).length >= 3) { for (let q = 0; q < 3; q++) rivalHand.splice(rivalHand.indexOf(t.k), 1); rival++; ctx.sfx('blip', 0.6); } if (rivalHand.length > 9) rivalHand.shift(); recolor(); if (!left()) finish(); } } }
      ctx.info(mah ? `Tiles ${left()}  ·  Shuffles ${shuffles}` : race ? `You ${sets}  ·  Rival ${rival}  ·  Tray ${tray.length}/7` : `Tiles ${left()}  ·  Tray ${tray.length}/7`);
    },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = race ? 0.5 : 0.4; if (mah) { const m = mahMoves(); if (m.length) { const [a, b] = m[Math.floor(ctx.rand() * m.length)]; sel = null; take(a); take(b); } return; }
      const fr = tiles.filter(isFree); if (!fr.length) return; const cnt = (k: number) => tray.filter((t) => t.k === k).length, frk = (k: number) => fr.filter((t) => t.k === k).length; let best = fr[0], bs = -1e9; for (const t of fr) { const c = cnt(t.k), f = frk(t.k); const s = (c === 2 ? 100 : c === 1 ? (f >= 2 ? 60 : 25) : f >= 3 ? 40 : f === 2 ? 10 : 0) - (c === 0 ? tray.length * 6 : 0) + ctx.rand() * (ctx.attract ? 2 : 14); if (s > bs) { bs = s; best = t; } } take(best); },
  };
}
function finder(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x6b5a48, -0.05)); const rug = box(8.6, 0.06, 10.4, 0x8a6f58, 0.2); rug.position.set(0, 0, -0.6); rug.castShadow = false; scene.add(rug);
  const C = [P.coral, P.sky, P.sun, P.mint, P.grape, P.rose], KINDS = 12, make = (k: number): THREE.Object3D => { const c = C[k % 6], s = Math.floor(k / 6) * 2 + (k % 2); const m = s === 0 ? ball(0.42, c, 1) : s === 1 ? box(0.7, 0.7, 0.7, c, 0.1) : s === 2 ? cone(0.45, 0.85, c, 6) : cyl(0.4, 0.4, 0.7, c, 8); return m; };
  const NAME = (k: number) => ['red', 'blue', 'yellow', 'green', 'purple', 'pink'][k % 6] + ' ' + ['ball', 'box', 'cone', 'drum'][Math.floor(k / 6) * 2 + (k % 2)];
  interface O { k: number; m: THREE.Object3D; x: number; z: number; gone: boolean } const objs: O[] = []; for (let k = 0; k < KINDS; k++) for (let q = 0; q < 4; q++) { const m = make(k), x = (ctx.rand() - 0.5) * 7.6, z = (ctx.rand() - 0.5) * 9.4 - 0.6; m.position.set(x, 0.4 + ctx.rand() * 0.1, z); m.rotation.set(ctx.rand() * 0.6, ctx.rand() * 6, ctx.rand() * 0.6); scene.add(m); objs.push({ k, m, x, z, gone: false }); }
  for (let i = 0; i < 14; i++) { const j = box(0.5 + ctx.rand(), 0.3, 0.4 + ctx.rand() * 0.6, [P.cream, P.sand, 0xb0a090][i % 3], 0.08); j.position.set((ctx.rand() - 0.5) * 7.6, 0.16, (ctx.rand() - 0.5) * 9.4 - 0.6); j.rotation.y = ctx.rand() * 3; scene.add(j); }
  const queue = shuffle(Array.from({ length: KINDS }, (_, i) => i), ctx.rand); let targets: number[] = queue.splice(0, 3), icons: THREE.Object3D[] = [], time = 80, over = false, useBot = false, botT = 1, found = 0; const flying: { m: THREE.Object3D; t: number }[] = [];
  const showIcons = () => { icons.forEach((i) => scene.remove(i)); icons = targets.map((k, i) => { const m = make(k); m.scale.setScalar(0.9); m.position.set((i - 1) * 2.2, 0.5, 5.9); scene.add(m); return m; }); }; showIcons(); const bar = box(8.6, 0.1, 1.6, 0x2b2540, 0.1); bar.position.set(0, 0.02, 5.9); bar.castShadow = false; scene.add(bar);
  const pick = (o: O) => { if (o.gone || over) return; const ti = targets.indexOf(o.k); if (ti < 0) { time -= 4; ctx.sfx('hit'); ctx.toast(`Not a ${NAME(targets[0])}: 4 seconds lost`); return; } o.gone = true; found++; ctx.addScore(20); ctx.sfx('pop'); fx.burst(o.x, 0.6, o.z, C[o.k % 6], 6); flying.push({ m: o.m, t: 0.3 }); if (!objs.some((q) => !q.gone && q.k === o.k)) { ctx.sfx('coin'); if (queue.length) targets[ti] = queue.shift()!; else targets.splice(ti, 1); showIcons(); if (!targets.length) { over = true; ctx.addScore(Math.round(time) * 5); ctx.end({ won: true, note: `Everything found with ${Math.round(time)} seconds to spare.` }); } } };
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; stage.setView({ target: [0, 0, 0.5], dir: [0, 1, 0.4], width: 9, height: 14 }); stage.shadowArea(13, 0, 0, 0);
      for (const f of flying.slice()) { f.t -= dt; f.m.position.y += dt * 4; f.m.scale.setScalar(Math.max(0.01, f.t / 0.3)); if (f.t <= 0) { scene.remove(f.m); flying.splice(flying.indexOf(f), 1); } } icons.forEach((m) => (m.rotation.y += dt));
      if (over) return; time -= dt; if (time <= 0) { over = true; ctx.end({ won: false, note: `Time ran out with ${objs.filter((o) => !o.gone).length} things still hidden.` }); return; }
      if (!useBot && inp.tap) { const p = inp.ground(0.45); if (p) { let best: O | null = null, bd = 0.7; for (const o of objs) { if (o.gone) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < bd) { bd = d; best = o; } } if (best) pick(best); } }
      ctx.info(`Find the ${targets.length} shown below  ·  ${Math.ceil(time)}s`);
    },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.7 : 0.8 + ctx.rand() * 0.7; const c = objs.filter((o) => !o.gone && (targets.includes(o.k) || (!ctx.attract && ctx.rand() < 0.02))); if (c.length) pick(c[Math.floor(ctx.rand() * c.length)]); },
  };
}
function linked(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), W = 7, H = 8, NK = 8; scene.add(slab(60, 60, 0x2f4a5a, -0.05));
  const bag: number[] = []; for (let i = 0; i < W * H; i++) bag.push(Math.floor(i / 2) % NK); shuffle(bag, ctx.rand);
  const cells: (number | null)[] = bag.slice(), g: (THREE.Group | null)[] = cells.map((k, i) => { const t = mkTile(k!, 0.98, 1.1); t.position.set(i % W - (W - 1) / 2, 0.15, (Math.floor(i / W) - (H - 1) / 2) * 1.14); scene.add(t); return t; });
  let sel = -1, time = 160, over = false, useBot = false, botT = 1; const lines: { m: THREE.Mesh; t: number }[] = [];
  const get = (c: number, r: number) => (c < 0 || r < 0 || c >= W || r >= H ? null : cells[c + r * W]);
  const px = (c: number) => c - (W - 1) / 2, pz = (r: number) => (r - (H - 1) / 2) * 1.14;
  // Breadth-first over (cell, direction) with at most two bends; the path may leave the board by one square.
  const path = (a: number, b: number): [number, number][] | null => { if (a === b || cells[a] === null || cells[a] !== cells[b]) return null; const ac = a % W, ar = Math.floor(a / W), bc = b % W, br = Math.floor(b / W), D = [[1, 0], [-1, 0], [0, 1], [0, -1]]; let best: [number, number][] | null = null; const go = (c: number, r: number, d: number, bends: number, trail: [number, number][]) => { if (best) return; let x = c + D[d][0], y = r + D[d][1]; while (x >= -1 && y >= -1 && x <= W && y <= H) { if (x === bc && y === br) { best = [...trail, [x, y]]; return; } if (get(x, y) !== null) return; if (bends < 2) for (let nd = 0; nd < 4; nd++) if (D[nd][0] !== D[d][0] && D[nd][0] !== -D[d][0] || (D[d][0] === 0 && D[nd][0] !== 0)) { if (D[nd][0] === D[d][0] && D[nd][1] === D[d][1]) continue; if (D[nd][0] === -D[d][0] && D[nd][1] === -D[d][1]) continue; go(x, y, nd, bends + 1, [...trail, [x, y]]); if (best) return; } x += D[d][0]; y += D[d][1]; } }; for (let d = 0; d < 4 && !best; d++) go(ac, ar, d, 0, [[ac, ar]]); return best; };
  const moves = (): [number, number] | null => { for (let a = 0; a < W * H; a++) if (cells[a] !== null) for (let b = a + 1; b < W * H; b++) if (cells[b] === cells[a] && path(a, b)) return [a, b]; return null; };
  const link = (a: number, b: number) => { const p = path(a, b); if (!p) return false; for (let i = 0; i + 1 < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[i + 1], len = Math.hypot(px(x2) - px(x1), pz(y2) - pz(y1)), m = box(Math.abs(x2 - x1) ? len : 0.1, 0.1, Math.abs(y2 - y1) ? len : 0.1, P.sun); m.position.set((px(x1) + px(x2)) / 2, 0.5, (pz(y1) + pz(y2)) / 2); m.castShadow = false; scene.add(m); lines.push({ m, t: 0.25 }); } for (const i of [a, b]) { fx.burst(px(i % W), 0.4, pz(Math.floor(i / W)), P.sun, 5); scene.remove(g[i]!); g[i] = null; cells[i] = null; } ctx.addScore(20); ctx.sfx('pop'); if (cells.every((c) => c === null)) { over = true; ctx.addScore(Math.round(time) * 3); ctx.end({ won: true, note: `Board cleared with ${Math.round(time)} seconds left.` }); } else if (!moves()) { const live = cells.map((c, i) => (c === null ? -1 : i)).filter((i) => i >= 0); for (let tries = 0; tries < 30; tries++) { const ks = shuffle(live.map((i) => cells[i]!), ctx.rand); live.forEach((i, q) => (cells[i] = ks[q])); if (moves()) break; } live.forEach((i) => { scene.remove(g[i]!); const t = mkTile(cells[i]!, 0.98, 1.1); t.position.set(px(i % W), 0.15, pz(Math.floor(i / W))); scene.add(t); g[i] = t; }); ctx.toast('No links left: shuffled'); } return true; };
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; stage.setView({ target: [0, 0, 0], dir: [0, 1, 0.35], width: W + 2.2, height: H * 1.14 + 4.5 }); stage.shadowArea(12, 0, 0, 0);
      for (const l of lines.slice()) { l.t -= dt; if (l.t <= 0) { scene.remove(l.m); lines.splice(lines.indexOf(l), 1); } }
      g.forEach((t, i) => { if (t) t.position.y += ((i === sel ? 0.5 : 0.15) - t.position.y) * Math.min(1, dt * 14); });
      if (over) return; time -= dt; if (time <= 0) { over = true; ctx.end({ won: false, note: `Time ran out with ${cells.filter((c) => c !== null).length} tiles left.` }); return; }
      if (!useBot && inp.tap) { const p = inp.ground(0.3); if (p) { const c = Math.round(p.x + (W - 1) / 2), r = Math.round(p.z / 1.14 + (H - 1) / 2); if (get(c, r) !== null) { const i = c + r * W; if (sel < 0) { sel = i; ctx.sfx('blip'); } else if (sel === i) sel = -1; else if (link(sel, i)) sel = -1; else { sel = i; ctx.sfx('blip', 0.8); } } } }
      ctx.info(`Tiles ${cells.filter((c) => c !== null).length}  ·  ${Math.ceil(time)}s`);
    },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.6 : 1.2 + ctx.rand() * 1.6; const m = moves(); if (m) link(m[0], m[1]); },
  };
}
