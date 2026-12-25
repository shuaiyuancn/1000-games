import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';
import { Fx } from '../engine/kit';
import { Boxes } from '../engine/boxes';

// Bridge Engineer. Build something that carries the load, then test it.
//  timber-bridge   add pillars and trusses within the budget, then send the truck
//  draw-bridge     raise the bridge for boats and lower it for cars
//  quake-tower     drop blocks into a tall tower that survives the shaking
//  ramp-maker      set the ramp angle so the car clears the gap
//  domino-planner  fill the gaps so one push topples the whole line
export default function create(ctx: Ctx): Game {
  const V = ctx.variant; return V === 'draw-bridge' ? draw(ctx) : V === 'quake-tower' ? quake(ctx) : V === 'ramp-maker' ? ramp(ctx) : V === 'domino-planner' ? domino(ctx) : timber(ctx);
}
function timber(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), g = new THREE.Group(), LEVELS = 5, DY = 4, SP = 1.15; scene.add(g);
  let level = 0, lives = 3, over = false, W = 6, depth: number[] = [], pil: boolean[] = [], tr: boolean[] = [], budget = 0, run = -1, useBot = false, botT = 1, broke = -1; const pt = new THREE.Vector3();
  const colX = (i: number) => (i - (W - 1) / 2) * SP, cost = () => pil.reduce((a, p, i) => a + (p ? depth[i] * 8 : 0), 0) + tr.filter(Boolean).length * 12;
  const dist = (p: boolean[], i: number) => { let d = Math.min(i + 1, W - i); p.forEach((q, j) => { if (q) d = Math.min(d, Math.abs(i - j)); }); return d; };
  const holds = (p: boolean[], t: boolean[], i: number): boolean => { const d = dist(p, i); if (d <= 1) return true; if (d > 3 || !t[i]) return false; return (t[i - 1] && dist(p, i - 1) < d && holds(p, t, i - 1)) || (t[i + 1] && dist(p, i + 1) < d && holds(p, t, i + 1)) || d === 2 && (dist(p, i - 1) <= 1 || dist(p, i + 1) <= 1); };
  const best = (): [boolean[], boolean[], number] => { let bc = 1e9, bp: boolean[] = [], bt: boolean[] = []; for (let m = 0; m < 1 << W; m++) { const p = depth.map((_, i) => !!(m >> i & 1)), ds = p.map((_, i) => dist(p, i)); if (Math.max(...ds) > 3) continue; const t = ds.map((d) => d >= 2), c = p.reduce((a, q, i) => a + (q ? depth[i] * 8 : 0), 0) + t.filter(Boolean).length * 12; if (c < bc) { bc = c; bp = p; bt = t; } } return [bp, bt, bc]; };
  const truck = new THREE.Group(), tb = box(1.1, 0.5, 0.8, ctx.colors[0], 0.1), cab = box(0.45, 0.45, 0.8, P.white, 0.08); tb.position.y = 0.5; cab.position.set(0.45, 0.85, 0); truck.add(tb, cab); for (const s of [-0.35, 0.35]) { const w = cyl(0.2, 0.2, 0.9, P.ink, 10); w.rotation.x = Math.PI / 2; w.position.set(s, 0.2, 0); truck.add(w); } scene.add(truck);
  let parts: { deck: THREE.Mesh; pil: THREE.Mesh; tr: THREE.Group }[] = [];
  const build = () => { g.clear(); W = 5 + Math.min(level, 3); depth = Array.from({ length: W }, () => 1 + Math.floor(ctx.rand() * 4)); pil = depth.map(() => false); tr = depth.map(() => false); budget = best()[2] + (level < 2 ? 8 : 2); run = -1; broke = -1; truck.position.set(colX(-2.2), DY, 0); truck.rotation.z = 0;
    for (const s of [-1, 1]) { const b = box(6, DY + 4, 3, 0x8c7a5b, 0.1); b.position.set(s * (W * SP / 2 + 3), DY / 2 - 2.05, 0); g.add(b); } const water = slab(80, 200, 0x4aa3df, 0.02); g.add(water);
    parts = depth.map((d, i) => { const fl = box(SP, DY - d, 2.6, 0x9c8b6c, 0.05); fl.position.set(colX(i), (DY - d) / 2 - 0.02, 0); if (d < DY) g.add(fl); const deck = box(SP - 0.04, 0.16, 1.2, P.wood, 0.03); deck.position.set(colX(i), DY - 0.08, 0); g.add(deck); const p = box(0.3, d - 0.16, 0.5, P.bark, 0.04); p.position.set(colX(i), DY - 0.16 - (d - 0.16) / 2, 0); g.add(p); const t = new THREE.Group(); for (const s of [-1, 1]) { const a = box(0.9, 0.1, 0.1, P.sun, 0.02); a.rotation.z = s * 0.8; a.position.set(s * 0.28, 0.33, 0); t.add(a); } t.position.set(colX(i), DY, 0); g.add(t); return { deck, pil: p, tr: t }; }); };
  build();
  ctx.buttons([{ id: 'go', label: 'Send truck' }, { id: 'clear', label: 'Clear' }], (id) => { if (run >= 0 || over) return; if (id === 'clear') { pil.fill(false); tr.fill(false); } else go(); });
  const go = () => { if (cost() > budget) { ctx.toast('Over budget'); ctx.sfx('hit'); return; } run = 0; ctx.sfx('whoosh'); };
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input;
      stage.setView({ target: [0, 2.6, 0], dir: [0, 0.25, 1], width: W * SP + 3.2, height: 9 }); stage.shadowArea(12, 0, 0, 0);
      if (over) return;
      if (run < 0 && !useBot && inp.tap && inp.wall(0, pt)) { const i = Math.round(pt.x / SP + (W - 1) / 2); if (i >= 0 && i < W) { if (pt.y > DY - 0.1) tr[i] = !tr[i]; else pil[i] = !pil[i]; ctx.sfx('tap'); } }
      if (inp.hit('Space') && run < 0) go();
      parts.forEach((p, i) => { p.pil.visible = pil[i]; p.tr.visible = tr[i]; p.deck.visible = broke !== i; });
      if (run >= 0) { run += dt; const x = colX(-2.2) + run * 3.2, i = Math.round(x / SP + (W - 1) / 2);
        if (broke < 0) { truck.position.x = x; if (i >= 0 && i < W && !holds(pil, tr, i)) { broke = i; ctx.sfx('lose'); stage.shake(0.2, 0.3); fx.burst(colX(i), DY, 0, P.wood, 10); run = 100; } else if (x > colX(W + 1)) { ctx.addScore(50 + (budget - cost())); ctx.sfx('win'); level++; if (level >= LEVELS) { over = true; ctx.end({ won: true, note: 'Every valley bridged.' }); return; } ctx.toast(`Valley ${level + 1}`); build(); } }
        else { truck.position.y -= (run - 100) * 14 * dt; truck.rotation.z -= dt * 2; if (run > 101) { lives--; if (lives <= 0) { over = true; ctx.end({ won: level >= 3, note: `The bridge gave way at valley ${level + 1}.` }); return; } ctx.toast(`It broke: ${lives} tries left`); run = -1; broke = -1; truck.position.set(colX(-2.2), DY, 0); truck.rotation.z = 0; } } }
      ctx.info(`Valley ${Math.min(level + 1, LEVELS)}/${LEVELS}  ·  Cost ${cost()}/${budget}  ·  Tries ${lives}`);
    },
    bot(dt) { useBot = true; if (run >= 0 || over) return; botT -= dt; if (botT > 0) return; botT = 0.8; const [p, t] = best(); pil = p.slice(); tr = t.slice(); if (!ctx.attract && ctx.rand() < 0.3) { const i = tr.indexOf(true); if (i >= 0) tr[i] = false; else pil[pil.indexOf(true)] = false; } go(); },
  };
}
function draw(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene); scene.add(slab(30, 30, 0x7ccf8a, -0.3)); const river = slab(3.4, 30, 0x4aa3df, -0.25); scene.add(river); for (const s of [-1, 1]) { const r = box(6.5, 0.3, 1.6, P.road, 0.04); r.position.set(s * 5, -0.05, 0); scene.add(r); }
  const leaf = [-1, 1].map((s) => { const p = new THREE.Group(), m = box(1.75, 0.2, 1.5, P.sun, 0.04); m.position.x = -s * 0.875; p.add(m); p.position.set(s * 1.75, 0, 0); scene.add(p); return p; });
  type Mv = { o: THREE.Object3D; p: number; sp: number; boat: boolean; done?: boolean }; let movers: Mv[] = [], up = 0, want = 0, lives = 3, over = false, tm = 0, carT = 1, boatT = 4, useBot = false, press = false;
  const spawn = (boat: boolean) => { const o = new THREE.Group(); if (boat) { const h = box(0.9, 0.4, 1.9, P.white, 0.12), c = box(0.6, 0.5, 0.7, P.coral, 0.08), mast = cyl(0.05, 0.05, 1.6, P.bark, 5); c.position.set(0, 0.4, 0.3); mast.position.set(0, 1, -0.3); o.add(h, c, mast); } else { const b = box(1, 0.4, 0.7, [P.coral, P.sky, P.grape, P.mint][Math.floor(ctx.rand() * 4)], 0.1), t = box(0.5, 0.3, 0.6, P.white, 0.08); t.position.y = 0.33; o.add(b, t); o.position.y = 0.3; } scene.add(o); movers.push({ o, p: boat ? -11 : -8.5, sp: boat ? 1.8 + ctx.rand() * 0.8 + tm * 0.01 : 3, boat }); };
  const lose = (why: string, x: number, z: number) => { lives--; ctx.sfx('lose'); ctx.buzz(70); stage.shake(0.2, 0.3); fx.burst(x, 0.5, z, P.white, 12); ctx.toast(why); if (lives <= 0 && !over) { over = true; fx.after(0.6, () => ctx.end({ note: 'Three accidents at the bridge.' })); } };
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input; stage.setView({ target: [0, 0, 0.5], dir: [0, 1, 0.75], width: 11, height: 15 }); stage.shadowArea(14, 0, 0, 0);
      if (over) return; if (!useBot) press = inp.justDown || inp.hit('Space'); if (press) { want = want ? 0 : 1; ctx.sfx('tap'); press = false; }
      const busy = movers.some((m) => !m.boat && !m.done && m.p > -2.35 && m.p < 2.2); up = clamp(up + (want && !busy ? 1 : want ? 0 : -1) * dt * 2.2, 0, 1); leaf.forEach((l, i) => { l.rotation.z = (i ? 1 : -1) * up * 1.15; });
      carT -= dt; boatT -= dt; if (carT <= 0) { spawn(false); carT = Math.max(0.75, 2.2 - tm * 0.02) * (0.6 + ctx.rand() * 0.8); } if (boatT <= 0) { spawn(true); boatT = Math.max(2.6, 7 - tm * 0.06) * (0.7 + ctx.rand() * 0.6); }
      const cars = movers.filter((m) => !m.boat);
      for (const m of movers) { if (m.boat) { m.p += m.sp * dt; m.o.position.set(0, 0.1, m.p); if (!m.done && m.p > -1.6 && m.p < 0.5 && up < 0.75) { m.done = true; m.p = 99; lose('A boat hit the bridge', 0, -1); } else if (!m.done && m.p > 1.6) { m.done = true; ctx.addScore(3); ctx.sfx('coin'); } }
        else { const ahead = cars.filter((c) => c !== m && c.p > m.p).reduce((a, c) => Math.min(a, c.p), 99); let lim = ahead - 1.25; if ((want || up > 0.05) && m.p <= -2.4) lim = Math.min(lim, -2.4); if (m.p < lim) m.p = Math.min(lim, m.p + m.sp * dt); m.o.position.set(m.p, 0.3, 0); if (!m.done && m.p > 2.2) { m.done = true; ctx.addScore(1); ctx.sfx('blip'); } } }
      if (cars.filter((c) => c.p < -2.3 && !c.done).length >= 6) { for (const c of cars) if (c.p < -2.3) c.p = 99; lose('Traffic jam!', -5, 0); }
      movers = movers.filter((m) => { if (m.p > 10) { scene.remove(m.o); return false; } return true; });
      ctx.info(`${want ? 'Bridge up' : 'Bridge down'}  ·  Lives ${Math.max(lives, 0)}`);
    },
    bot() { useBot = true; const lag = ctx.attract ? 0 : Math.min(0.9, tm * 0.012); const boatNear = movers.some((m) => m.boat && !m.done && m.p > -1.6 - m.sp * (2.3 - lag * 2.2) && m.p < 1.2); if (boatNear !== !!want) press = true; },
  };
}
function quake(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), W = new Boxes(); scene.add(slab(40, 40, 0x8fcf7a, -0.5));
  const base = W.add({ kind: 'base', x: 0, y: -0.25, w: 4.6, h: 0.5, fixed: true, o: box(4.6, 0.5, 2, P.slate, 0.06) }); scene.add(base.o!); W.floor = -0.5;
  const line = box(7, 0.05, 0.05, mat(P.coral, { emissive: P.coral }), 0); line.castShadow = false; scene.add(line);
  let round = 0, left = 0, over = false, phase: 'build' | 'shake' | 'rest' = 'build', cx = 0, cdir = 1, cw = 1.8, tm = 0, qt = 0, useBot = false, press = false, goal = 3, wait = 0; const held = box(1, 0.7, 1.2, P.wood, 0.06); scene.add(held);
  const COLS = [P.coral, P.sky, P.sun, P.mint, P.grape, P.rose];
  const start = () => { for (const b of W.bodies.slice()) if (b !== base) { scene.remove(b.o!); W.remove(b); } left = 7 + round; goal = 2.6 + round * 0.7; phase = 'build'; base.x = 0; base.vx = 0; nextBlock(); ctx.toast(`Tower ${round + 1}: reach the red line`); };
  const nextBlock = () => { cw = 1.3 + ctx.rand() * 1.1; held.scale.x = cw; (held.material as THREE.MeshStandardMaterial).color.setHex(COLS[Math.floor(ctx.rand() * COLS.length)]); };
  const top = () => W.bodies.filter((b) => b !== base && b.ground && Math.abs(b.x - base.x) < 3.2 && b.y > 0).reduce((a, b) => Math.max(a, b.y + b.h / 2), 0);
  start();
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input, h = top(); stage.setView({ target: [0, Math.max(3.4, h * 0.6 + 1.5), 0], dir: [0, 0.12, 1], width: 9, height: Math.max(9.5, h + 6) }); stage.shadowArea(12, 0, 0, 0);
      line.position.y = goal; if (over) return; if (!useBot) press = inp.justDown || inp.hit('Space');
      if (phase === 'build') { cx += cdir * (2.6 + round * 0.5) * dt; if (Math.abs(cx) > 2.6) { cx = Math.sign(cx) * 2.6; cdir = -cdir; } const hy = Math.max(h + 2.2, 4); held.visible = left > 0 && wait <= 0; held.position.set(cx, hy, 0); wait -= dt;
        if (press && left > 0 && wait <= 0) { const o = box(cw, 0.7, 1.2, (held.material as THREE.MeshStandardMaterial).color.getHex(), 0.06); scene.add(o); W.add({ kind: 'block', x: cx, y: hy, w: cw, h: 0.7, o, vy: -2 }); left--; wait = 0.7; ctx.sfx('thud'); nextBlock(); }
        if (left <= 0 && wait <= -0.6) { phase = 'shake'; qt = 0; ctx.toast('Earthquake!'); ctx.sfx('lose', 0.6); } }
      else if (phase === 'shake') { qt += dt; const A = (0.28 + round * 0.1) * Math.min(1, qt, 4.2 - qt), w = 9; const nx = Math.sin(qt * w) * A; base.vx = (nx - base.x) / dt; base.x = nx; stage.shake(0.05, 0.1); if (qt > 4.2) { phase = 'rest'; qt = 0; base.vx = 0; base.x = 0; } }
      else { qt += dt; if (qt > 1) { const ok = h >= goal - 0.05; const pts = Math.round(h * 20); ctx.addScore(pts); if (!ok) { over = true; ctx.end({ won: round >= 2, note: `The tower ended ${h.toFixed(1)} high, below the line.` }); return; } ctx.sfx('win'); round++; if (round >= 4) { over = true; ctx.end({ won: true, note: 'Four towers survived the quake.' }); return; } start(); } }
      press = false; W.step(dt); for (const b of W.bodies) if (b.o) { b.o.position.set(b.x, b.y, 0); if (b.y < -0.4 && b !== base && Math.abs(b.x) > 2.3) b.ground = false; }
      ctx.info(`Tower ${round + 1}/4  ·  Blocks ${left}  ·  ${h.toFixed(1)}/${goal.toFixed(1)}`);
    },
    bot() { useBot = true; if (phase !== 'build' || left <= 0 || wait > 0) return; const tops = W.bodies.filter((b) => b !== base && b.ground).sort((a, b) => b.y - a.y)[0], tx = tops ? tops.x : 0, n = ctx.attract ? 0.15 : 0.3 + round * 0.22; if (Math.abs(cx - tx) < n) press = true; },
  };
}
function ramp(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), g = new THREE.Group(), LEVELS = 6, G = 12; scene.add(g); scene.add(slab(80, 200, 0x4aa3df, -2));
  let level = 0, lives = 3, over = false, ang = 30, gap = 5, ph = 0, v = 9, state: 'aim' | 'run' | 'air' | 'land' | 'fall' = 'aim', x = -7, y = 0, vx = 0, vy = 0, t = 0, useBot = false, botT = 1; const RL = 2;
  const car = new THREE.Group(), cb = box(1, 0.4, 0.7, ctx.colors[0], 0.1), ct = box(0.5, 0.3, 0.6, P.white, 0.08); cb.position.y = 0.4; ct.position.y = 0.72; car.add(cb, ct); for (const s of [-0.3, 0.3]) { const w = cyl(0.18, 0.18, 0.8, P.ink, 10); w.rotation.x = Math.PI / 2; w.position.set(s, 0.18, 0); car.add(w); } scene.add(car);
  const rampM = box(RL, 0.14, 1.4, P.sun, 0.03), piv = new THREE.Group(); rampM.position.x = RL / 2; piv.add(rampM); piv.position.set(-RL, 0, 0); scene.add(piv);
  const dots = Array.from({ length: 5 }, () => { const d = ball(0.07, mat(P.white, { emissive: 0xffffff }), 0); d.castShadow = false; scene.add(d); return d; });
  const build = () => { g.clear(); gap = 3.5 + level * 0.9 + ctx.rand() * 1.5; ph = level < 2 ? 0 : (ctx.rand() - 0.3) * 3; v = 9 + level * 0.5; const a = box(8, 3, 2.4, 0x8c7a5b, 0.08); a.position.set(-4, -1.5, 0); g.add(a); const b = box(3, 3 + ph + 2, 2.4, 0x8c7a5b, 0.08); b.position.set(gap + 1.5, ph - (3 + ph + 2) / 2, 0); g.add(b); const flag = box(0.1, 1, 0.1, P.coral, 0.02); flag.position.set(gap + 1.5, ph + 0.5, -0.9); g.add(flag); x = -7; y = 0; state = 'aim'; car.rotation.z = 0; };
  build(); const launch = () => { if (state !== 'aim' || over) return; state = 'run'; ctx.sfx('whoosh'); };
  ctx.buttons([{ id: 'go', label: 'Launch' }], launch);
  const lands = (deg: number) => { const a = deg * Math.PI / 180; let px = -RL + Math.cos(a) * RL, py = Math.sin(a) * RL, qx = Math.cos(a) * v, qy = Math.sin(a) * v; for (let k = 0; k < 400; k++) { qy -= G / 100; px += qx / 100; py += qy / 100; if (qy < 0 && py <= ph && px >= gap + 0.3 && px <= gap + 2.7) return true; if (py < ph - 0.3 && px > gap - 0.2) return false; if (py < -2) return false; } return false; };
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; stage.setView({ target: [gap / 2 - 1.5, 2, 0], dir: [0, 0.12, 1], width: gap + 12, height: 10 }); stage.shadowArea(14, 0, 0, 0);
      if (over) return; const a = ang * Math.PI / 180;
      if (state === 'aim') { if (!useBot) { if (inp.down && !inp.justDown) ang = clamp(ang + (inp.y - py0) * 60, 8, 62); ang = clamp(ang + inp.axisY() * 30 * dt, 8, 62); if (inp.hit('Space')) launch(); } py0 = inp.y; }
      else if (state === 'run') { x += v * dt; if (x > -RL) { const d = x + RL; if (d >= RL) { state = 'air'; x = -RL + Math.cos(a) * RL; y = Math.sin(a) * RL; vx = Math.cos(a) * v; vy = Math.sin(a) * v; } else { y = Math.sin(a) * d; car.rotation.z = a; } } }
      else if (state === 'air') { vy -= G * dt; x += vx * dt; y += vy * dt; car.rotation.z = Math.atan2(vy, vx);
        if (vy < 0 && y <= ph && x >= gap + 0.3 && x <= gap + 2.7) { state = 'land'; y = ph; t = 0; car.rotation.z = 0; ctx.sfx('win'); ctx.addScore(20 + Math.round(10 - Math.abs(x - gap - 1.5) * 6)); fx.burst(x, y, 0, P.sun, 8); }
        else if ((y < ph - 0.3 && x > gap - 0.2) || y < -2.5) { state = 'fall'; t = 0; ctx.sfx('lose'); fx.burst(x, -1.8, 0, P.white, 10); } }
      else { t += dt; if (state === 'fall') { y -= 4 * dt; } if (t > 0.9) { if (state === 'land') { level++; if (level >= LEVELS) { over = true; ctx.end({ won: true, note: 'Six clean jumps.' }); return; } ctx.toast(`Jump ${level + 1}`); build(); } else { lives--; if (lives <= 0) { over = true; ctx.end({ won: level >= 3, note: `The car fell short on jump ${level + 1}.` }); return; } ctx.toast(`${lives} cars left`); x = -7; y = 0; state = 'aim'; car.rotation.z = 0; } } }
      piv.rotation.z = a; car.position.set(x, y, 0); dots.forEach((d, i) => { d.visible = state === 'aim'; const tt = (i + 1) * 0.07; d.position.set(-RL + Math.cos(a) * (RL + v * tt), Math.sin(a) * (RL + v * tt) - G / 2 * tt * tt, 0); });
      ctx.info(`Jump ${Math.min(level + 1, LEVELS)}/${LEVELS}  ·  Angle ${Math.round(ang)}°  ·  Cars ${lives}`);
    },
    bot(dt) { useBot = true; if (state !== 'aim' || over) return; botT -= dt; if (botT > 0) return; botT = 0.8; const ok: number[] = []; for (let d = 8; d <= 62; d++) if (lands(d)) ok.push(d); ang = clamp((ok.length ? ok[Math.floor(ok.length / 2)] : 35) + (ctx.attract ? 0 : (ctx.rand() - 0.5) * 9), 8, 62); launch(); },
  };
}
let py0 = 0;
function domino(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), g = new THREE.Group(), LEVELS = 6, SP = 0.62; scene.add(g); scene.add(slab(40, 40, 0xfff4dc, 0));
  let level = 0, lives = 3, over = false, N = 12, cells: number[] = [], spare = 0, fallen: number[] = [], run = -1, useBot = false, botT = 1, meshes: (THREE.Object3D | null)[] = [], given: boolean[] = []; const pt = new THREE.Vector3();
  // cells: 0 empty, 1 domino, 2 rock
  const cx = (i: number) => (i - (N - 1) / 2) * SP, used = () => cells.filter((c, i) => c === 1 && !given[i]).length;
  const draw2 = () => { g.clear(); meshes = cells.map((c, i) => { if (c === 0) { const m = slab(SP * 0.7, 0.5, 0xe9dcc0, 0.01); m.position.x = cx(i); g.add(m); return null; } const m = c === 2 ? ball(0.26, P.stone, 0) : box(0.14, 1, 0.5, i === N - 1 ? P.sun : given[i] ? P.sky : ctx.colors[0], 0.03); const p = new THREE.Group(); m.position.y = c === 2 ? 0.2 : 0.5; p.add(m); p.position.x = cx(i) + (c === 1 ? 0.07 : 0); g.add(p); return p; }); };
  const build = () => { N = 11 + level * 2; cells = Array(N).fill(0); given = Array(N).fill(false); let i = 0; const path = [0]; while (i < N - 1) { i = Math.min(N - 1, i + (ctx.rand() < 0.55 ? 2 : 1)); path.push(i); } for (const p of path) cells[p] = 1; for (let k = 0; k < N; k++) if (!cells[k] && ctx.rand() < 0.5) cells[k] = 2; const inner = path.slice(1, -1); spare = Math.min(inner.length, 2 + level); for (let k = 0; k < spare; k++) { const j = Math.floor(ctx.rand() * inner.length); cells[inner.splice(j, 1)[0]] = 0; } for (let k = 0; k < N; k++) given[k] = cells[k] === 1; spare = solve()?.length ?? spare; run = -1; fallen = []; draw2(); };
  // Fewest extra dominoes so each standing one is within two cells of the next.
  const solve = (): number[] | null => { const bestAt: (number[] | null)[] = Array(N).fill(null); bestAt[0] = []; for (let i = 0; i < N; i++) { const b = bestAt[i]; if (!b) continue; for (const j of [i + 1, i + 2]) { if (j >= N || cells[j] === 2) continue; const add = given[j] ? b : [...b, j]; if (!bestAt[j] || add.length < bestAt[j]!.length) bestAt[j] = add; } } return bestAt[N - 1]; };
  build(); const push = () => { if (run >= 0 || over) return; run = 0; fallen = [0]; ctx.sfx('tap'); };
  ctx.buttons([{ id: 'go', label: 'Push' }, { id: 'clear', label: 'Clear' }], (id) => { if (run >= 0 || over) return; if (id === 'go') push(); else { cells = cells.map((c, i) => (c === 1 && !given[i] ? 0 : c)); draw2(); } });
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; stage.setView({ target: [0, 0.6, 0], dir: [0, 0.5, 1], width: N * SP + 1.2, height: 6 }); stage.shadowArea(12, 0, 0, 0);
      if (over) return;
      if (run < 0 && !useBot && inp.tap && inp.ground(0, pt)) { let i = Math.round(pt.x / SP + (N - 1) / 2); if (inp.wall(0, pt) && pt.y > 0.2) i = Math.round(pt.x / SP + (N - 1) / 2); if (i > 0 && i < N - 1 && !given[i] && cells[i] !== 2) { if (cells[i] === 1) cells[i] = 0; else if (used() < spare) cells[i] = 1; else { ctx.toast('No dominoes left'); } ctx.sfx('tap'); draw2(); } }
      if (inp.hit('Space')) push();
      if (run >= 0) { run += dt; const last = fallen[fallen.length - 1], due = fallen.length * 0.13; fallen.forEach((f, k) => { const m = meshes[f]; if (m) m.rotation.z = -Math.min(1.25, (run - k * 0.13) * 9); });
        if (run >= due) { const nx = [last + 1, last + 2].find((j) => j < N && cells[j] === 1); if (nx !== undefined) { fallen.push(nx); ctx.sfx('blip', 1 + fallen.length * 0.05); }
          else if (run > due + 0.5) { if (last === N - 1) { ctx.addScore(30 + N); ctx.sfx('win'); fx.burst(cx(N - 1), 1, 0, P.sun, 12); level++; if (level >= LEVELS) { over = true; ctx.end({ won: true, note: 'Six lines toppled end to end.' }); return; } ctx.toast(`Line ${level + 1}`); build(); } else { lives--; ctx.sfx('lose'); if (lives <= 0) { over = true; ctx.end({ won: level >= 3, note: `The chain stopped on line ${level + 1}.` }); return; } ctx.toast(`It stopped: ${lives} tries left`); run = -1; fallen = []; draw2(); } } } }
      ctx.info(`Line ${Math.min(level + 1, LEVELS)}/${LEVELS}  ·  Dominoes ${spare - used()}  ·  Tries ${lives}`);
    },
    bot(dt) { useBot = true; if (run >= 0 || over) return; botT -= dt; if (botT > 0) return; botT = 0.7; const s = solve() ?? []; cells = cells.map((c, i) => (c === 1 && !given[i] ? 0 : c)); s.forEach((j, k) => { if (ctx.attract || k > 0 || ctx.rand() > 0.25) cells[j] = 1; }); draw2(); push(); },
  };
}
