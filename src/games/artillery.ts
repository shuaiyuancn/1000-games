import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, mat } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';
import { Fx } from '../engine/kit';

// Artillery. Drag back from anywhere and let go to fire; the dots show the first part of the arc.
//  valley-cannons         take turns against a rival across a hill, with wind
//  castle-knockdown       destroy the gold block of each castle in four shots
//  moving-target-cannons  balloons drift, so lead your shots
//  crater-valley          a duel where every blast digs out the ground
//  supply-cannon          land ten crates on the allies' pad
const X0 = -7.5, X1 = 7.5, STEP = 0.25, N = Math.round((X1 - X0) / STEP) + 1, GR = 9;
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, duel = V === 'valley-cannons' || V === 'crater-valley', crater = V === 'crater-valley', castle = V === 'castle-knockdown', moving = V === 'moving-target-cannons', supply = V === 'supply-cannon';
  const fx = new Fx(scene), h = new Float32Array(N), seed = ctx.rand() * 9;
  const gen = () => { for (let i = 0; i < N; i++) { const x = X0 + i * STEP; h[i] = castle ? 1 + Math.sin(x * 0.5 + seed) * 0.25 : 1.6 + Math.sin(x * 0.45 + seed) * 0.8 + (duel ? Math.exp(-x * x / 5) * (1.6 + ctx.rand() * 0.2) : Math.sin(x * 1.1 + seed * 2) * 0.4); } };
  gen();
  const hAt = (x: number) => { const f = clamp((x - X0) / STEP, 0, N - 1.001), i = Math.floor(f); return h[i] + (h[i + 1] - h[i]) * (f - i); };
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 6 * 3), ground = new THREE.Mesh(geo, mat(duel ? 0x7cc672 : castle ? P.leaf : supply ? P.snow : P.sand)); ground.receiveShadow = true; scene.add(ground);
  { const idx: number[] = []; for (let i = 0; i < N - 1; i++) { const a = i * 6; idx.push(a, a + 6, a + 1, a + 1, a + 6, a + 7, a + 2, a + 8, a + 3, a + 3, a + 8, a + 9, a + 4, a + 5, a + 10, a + 5, a + 11, a + 10); } geo.setIndex(idx); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); }
  const rebuild = () => { for (let i = 0; i < N; i++) { const x = X0 + i * STEP, a = i * 18; pos.set([x, h[i], 1.2, x, h[i], -1.2, x, h[i], 1.2, x, -6, 1.2, x, h[i], 1.2, x, h[i], -1.2], a); pos[a + 12] = x; pos[a + 13] = h[i]; pos[a + 14] = 1.2; pos[a + 15] = x; pos[a + 16] = -6; pos[a + 17] = 1.2; pos[a + 6] = x; pos[a + 7] = h[i]; pos[a + 8] = 1.2; pos[a + 9] = x; pos[a + 10] = -6; pos[a + 11] = 1.2; } geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); };
  const flat = (x: number, w: number) => { const y = hAt(x); for (let i = 0; i < N; i++) if (Math.abs(X0 + i * STEP - x) <= w) h[i] = y; };
  const mkCannon = (col: number) => { const g = new THREE.Group(), base = box(0.9, 0.4, 0.8, col, 0.1), barrel = cyl(0.13, 0.16, 0.9, P.ink, 8); base.position.y = 0.2; barrel.geometry.translate(0, 0.45, 0); barrel.position.y = 0.4; g.add(base, barrel); scene.add(g); return { g, barrel }; };
  const meX = -6, foeX = 6; flat(meX, 0.6); if (duel) flat(foeX, 0.6);
  const me = mkCannon(ctx.colors[1]), foe = duel ? mkCannon(P.coral) : null;
  let myHp = 3, foeHp = 3, turn: 0 | 1 = 0, wind = 0, shots = castle ? 4 : moving ? 12 : supply ? 10 : 0, over = false, tm = 0, useBot = false, level = 0, hits = 0, wait = 0, botT = 1, foeErr = 1.6;
  let ang = 0.9, pow = 9, aiming = false; const shell = ball(0.15, P.ink, 1); shell.visible = false; scene.add(shell); let sh: { x: number; y: number; vx: number; vy: number; by: 0 | 1 } | null = null;
  const dots = Array.from({ length: 9 }, () => { const d = ball(0.07, mat(P.white, { emissive: 0xffffff }), 0); d.castShadow = false; scene.add(d); return d; });
  // castle blocks, balloons, pad
  interface Blk { o: THREE.Mesh; c: number; r: number; gold: boolean } const blocks: Blk[] = [], BS = 0.62, CX = 3.2;
  const bx = (c: number) => CX + c * BS, by = (b: Blk) => hAt(CX + 1.2) + b.r * BS + BS / 2;
  const balloons: { o: THREE.Object3D; x: number; y: number; vx: number }[] = []; let padX = 4, padM: THREE.Mesh | null = null;
  const build = () => { for (const b of blocks.splice(0)) scene.remove(b.o); const cols = 4 + Math.min(2, Math.floor(level / 2)), gc = 1 + Math.floor(ctx.rand() * (cols - 2)); for (let c = 0; c < cols; c++) { const ht = 2 + Math.floor(ctx.rand() * (2 + Math.min(level, 3))) + (c === gc ? 0 : 1); for (let r = 0; r < ht; r++) { const gold = c === gc && r === 0, o = box(BS - 0.04, BS - 0.04, 1, gold ? mat(P.sun, { emissive: 0x7a5a00 }) : (c + r) % 2 ? P.stone : P.slate, 0.06); scene.add(o); blocks.push({ o, c, r, gold }); } } shots = 4; };
  const newWind = () => { wind = duel || supply ? Math.round((ctx.rand() - 0.5) * 5 * 10) / 10 : 0; };
  const setPad = () => { padX = 1 + ctx.rand() * 5.5; flat(padX, 0.9); rebuild(); if (padM) scene.remove(padM); padM = box(1.7, 0.12, 1.6, P.mint, 0.04); padM.position.set(padX, hAt(padX) + 0.06, 0); scene.add(padM); };
  if (castle) { flat(CX + 1.2, 2.6); build(); } if (supply) setPad(); newWind(); rebuild();
  const spawnBalloon = () => { const s = ctx.rand() < 0.5 ? -1 : 1, o = new THREE.Group(), b = ball(0.5, ctx.colors[Math.floor(ctx.rand() * 5)], 1), st = box(0.03, 0.7, 0.03, P.ink, 0.01); st.position.y = -0.8; o.add(b, st); scene.add(o); balloons.push({ o, x: s > 0 ? 0 : X1 + 0.5, y: 4.5 + ctx.rand() * 4, vx: s * (0.9 + ctx.rand() * 1.4 + hits * 0.08) }); };
  const muzzle = (who: 0 | 1, a: number) => { const x = who ? foeX : meX, y = hAt(x) + 0.4; return { x: x + Math.cos(a) * 0.9 * (who ? -1 : 1), y: y + Math.sin(a) * 0.9 }; };
  const sim = (who: 0 | 1, a: number, p: number, steps = 480): { x: number; y: number; hit?: string } => { const m = muzzle(who, a); let x = m.x, y = m.y, vx = Math.cos(a) * p * (who ? -1 : 1), vy = Math.sin(a) * p; for (let i = 0; i < steps; i++) { vx += wind * 0.35 / 60; vy -= GR / 60; x += vx / 60; y += vy / 60; if (x < X0 - 1 || x > X1 + 1) return { x, y: -9 }; if (castle && blocks.some((b) => Math.abs(bx(b.c) - x) < BS / 2 + 0.1 && Math.abs(by(b) - y) < BS / 2 + 0.1)) return { x, y, hit: 'block' }; if (y <= hAt(x)) return { x, y }; } return { x, y }; };
  const fire = (who: 0 | 1, a: number, p: number) => { const m = muzzle(who, a); sh = { x: m.x, y: m.y, vx: Math.cos(a) * p * (who ? -1 : 1), vy: Math.sin(a) * p, by: who }; shell.visible = true; (who ? foe! : me).barrel.rotation.z = (who ? 1 : -1) * (Math.PI / 2 - a); ctx.sfx('shoot'); if (!duel && !castle) shots--; if (castle) shots--; };
  const boom = (x: number, y: number) => { fx.burst(x, y + 0.2, 0, P.sun, 12, 5); ctx.sfx('thud'); stage.shake(0.25, 0.2); const R = crater ? 1.5 : 1;
    if (crater) { for (let i = 0; i < N; i++) { const d = Math.abs(X0 + i * STEP - x); if (d < R) h[i] = Math.max(0.3, Math.min(h[i], y - Math.sqrt(R * R - d * d) * 0.8)); } rebuild(); }
    if (duel) { for (const who of [0, 1] as const) { const tx = who ? foeX : meX; if (Math.hypot(tx - x, hAt(tx) + 0.3 - y) < R + 0.35) { if (who) { foeHp--; ctx.addScore(100); ctx.toast('Hit!'); } else { myHp--; ctx.buzz(80); ctx.toast('You were hit'); } } } }
    if (castle) { let gold = false; for (const b of [...blocks]) if (Math.hypot(bx(b.c) - x, by(b) - y) < 0.95) { scene.remove(b.o); blocks.splice(blocks.indexOf(b), 1); fx.burst(bx(b.c), by(b), 0, b.gold ? P.sun : P.stone, 4, 3); if (b.gold) gold = true; } for (let c = 0; c < 8; c++) blocks.filter((b) => b.c === c).sort((a, b) => a.r - b.r).forEach((b, i) => { b.r = i; });
      if (gold) { ctx.addScore(100 + shots * 50); ctx.sfx('win'); level++; hits++; if (level >= 5) { over = true; fx.after(0.8, () => ctx.end({ won: true, note: 'All five castles knocked down.' })); } else { ctx.toast(`Castle ${level + 1}`); fx.after(0.9, build); } } else if (shots <= 0) { over = true; fx.after(0.8, () => ctx.end({ won: false, note: `Out of shots at castle ${level + 1}.` })); } }
    if (supply) { const d = Math.abs(x - padX), pts = d < 0.25 ? 3 : d < 0.55 ? 2 : d < 0.85 ? 1 : 0; if (pts) { hits++; ctx.addScore(pts * 10); ctx.sfx('coin'); ctx.toast(pts === 3 ? 'Dead centre' : 'Delivered'); } else ctx.toast('Missed the pad'); if (shots <= 0) { over = true; fx.after(0.8, () => ctx.end({ won: hits >= 6, note: `${hits} of 10 crates delivered.` })); } else fx.after(0.7, () => { setPad(); newWind(); }); }
    if (moving && shots <= 0) { over = true; fx.after(0.6, () => ctx.end({ note: `You popped ${hits} balloons with 12 shots.` })); } };
  const endTurn = () => { if (!duel) return; if (foeHp <= 0) { over = true; ctx.addScore(myHp * 100); ctx.sfx('win'); ctx.end({ won: true, note: `You won with ${myHp} armour left.` }); } else if (myHp <= 0) { over = true; ctx.sfx('lose'); ctx.end({ won: false, note: 'The rival cannon won.' }); } else { turn = turn ? 0 : 1; newWind(); wait = 0.8; botT = 0.9; } };
  const solve = (who: 0 | 1, tx: number, ty: number, err: number) => { let best = { a: 0.9, p: 9, d: 1e9 }; for (let a = 0.35; a <= 1.35; a += 0.05) for (let p = 5; p <= 15; p += 0.25) { const r = sim(who, a, p), d = Math.hypot(r.x - tx, r.y - ty); if (d < best.d) best = { a, p, d }; } return { a: best.a + (ctx.rand() - 0.5) * 0.05 * err, p: best.p + (ctx.rand() - 0.5) * 1.4 * err }; };
  return {
    update(dt) {
      fx.update(dt); tm += dt; wait -= dt; const inp = ctx.input;
      for (const who of [0, 1] as const) { const c = who ? foe : me; if (c) { const x = who ? foeX : meX; c.g.position.set(x, hAt(x), 0); } } me.barrel.rotation.z = -(Math.PI / 2 - ang); for (const b of blocks) b.o.position.set(bx(b.c), by(b), 0);
      const myTurn = !sh && !over && wait <= 0 && (!duel || turn === 0);
      if (myTurn && !useBot) { const ax = inp.axisX(), ay = inp.axisY(); if (ax || ay) { ang = clamp(ang + ay * dt * 0.8, 0.2, 1.45); pow = clamp(pow + ax * dt * 5, 4, 15); aiming = true; } if (inp.down) { const dx = inp.startX - inp.x, dy = inp.startY - inp.y, l = Math.hypot(dx, dy * 1.6); if (l > 0.06) { aiming = true; ang = clamp(Math.atan2(dy * 1.6, Math.max(0.02, dx)), 0.2, 1.45); pow = clamp(4 + l * 11, 4, 15); } } if ((inp.justUp || inp.hit('Space')) && aiming) { fire(0, ang, pow); aiming = false; } }
      const show = myTurn && aiming; if (show) { const m = muzzle(0, ang); let x = m.x, y = m.y, vx = Math.cos(ang) * pow, vy = Math.sin(ang) * pow; dots.forEach((d) => { for (let k = 0; k < 5; k++) { vx += wind * 0.35 / 60; vy -= GR / 60; x += vx / 60; y += vy / 60; } d.position.set(x, y, 0); d.visible = true; }); } else dots.forEach((d) => { d.visible = false; });
      if (duel && turn === 1 && !sh && !over && wait <= 0) { const s = solve(1, meX, hAt(meX), foeErr); foeErr = Math.max(0.35, foeErr * 0.78); fire(1, s.a, s.p); }
      if (sh) { for (let k = 0; k < 2; k++) { sh.vx += wind * 0.35 * dt / 2; sh.vy -= GR * dt / 2; sh.x += sh.vx * dt / 2; sh.y += sh.vy * dt / 2; let done = false;
          if (moving) { const b = balloons.find((q) => Math.hypot(q.x - sh!.x, q.y - sh!.y) < 0.62); if (b) { scene.remove(b.o); balloons.splice(balloons.indexOf(b), 1); hits++; ctx.addScore(10); ctx.sfx('pop'); fx.burst(b.x, b.y, 0, P.coral, 8); } }
          if (castle && blocks.some((b) => Math.abs(bx(b.c) - sh!.x) < BS / 2 + 0.1 && Math.abs(by(b) - sh!.y) < BS / 2 + 0.1)) done = true;
          if (sh.x < X0 - 1 || sh.x > X1 + 1 || sh.y < -2) { const s2 = sh; sh = null; shell.visible = false; if (castle || supply || moving) boom(s2.x, -5); endTurn(); break; }
          if (done || sh.y <= hAt(sh.x)) { const s2 = sh; sh = null; shell.visible = false; boom(s2.x, s2.y); endTurn(); break; } }
        if (sh) shell.position.set(sh.x, sh.y, 0); }
      if (moving && !over) { if (balloons.length < 3 && ctx.rand() < dt * 1.5) spawnBalloon(); for (let i = balloons.length - 1; i >= 0; i--) { const b = balloons[i]; b.x += b.vx * dt; b.o.position.set(b.x, b.y + Math.sin(tm * 2 + i) * 0.15, 0); if (b.x < -0.5 || b.x > X1 + 1) { scene.remove(b.o); balloons.splice(i, 1); } } }
      const w = wind ? `  ·  Wind ${Math.abs(wind).toFixed(1)} ${wind > 0 ? '→' : '←'}` : '';
      ctx.info(duel ? `You ${myHp}  ·  Rival ${foeHp}${w}` : castle ? `Castle ${Math.min(level + 1, 5)}/5  ·  Shots ${shots}` : `${supply ? 'Crates' : 'Shots'} ${shots}${w}`);
      stage.setView({ target: [0, 4.6, 0], dir: [0, 0.08, 1], width: 16.5, height: 13 }); stage.shadowArea(11, 0, 2, 0);
    },
    bot(dt) {
      useBot = true; if (sh || over || wait > 0 || (duel && turn === 1)) return; botT -= dt; aiming = true; if (botT > 0) return; botT = 1;
      const err = ctx.attract ? 0.5 : 1.1;
      if (duel) { const s = solve(0, foeX, hAt(foeX), err); ang = s.a; pow = s.p; }
      else if (castle) { const g = blocks.find((b) => b.gold); if (!g) return; const top = blocks.filter((b) => b.c === g.c).sort((a, b) => b.r - a.r)[0]; let best = { a: 1, p: 9, d: 1e9 }; for (let a = 0.3; a <= 1.4; a += 0.04) for (let p = 5; p <= 15; p += 0.25) { const r = sim(0, a, p), d = Math.hypot(r.x - bx(g.c), r.y - by(g)) + (r.hit ? 0 : 2); if (d < best.d) best = { a, p, d }; } void top; ang = best.a + (ctx.rand() - 0.5) * 0.04 * err; pow = best.p + (ctx.rand() - 0.5) * err; }
      else if (supply) { const s = solve(0, padX, hAt(padX), err * 0.5); ang = s.a; pow = s.p; }
      else { const b = balloons[0]; if (!b) { botT = 0.2; return; } let best = { a: 1, p: 9, d: 1e9 }; for (let a = 0.5; a <= 1.4; a += 0.05) for (let p = 7; p <= 15; p += 0.5) { const m = muzzle(0, a); let x = m.x, y = m.y, vx = Math.cos(a) * p, vy = Math.sin(a) * p; for (let i = 0; i < 240; i++) { vy -= GR / 60; x += vx / 60; y += vy / 60; const d = Math.hypot(x - (b.x + b.vx * i / 60), y - b.y); if (d < best.d) best = { a, p, d }; } } ang = best.a; pow = best.p + (ctx.rand() - 0.5) * err * 0.6; }
      fire(0, ang, pow); aiming = false;
    },
  };
}
