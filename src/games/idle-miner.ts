import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, banner, setBanner } from '../engine/kit';

// Idle Miner. Grow income with upgrades, against the clock.
//  deep-mine         miner, lift and cart: the slowest one holds the rest back
//  star-factory      dust into crystals into stars: keep the chain balanced
//  cookie-works      tap the cookie, then buy ovens to bake for you
//  idle-aquarium     fish drop coins: collect them and buy every species
//  monster-lab-idle  hatch blobs and merge matching pairs up to level six
export default function create(ctx: Ctx): Game { const V = ctx.variant; return V === 'cookie-works' ? cookie(ctx) : V === 'idle-aquarium' ? aqua(ctx) : V === 'monster-lab-idle' ? lab(ctx) : chain(ctx); }
const view = (ctx: Ctx, h = 13.6, dz = 0.3, tilt = 0.8) => { ctx.stage.setView({ target: [0, 0.3, dz], dir: [0, 1, tilt], width: 8.6, height: h }); ctx.stage.shadowArea(11, 0, 0, 0); };
const tag = (text: string, h: number, x: number, y: number, z: number, scene: THREE.Object3D, color = '#ffffff') => { const t = banner(text, h, color); t.position.set(x, y, z); t.rotation.x = -0.7; scene.add(t); return t; };
const fmt = (n: number) => (n >= 10000 ? `${(n / 1000).toFixed(1)}k` : String(Math.floor(n)));
function chain(ctx: Ctx): Game {
  const { scene } = ctx, star = ctx.variant === 'star-factory', fx = new Fx(scene); scene.add(slab(60, 60, star ? 0x2b2f4a : 0x8a6a4a, -0.05)); const NAME = star ? ['Dust mill', 'Crystal press', 'Star forge'] : ['Miner', 'Lift', 'Cart'], need = star ? [0, 3, 3] : [0, 1, 1], gain = star ? [1, 4, 15] : [0, 0, 1], base = star ? [3, 0.8, 0.22] : [3, 3, 3], COL = star ? [0xb8c0cc, P.sky, P.sun] : [0x7a7068, 0x7a7068, P.sun];
  const lvl = [0, 0, 0], store = [0, 0, 0], out = [0, 0, 0]; let coins = 0, tm = 0, over = false, useBot = false, botT = 0.5; const LIMIT = 90, GOAL = star ? 40 : 900, rate = (i: number) => base[i] * 1.5 ** lvl[i], cost = (i: number) => Math.round(12 * 1.6 ** lvl[i]);
  const Z = [3.2, 0, -3.2], mach = [0, 1, 2].map((i) => { const m = box(2.2, 1.2, 1.6, [0x5a5f6c, 0x6b6880, 0x8a8f9c][i], 0.15), pile = box(1, 1, 1, mat(COL[i]).clone(), 0.1); m.position.set(-2.4, 0.6, Z[i]); pile.position.set(1.6, 0.2, Z[i]); scene.add(m, pile); const t = tag('', 0.55, 1.4, 1.6, Z[i] - 0.6, scene), w = cyl(0.5, 0.5, 0.25, P.coral, 8); w.position.set(-2.4, 1.4, Z[i]); w.rotation.x = Math.PI / 2; scene.add(w); return { pile, t, w }; });
  for (const z of [1.6, -1.6]) { const a = cone(0.35, 0.7, P.white, 4); a.position.set(1.6, 0.3, z); a.rotation.x = -Math.PI / 2; scene.add(a); }
  const btn = ctx.buttons(NAME.map((n, i) => ({ id: String(i), label: n })), (id) => { if (!useBot) buy(+id); }); const buy = (i: number) => { const c = cost(i); if (over || coins < c) { ctx.sfx('hit', 0.6); return; } coins -= c; lvl[i]++; ctx.sfx('coin'); fx.burst(-2.4, 1.6, Z[i], P.sun, 8); };
  return {
    update(dt) { fx.update(dt); view(ctx, 13.6, 0.2); mach.forEach((m, i) => { const s = i < 2 ? store[i] : out[2]; m.pile.scale.set(1, Math.max(0.1, Math.min(3, Math.sqrt(i < 2 ? s : s % 50) * 0.3)), 1); m.pile.position.y = m.pile.scale.y / 2; setBanner(m.t, i < 2 ? `${fmt(store[i])} waiting` : `${fmt(out[2])} ${star ? 'stars' : 'hauled'}`, i < 2 && store[i] > rate(i + 1) * need[i + 1] * 4 ? '#ffd0c8' : '#ffffff'); m.w.rotation.z -= dt * (1 + lvl[i]) * 1.5; btn.set(String(i), { label: NAME[i], sub: `${rate(i).toFixed(1)}/s · ${cost(i)}`, disabled: coins < cost(i) }); });
      if (over) return; tm += dt; for (let i = 0; i < 3; i++) { let n = rate(i) * dt; if (i > 0) { n = Math.min(n, store[i - 1] / need[i]); store[i - 1] -= n * need[i]; } if (i < 2) store[i] += n; out[i] += n; coins += n * gain[i]; } ctx.setScore(Math.floor(out[2] * (star ? 25 : 1)));
      if (out[2] >= GOAL || tm >= LIMIT) { over = true; const won = out[2] >= GOAL; if (won) { ctx.sfx('win'); ctx.addScore(Math.round((LIMIT - tm) * 10)); } ctx.end({ won, note: won ? `Goal reached in ${Math.round(tm)} seconds.` : `${fmt(out[2])} of ${GOAL} ${star ? 'stars' : 'ore hauled'} when time ran out.` }); }
      ctx.info(`${star ? 'Sparks' : 'Coins'} ${fmt(coins)}  ·  ${fmt(out[2])}/${GOAL}  ·  ${Math.max(0, Math.ceil(LIMIT - tm))}s`); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.3 : 0.6; const eff = [rate(0), rate(1) * need[1], rate(2) * need[1] * need[2]]; let i = eff.indexOf(Math.min(...eff)); if (!ctx.attract && ctx.rand() < 0.15) i = Math.floor(ctx.rand() * 3); if (coins >= cost(i)) buy(i); },
  };
}
function cookie(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0xe8c9a0, -0.05)); const big = new THREE.Group(), c = cyl(2.3, 2.3, 0.5, 0xc98a4a, 22); c.position.y = 0.25; big.add(c); for (let i = 0; i < 9; i++) { const ch = ball(0.24, 0x5a3a2a, 0), a = i * 0.7, r = 0.5 + (i % 3) * 0.6; ch.position.set(Math.cos(a) * r, 0.52, Math.sin(a) * r); big.add(ch); } big.position.set(0, 0, -1); scene.add(big);
  let n = 0, total = 0, tap = 1, tm = 0, over = false, useBot = false, botT = 0.1, buyT = 0.5; const own = [0, 0, 0], BASE = [20, 250, 50], MUL = [1.3, 1.4, 3], LIMIT = 90, GOAL = 4000, cost = (i: number) => Math.round(BASE[i] * MUL[i] ** own[i]), cps = () => own[0] * 2 + own[1] * 15; const ovens: THREE.Mesh[] = [];
  const hit = () => { if (over) return; n += tap; total += tap; big.scale.setScalar(0.93); ctx.sfx('tap', 1 + ctx.rand() * 0.3); fx.burst((ctx.rand() - 0.5) * 3, 0.8, -1 + (ctx.rand() - 0.5) * 3, 0xc98a4a, 2, 3); };
  const buy = (i: number) => { const k = cost(i); if (over || n < k) { ctx.sfx('hit', 0.6); return; } n -= k; own[i]++; ctx.sfx('coin'); if (i === 2) tap *= 2; else if (ovens.length < 16) { const m = box(0.7, i ? 1.1 : 0.6, 0.7, i ? P.coral : 0x8a8f9c, 0.1); m.position.set(-3.6 + (ovens.length % 8) * 1.03, i ? 0.55 : 0.3, 2.6 + Math.floor(ovens.length / 8) * 1); scene.add(m); ovens.push(m); } };
  const btn = ctx.buttons([{ id: '0', label: 'Oven' }, { id: '1', label: 'Bakery' }, { id: '2', label: 'Mitts' }], (id) => { if (!useBot) buy(+id); });
  return {
    update(dt) { fx.update(dt); view(ctx, 13, 0.3); big.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 10)); big.rotation.y += dt * 0.2; ['Oven', 'Bakery', 'Mitts'].forEach((l, i) => btn.set(String(i), { label: l, sub: `${i === 0 ? '+2/s' : i === 1 ? '+15/s' : 'tap x2'} · ${fmt(cost(i))}`, disabled: n < cost(i) }));
      if (over) return; tm += dt; const g = cps() * dt; n += g; total += g; ctx.setScore(Math.floor(total)); if (!useBot && ctx.input.tap) { const p = ctx.input.ground(0.5); if (p && Math.hypot(p.x, p.z + 1) < 2.8) hit(); }
      if (total >= GOAL || tm >= LIMIT) { over = true; const won = total >= GOAL; if (won) ctx.sfx('win'); ctx.end({ won, note: won ? `Four thousand cookies in ${Math.round(tm)} seconds.` : `${fmt(total)} of ${GOAL} cookies baked.` }); }
      ctx.info(`Cookies ${fmt(n)}  ·  ${fmt(total)}/${GOAL}  ·  ${Math.max(0, Math.ceil(LIMIT - tm))}s`); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; buyT -= dt; if (botT <= 0) { botT = ctx.attract ? 0.16 : 0.22; hit(); } if (buyT <= 0) { buyT = 0.5; const pay = [2 / cost(0), 15 / cost(1), tap * 4 / cost(2)], i = pay.indexOf(Math.max(...pay)); if (n >= cost(i)) buy(i); } },
  };
}
function aqua(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x2f78a8, -0.05)); const sand = box(8.4, 0.2, 10.4, 0xe8d9a8, 0.1); sand.position.set(0, 0, -0.6); sand.castShadow = false; scene.add(sand); const SP = [{ n: 'Guppy', cost: 15, inc: 1, c: P.sun, s: 0.22 }, { n: 'Tetra', cost: 50, inc: 4, c: P.coral, s: 0.28 }, { n: 'Angel', cost: 140, inc: 14, c: P.white, s: 0.36 }, { n: 'Puffer', cost: 340, inc: 45, c: P.mint, s: 0.46 }, { n: 'Shark', cost: 750, inc: 140, c: 0x8a8f9c, s: 0.6 }];
  interface F { k: number; m: THREE.Mesh; a: number; r: number; sp: number; cd: number } const fish: F[] = [], drops: { m: THREE.Mesh; v: number; life: number }[] = []; let coins = 15, top = -1, snail = false, tm = 0, over = false, useBot = false, botT = 0.4; const LIMIT = 100, bought = [0, 0, 0, 0, 0], fcost = (k: number) => Math.round(SP[k].cost * 1.25 ** bought[k]);
  const add = (k: number) => { const m = ball(SP[k].s, SP[k].c, 1); m.scale.z = 1.8; scene.add(m); fish.push({ k, m, a: ctx.rand() * 6.28, r: 1 + ctx.rand() * 2.4, sp: (0.5 + ctx.rand() * 0.5) * (ctx.rand() < 0.5 ? 1 : -1), cd: 1 + ctx.rand() * 2 }); bought[k]++; top = Math.max(top, k); };
  const buyFish = (k: number) => { const c = fcost(k); if (over || k > 4 || coins < c) { ctx.sfx('hit', 0.6); return; } coins -= c; add(k); ctx.sfx('pop'); if (k === top && bought[k] === 1) ctx.toast(`${SP[k].n} joins the tank`); };
  const collect = (d: { m: THREE.Mesh; v: number }) => { coins += d.v; ctx.addScore(d.v); scene.remove(d.m); drops.splice(drops.indexOf(d as typeof drops[0]), 1); ctx.sfx('blip', 1.4); };
  const btn = ctx.buttons([{ id: 'm', label: 'More' }, { id: 'n', label: 'New' }, { id: 's', label: 'Snail' }], (id) => { if (!useBot) press(id); }); const press = (id: string) => { if (id === 'm') buyFish(Math.max(0, top)); else if (id === 'n') buyFish(top + 1); else if (!snail && coins >= 120) { coins -= 120; snail = true; ctx.sfx('coin'); const s = ball(0.3, P.grape, 1); s.position.set(3, 0.35, 3.6); scene.add(s); } else ctx.sfx('hit', 0.6); };
  return {
    update(dt) { fx.update(dt); view(ctx, 13.6, 0.2); const t0 = Math.max(0, top); btn.set('m', { label: `More ${SP[t0].n}`, sub: String(fcost(t0)), disabled: coins < fcost(t0) }); btn.set('n', { label: top < 4 ? SP[top + 1].n : 'All owned', sub: top < 4 ? String(fcost(top + 1)) : '', disabled: top >= 4 || coins < fcost(top + 1) }); btn.set('s', { label: snail ? 'Snail helps' : 'Snail', sub: snail ? '' : '120', disabled: snail || coins < 120 });
      for (const f of fish) { f.a += dt * f.sp * 0.7; f.m.position.set(Math.cos(f.a) * f.r, 1 + Math.sin(f.a * 2 + f.r) * 0.3, Math.sin(f.a) * f.r * 1.4 - 0.6); f.m.rotation.y = -f.a + (f.sp > 0 ? 0 : Math.PI); }
      if (over) return; tm += dt; for (const f of fish) { f.cd -= dt; if (f.cd <= 0 && drops.length < 40) { f.cd = 2.5; const m = cyl(0.2, 0.2, 0.08, P.sun, 10); m.position.copy(f.m.position); scene.add(m); drops.push({ m, v: SP[f.k].inc * 4, life: 7 }); } }
      for (const d of drops.slice()) { d.m.position.y = Math.max(0.2, d.m.position.y - dt * 1.2); d.m.rotation.x += dt * 3; d.life -= dt; if (d.life <= 0) { scene.remove(d.m); drops.splice(drops.indexOf(d), 1); } else if (snail && d.m.position.y <= 0.21) collect(d); }
      if (!useBot && ctx.input.down) { const p = ctx.input.ground(0.4); if (p) for (const d of drops.slice()) if (Math.hypot(d.m.position.x - p.x, d.m.position.z - p.z) < 1.1) collect(d); }
      const kinds = bought.filter((b) => b > 0).length; if (kinds >= 5 || tm >= LIMIT) { over = true; const won = kinds >= 5; if (won) { ctx.sfx('win'); ctx.addScore(Math.round((LIMIT - tm) * 20)); } ctx.end({ won, note: won ? `All five species in ${Math.round(tm)} seconds.` : `${kinds} of 5 species when time ran out.` }); }
      ctx.info(`Coins ${fmt(coins)}  ·  Species ${kinds}/5  ·  ${Math.max(0, Math.ceil(LIMIT - tm))}s`); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.3 : 0.5; for (const d of drops.slice()) if (ctx.attract || ctx.rand() < 0.8) collect(d); if (top < 0) { buyFish(0); return; } if (top < 4 && coins >= fcost(top + 1)) { buyFish(top + 1); return; } if (!snail && coins >= 120 && top >= 1) { press('s'); return; } if (top < 4 && fcost(top) < fcost(top + 1) * 0.3 && coins >= fcost(top)) buyFish(top); },
  };
}
function lab(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x3d4266, -0.05)); const C = 4, R = 3, S = 1.9, X = (i: number) => (i % C - 1.5) * S, Z = (i: number) => (Math.floor(i / C) - 1) * S - 0.6, COL = [P.mint, P.sky, P.sun, P.coral, P.grape, P.white], INC = [1, 3, 8, 20, 50, 130];
  const slot: ({ lv: number; m: THREE.Group; t: THREE.Mesh } | null)[] = Array(12).fill(null); for (let i = 0; i < 12; i++) { const p = cyl(0.8, 0.8, 0.12, 0x545a86, 14); p.position.set(X(i), 0, Z(i)); p.castShadow = false; scene.add(p); } const ring = cyl(0.9, 0.9, 0.06, P.white, 16); ring.visible = false; scene.add(ring);
  let coins = 10, hatched = 0, sel = -1, best = 0, tm = 0, over = false, useBot = false, botT = 0.4; const LIMIT = 100, hcost = () => Math.round(8 * 1.11 ** hatched);
  const mk = (i: number, lv: number) => { const g = new THREE.Group(), r = 0.36 + lv * 0.07, b = ball(r, COL[lv - 1], 1), e1 = ball(0.07, P.ink, 0), e2 = ball(0.07, P.ink, 0); b.position.y = r; e1.position.set(-0.13, r * 1.2, r * 0.85); e2.position.set(0.13, r * 1.2, r * 0.85); g.add(b, e1, e2); for (let k = 0; k < lv - 1; k++) { const h = cone(0.08, 0.26, COL[lv - 1], 4); h.position.set((k - (lv - 2) / 2) * 0.2, r * 2, 0); g.add(h); } const t = banner(`Lv ${lv}`, 0.42, '#ffffff'); t.position.set(0, 0.2, 0.95); t.rotation.x = -0.7; g.add(t); g.position.set(X(i), 0.06, Z(i)); scene.add(g); slot[i] = { lv, m: g, t }; best = Math.max(best, lv); };
  const hatch = () => { const e = slot.findIndex((s) => !s), c = hcost(); if (over || e < 0 || coins < c) { ctx.sfx('hit', 0.6); if (e < 0) ctx.toast('No free pad: merge a pair'); return; } coins -= c; hatched++; mk(e, 1); ctx.sfx('pop'); };
  const merge = (a: number, b: number) => { const A = slot[a], B = slot[b]; if (!A || !B || a === b || A.lv !== B.lv || A.lv >= 6) { ctx.sfx('hit', 0.6); return false; } scene.remove(A.m); scene.remove(B.m); slot[a] = null; slot[b] = null; mk(b, A.lv + 1); ctx.addScore(A.lv * 20); ctx.sfx('coin'); fx.burst(X(b), 0.8, Z(b), COL[A.lv], 12); return true; };
  const btn = ctx.buttons([{ id: 'h', label: 'Hatch' }], () => { if (!useBot) hatch(); });
  return {
    update(dt) { fx.update(dt); view(ctx, 12.6, 0.3); ring.visible = sel >= 0 && !!slot[sel]; if (ring.visible) ring.position.set(X(sel), 0.08, Z(sel)); btn.set('h', { label: 'Hatch a blob', sub: String(hcost()), disabled: coins < hcost() }); slot.forEach((s, i) => { if (s) s.m.position.y = 0.06 + Math.abs(Math.sin(tm * 3 + i)) * 0.08; });
      if (over) return; tm += dt; coins += slot.reduce((s, q) => s + (q ? INC[q.lv - 1] : 0), 0) * dt;
      if (!useBot && ctx.input.tap) { const p = ctx.input.ground(0.3); if (p) { const c = Math.round(p.x / S + 1.5), r = Math.round((p.z + 0.6) / S + 1); if (c >= 0 && r >= 0 && c < C && r < R) { const i = c + r * C; if (!slot[i]) sel = -1; else if (sel < 0 || sel === i) { sel = sel === i ? -1 : i; ctx.sfx('blip'); } else { if (!merge(sel, i)) ctx.toast('Only matching levels merge'); sel = -1; } } } }
      if (best >= 6 || tm >= LIMIT) { over = true; const won = best >= 6; if (won) { ctx.sfx('win'); ctx.addScore(Math.round((LIMIT - tm) * 20)); } ctx.end({ won, note: won ? `A level six monster in ${Math.round(tm)} seconds.` : `Best monster: level ${best}. Level six wins.` }); }
      ctx.info(`Goo ${fmt(coins)}  ·  Best Lv ${best}/6  ·  ${Math.max(0, Math.ceil(LIMIT - tm))}s`); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.25 : 0.45; for (let a = 0; a < 12; a++) for (let b = a + 1; b < 12; b++) if (slot[a] && slot[b] && slot[a]!.lv === slot[b]!.lv) { merge(a, b); return; } if (coins >= hcost()) hatch(); },
  };
}
