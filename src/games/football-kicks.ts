import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp, damp } from '../engine/rng';
import { Fx, person } from '../engine/kit';

// Football Kicks. Flick from the ball toward the goal; bend the flick to curve the shot.
//  free-kick-hero       beat the wall and the keeper, ten kicks
//  penalty-shootout     five kicks each: you shoot, then you keep goal
//  keeper-hands         only save: move the gloves to the ball
//  crossbar-challenge   hit the marked targets in the goal mouth
//  dribble-street       steer past defenders on a street pitch
const GZ = -14, GW = 3.6, GH = 2.4;
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, free = V === 'free-kick-hero', pens = V === 'penalty-shootout', keep = V === 'keeper-hands', cross = V === 'crossbar-challenge', drib = V === 'dribble-street';
  const fx = new Fx(scene); scene.add(slab(60, 80, drib ? P.slate : 0x58b368, 0));
  if (drib) return dribble(ctx, fx);
  const goalAt = (z: number) => { const g = new THREE.Group(); for (const s of [-1, 1]) { const p = cyl(0.09, 0.09, GH, P.white, 6); p.position.set(s * GW, GH / 2, 0); g.add(p); } const bar = cyl(0.09, 0.09, GW * 2, P.white, 6); bar.rotation.z = Math.PI / 2; bar.position.y = GH; const net = box(GW * 2, GH, 0.05, mat(P.white, { opacity: 0.25 }), 0.01); net.position.set(0, GH / 2, -1); net.castShadow = false; g.add(bar, net); g.position.z = z; scene.add(g); return g; };
  const farGoal = goalAt(GZ), nearGoal = goalAt(0); nearGoal.rotation.y = Math.PI;
  const bm = ball(0.22, P.white, 1); scene.add(bm);
  const keeper = person(P.sun); scene.add(keeper); const shooter = person(P.coral); shooter.rotation.y = Math.PI; scene.add(shooter);
  const gloves = new THREE.Group(); for (const s of [-1, 1]) { const g = box(0.42, 0.5, 0.16, P.mint, 0.1); g.position.x = s * 0.3; gloves.add(g); } scene.add(gloves);
  const wallM: THREE.Object3D[] = []; let wallX = 0, wallN = 0;
  const targets: { o: THREE.Mesh; x: number; y: number; r: number; pts: number }[] = [];
  let mode: 'shoot' | 'save' = keep ? 'save' : 'shoot', kicks = keep ? 0 : pens ? 5 : 10, goals = 0, rival = 0, saves = 0, lives = 3, round = 0, over = false, tm = 0, useBot = false, wait = 0.6, botT = 0.8;
  let b = { x: 0, y: 0.22, z: 0, vx: 0, vy: 0, vz: 0, cur: 0, live: false }, kx = 0, gx = 0, gy = 1.2, ballX = 0, done = false;
  const path: [number, number][] = [];
  const setTargets = () => { for (const t of targets.splice(0)) scene.remove(t.o); const spots: [number, number, number, number][] = [[-GW + 0.6, GH - 0.5, 0.5, 30], [GW - 0.6, GH - 0.5, 0.5, 30], [-GW + 0.6, 0.5, 0.5, 20], [GW - 0.6, 0.5, 0.5, 20], [0, GH - 0.4, 0.4, 50]]; const k = Math.floor(ctx.rand() * 5), k2 = (k + 1 + Math.floor(ctx.rand() * 4)) % 5; for (const i of [k, k2]) { const [x, y, r, pts] = spots[i], o = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 5, 20), mat(P.sun, { emissive: 0x9a6a00 })); o.position.set(x, y, GZ + 0.1); scene.add(o); targets.push({ o, x, y, r, pts }); } };
  const setup = () => { done = false; b = { x: 0, y: 0.22, z: mode === 'shoot' ? 0 : GZ + 3, vx: 0, vy: 0, vz: 0, cur: 0, live: false }; kx = 0;
    if (mode === 'shoot') { ballX = free || cross ? (ctx.rand() - 0.5) * 5 : 0; b.x = ballX; b.z = free ? 4 + ctx.rand() * 3 : pens ? -3 : 2;
      for (const w of wallM.splice(0)) scene.remove(w); if (free) { wallN = 2 + Math.min(3, Math.floor(round / 3)); wallX = ballX * 0.55 + (ctx.rand() - 0.5) * 0.8; for (let i = 0; i < wallN; i++) { const p = person(P.sky); p.position.set(wallX + (i - (wallN - 1) / 2) * 0.6, 0, -5); p.rotation.y = Math.PI; scene.add(p); wallM.push(p); } }
      if (cross) setTargets(); }
    else { wait = 0.9 + ctx.rand() * 0.6; }
    round++; };
  setup();
  const kick = (dx: number, dy: number, curve: number) => { if (b.live || over || mode !== 'shoot' || done) return; const p = clamp(dy, 0.15, 1); b.vx = dx * 12; b.vz = -(11 + p * 12); b.vy = 2.5 + p * 7.5; b.cur = clamp(curve, -1, 1) * 16; b.live = true; ctx.sfx('thud'); kicks--; };
  const rivalShot = () => { const tx = (ctx.rand() - 0.5) * GW * 1.9, ty = 0.4 + ctx.rand() * (GH - 0.5), sp = keep ? 13 + Math.min(12, saves * 0.9) : 15 + ctx.rand() * 4, t = Math.abs(b.z) / sp; b.vx = (tx - b.x) / t; b.vz = sp; b.vy = (ty - b.y) / t + 4.5 * t; b.cur = 0; b.live = true; ctx.sfx('thud'); };
  const result = (goal: boolean, why = '') => { if (done) return; done = true; b.live = false;
    if (mode === 'shoot') { if (goal) { goals++; if (!cross) ctx.addScore(pens ? 1 : 10); ctx.sfx('win'); ctx.toast(why || 'Goal!'); fx.burst(b.x, b.y, b.z, P.sun, 10); } else { ctx.sfx('hit'); ctx.toast(why || 'No goal'); } }
    else { if (goal) { rival++; lives--; ctx.sfx('hit'); ctx.buzz(60); ctx.toast('It went in'); } else { saves++; ctx.addScore(pens ? 1 : 10); ctx.sfx('coin'); ctx.toast(why || 'Saved!'); fx.burst(b.x, b.y, 0.2, P.mint, 8); } }
    fx.after(1, () => { if (over) return;
      if (pens) { if (mode === 'shoot') mode = 'save'; else { mode = 'shoot'; if (kicks <= 0) { over = true; const mine = goals, theirs = rival; ctx.end({ won: mine > theirs, note: `You scored ${mine}, the rival scored ${theirs}.` }); return; } } }
      else if (keep) { if (lives <= 0) { over = true; ctx.end({ note: `You made ${saves} saves.` }); return; } }
      else if (kicks <= 0) { over = true; ctx.end({ won: goals >= 5, note: cross ? `You hit ${goals} targets with ten kicks.` : `${goals} goals from ten free kicks.` }); return; }
      setup(); }); };
  const pt = new THREE.Vector3();
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input;
      if (mode === 'shoot') stage.setView({ target: [b.live ? 0 : ballX * 0.5, 1.6, -6], dir: [0, 0.32, 1], width: 9.5, height: 12.5, fov: 50 }); else stage.setView({ target: [0, 1.5, -3], dir: [0, 0.3, 1], width: 9, height: 9, fov: 50 });
      stage.shadowArea(14, 0, 0, -6); farGoal.visible = mode === 'shoot'; nearGoal.visible = mode === 'save'; keeper.visible = mode === 'shoot'; shooter.visible = mode === 'save'; gloves.visible = mode === 'save';
      if (over) return;
      if (mode === 'shoot') {
        if (!useBot && !b.live) { if (inp.down) path.push([inp.x, inp.y]); if (inp.justUp && path.length > 1) { const [sx, sy] = path[0], [ex, ey] = path[path.length - 1], [mx] = path[Math.floor(path.length / 2)]; if (ey - sy > 0.08) kick((ex - sx) * 1.1, (ey - sy) * 1.1, (mx - (sx + ex) / 2) * -9); } if (!inp.down) path.length = 0; if (inp.hit('Space')) kick(inp.axisX() * 0.25, 0.6, 0); }
        if (b.live) { b.vx += b.cur * dt; b.vy -= 9.5 * dt; const pz = b.z; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 0.22) { b.y = 0.22; b.vy = Math.abs(b.vy) * 0.45; }
          if (free && pz > -5 && b.z <= -5 && Math.abs(b.x - wallX) < wallN * 0.3 + 0.25 && b.y < 1.6) return result(false, 'Blocked by the wall');
          const tgo = (b.z - GZ) / -b.vz, px = b.x + b.vx * tgo + 0.5 * b.cur * tgo * tgo; if (!cross) kx = damp(kx, clamp(px, -GW + 0.4, GW - 0.4), tgo < 0.5 ? 3 : 0.4, dt);
          if (b.z <= GZ) { const inGoal = Math.abs(b.x) < GW - 0.1 && b.y < GH - 0.1; if (cross) { const t = targets.find((q) => Math.hypot(q.x - b.x, q.y - b.y) < q.r + 0.1); if (t) { ctx.addScore(t.pts); return result(true, `Target +${t.pts}`); } if (Math.abs(b.y - GH) < 0.2 && Math.abs(b.x) < GW) { ctx.addScore(40); return result(true, 'Crossbar +40'); } return result(false, inGoal ? 'In the goal, but no target' : 'Wide'); }
            if (!inGoal) return result(false, Math.abs(b.x) < GW + 0.2 && b.y < GH + 0.2 ? 'Off the woodwork' : 'Wide'); if (Math.abs(b.x - kx) < 0.62 && b.y < 2) return result(false, 'Saved by the keeper'); return result(true); }
          if (b.z < GZ - 2 || tm > 1e6) return result(false); }
        keeper.position.set(kx, 0, GZ + 0.3); keeper.rotation.y = Math.PI;
      } else {
        if (!useBot && inp.wall(0, pt)) { gx = clamp(pt.x, -GW, GW); gy = clamp(pt.y, 0.3, GH); } const ax = inp.axisX(), ay = inp.axisY(); if (!useBot && (ax || ay)) { gx = clamp(gx + ax * 7 * dt, -GW, GW); gy = clamp(gy + ay * 5 * dt, 0.3, GH); }
        gloves.position.set(gx, gy, 0); shooter.position.set(0, 0, GZ + 2.4);
        if (!b.live && !done) { wait -= dt; if (wait <= 0) rivalShot(); }
        if (b.live) { b.vy -= 9 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 0.22) { b.y = 0.22; b.vy = Math.abs(b.vy) * 0.5; } if (b.z >= 0) { if (Math.abs(b.x - gx) < 0.85 && Math.abs(b.y - gy) < 0.7) result(false); else result(Math.abs(b.x) < GW && b.y < GH, 'Wide: no goal'); } }
      }
      bm.position.set(b.x, b.y, b.z); bm.rotation.x -= dt * 8;
      ctx.info(pens ? `You ${goals}  ·  Rival ${rival}  ·  ${mode === 'shoot' ? 'Your kick' : 'Save it'}` : keep ? `Lives ${lives}` : `Kicks left ${kicks}`);
    },
    bot(dt) {
      useBot = true; if (over || done) return;
      if (mode === 'save') { if (b.live) { const t = -b.z / b.vz, px = b.x + b.vx * t, py = b.y + b.vy * t - 4.5 * t * t, lag = ctx.attract ? 7 : 4.2 - Math.min(1.6, saves * 0.12); gx = damp(gx, clamp(px, -GW, GW), lag, dt); gy = damp(gy, clamp(py, 0.3, GH), lag, dt); } return; }
      if (b.live) return; botT -= dt; if (botT > 0) return; botT = 1.2;
      let tx = (ctx.rand() < 0.5 ? -1 : 1) * (GW - 0.7), ty = free ? 1.9 : 1.2; if (cross && targets[0]) { tx = targets[0].x; ty = targets[0].y; } const dz = b.z - GZ, err = ctx.attract ? 0.02 : 0.07; let dy = 0.4, bd = 9; for (let p = 0.15; p <= 1; p += 0.02) { const t = dz / (11 + p * 12), y = 0.22 + (2.5 + p * 7.5) * t - 4.75 * t * t, d = Math.abs(y - ty); if (d < bd) { bd = d; dy = p; } }
      const t2 = dz / (11 + dy * 12); kick((tx - b.x) / t2 / 12 + (ctx.rand() - 0.5) * err, dy + (ctx.rand() - 0.5) * err, 0);
    },
  };
}
function dribble(ctx: Ctx, fx: Fx): Game {
  const { scene, stage } = ctx, HW = 3.4, me = person(ctx.colors[0]), bl = ball(0.2, P.white, 1); scene.add(me, bl);
  const defs: { o: ReturnType<typeof person>; x: number; z: number; v: number; done: boolean }[] = [], lines: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) { const l = box(HW * 2 + 1, 0.02, 0.15, P.white, 0.01); l.position.set(0, 0.01, -i * 5); scene.add(l); lines.push(l); }
  for (const s of [-1, 1]) { const w = box(0.3, 1, 200, P.wood, 0.05); w.position.set(s * (HW + 0.6), 0.5, -80); scene.add(w); }
  let x = 0, z = 0, tx = 0, lives = 3, over = false, nextZ = -10, n = 0, useBot = false, inv = 0, tm = 0; const pt = new THREE.Vector3();
  return {
    update(dt) {
      fx.update(dt); if (over) return; tm += dt; inv -= dt; const inp = ctx.input, sp = Math.min(5.5 + n * 0.08, 11);
      while (nextZ > z - 40) { const k = n > 12 && ctx.rand() < 0.35 ? 2 : 1; for (let i = 0; i < k; i++) { const o = person(P.sky); scene.add(o); defs.push({ o, x: (ctx.rand() - 0.5) * HW * 1.6, z: nextZ - i * 1.2, v: (ctx.rand() < 0.5 ? -1 : 1) * (1 + ctx.rand() * 1.8 + n * 0.04), done: false }); } nextZ -= Math.max(4, 7 - n * 0.06); n++; }
      if (!useBot) { const ax = inp.axisX(); if (ax) tx = clamp(tx + ax * 8 * dt, -HW, HW); else if (inp.down && inp.ground(0, pt)) tx = clamp(pt.x, -HW, HW); }
      x = damp(x, tx, 9, dt); z -= sp * dt; me.position.set(x, 0, z); me.step(tm * 12); me.visible = inv <= 0 || Math.floor(tm * 14) % 2 === 0; bl.position.set(x + Math.sin(tm * 9) * 0.15, 0.2, z - 0.5);
      for (let i = defs.length - 1; i >= 0; i--) { const d = defs[i]; d.x += d.v * dt; if (Math.abs(d.x) > HW - 0.3) d.v = -d.v; if (d.z < z && d.z > z - 6) d.x += clamp(x - d.x, -1, 1) * dt * 0.9; d.o.position.set(d.x, 0, d.z); d.o.rotation.y = Math.PI; d.o.step(tm * 8 + i);
        if (!d.done && Math.abs(d.z - z) < 0.5 && Math.abs(d.x - x) < 0.6 && inv <= 0) { lives--; inv = 1.2; ctx.sfx('hit'); ctx.buzz(60); stage.shake(0.3, 0.2); ctx.toast('Tackled'); if (lives <= 0) { over = true; ctx.end({ note: `You beat ${ctx.score} defenders.` }); return; } }
        if (!d.done && d.z > z + 0.5) { d.done = true; ctx.addScore(1); ctx.sfx('coin', 1 + (ctx.score % 8) * 0.04); } if (d.z > z + 6) { scene.remove(d.o); defs.splice(i, 1); } }
      for (const l of lines) if (l.position.z > z + 6) l.position.z -= 60;
      ctx.info(`Lives ${lives}`); stage.setView({ target: [0, 0.8, z - 5], dir: [0, 0.75, 1], width: HW * 2 + 1.6, height: 15 }); stage.shadowArea(14, 0, 0, z - 5);
    },
    bot() { useBot = true; const d = defs.filter((q) => !q.done && q.z < z - 0.3 && q.z > z - 4.5).sort((a, b) => b.z - a.z)[0]; if (!d) { tx = damp(tx, 0, 0.05, 1); return; } const t = (z - d.z) / 6, px = clamp(d.x + d.v * t, -HW, HW), side = px > 0 ? -1 : 1; tx = clamp(px + side * (ctx.attract ? 1.7 : 1.25 + Math.sin(tm * 3) * 0.5), -HW, HW); },
  };
}
