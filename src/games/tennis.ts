import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp, damp } from '../engine/rng';
import { Fx, person } from '../engine/kit';

// Tennis. Move under the ball and the racket swings by itself; where the ball meets the racket sets the angle.
//  rally-court    first to five against a rival
//  wall-tennis    keep a rally going against a wall that speeds up
//  table-tennis   a small, fast table, first to seven
//  target-tennis  a ball machine feeds twenty balls: land them in the marked zone
//  beach-volley   two a side, three touches, first to five
const G = 16;
export default function create(ctx: Ctx): Game {
  const V = ctx.variant; if (V === 'beach-volley') return volley(ctx);
  const { scene, stage } = ctx, wall = V === 'wall-tennis', table = V === 'table-tennis', target = V === 'target-tennis', fx = new Fx(scene);
  const CW = table ? 1.9 : 3, CL = table ? 4 : 7, sc = table ? 0.6 : 1, WIN = table ? 7 : 5;
  scene.add(slab(30, 40, table ? 0x7a5236 : wall ? P.slate : 0x58b368, -0.02)); const court = slab(CW * 2, CL * 2, table ? 0x2f6fb5 : wall ? 0x7a86a8 : 0xd9724a, 0.01); scene.add(court);
  for (const [x, z, w, d] of [[0, 0, 0.06, CL * 2], [-CW, 0, 0.08, CL * 2], [CW, 0, 0.08, CL * 2], [0, CL, CW * 2, 0.08], [0, -CL, CW * 2, 0.08]]) { const l = slab(w, d, P.white, 0.02); l.position.x = x; l.position.z = z; scene.add(l); }
  const net = box(CW * 2 + 0.4, wall ? 5 : 0.9 * sc, wall ? 0.4 : 0.06, wall ? P.sand : mat(P.white, { opacity: 0.7 }), 0.02); net.position.set(0, wall ? 2.5 : 0.45 * sc, wall ? -CL - 0.2 : 0); scene.add(net);
  const me = person(ctx.colors[0]); me.scale.setScalar(sc); scene.add(me); const foe = person(P.grape); foe.scale.setScalar(sc); foe.rotation.y = Math.PI; if (!wall && !target) scene.add(foe);
  const rk = (c: number) => { const r = box(0.5 * sc, 0.06, 0.6 * sc, c, 0.03); scene.add(r); return r; }; const myR = rk(P.coral), foeR = rk(P.sun); foeR.visible = !wall && !target;
  const bm = ball(table ? 0.09 : 0.14, P.sun, 1); scene.add(bm); const zoneM = slab(1.6, 2, mat(P.sun, { opacity: 0.7 }), 0.03); if (target) scene.add(zoneM);
  let b = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, bounces: 0, to: 1 as 1 | -1, live: false }, px = 0, pz = CL - 0.6, fxx = 0, mine = 0, theirs = 0, lives = 3, rally = 0, balls = 20, over = false, tm = 0, wait = 0.8, useBot = false, tx = 0, tz2 = CL - 0.6, hits = 0, zx = 0, zz = -4, lastHitter = 0, botAim = 0;
  const send = (x: number, z: number, T: number) => { b.vx = (x - b.x) / T; b.vz = (z - b.z) / T; b.vy = (0.12 - b.y + 0.5 * G * T * T) / T; b.bounces = 0; b.to = z > 0 ? 1 : -1; b.live = true; };
  const serve = () => { b.x = (ctx.rand() - 0.5) * CW; b.y = 1.2 * sc + 0.4; b.z = -CL + 0.8; rally = 0; lastHitter = -1; send((ctx.rand() - 0.5) * CW * 1.5, CL * 0.55, table ? 0.95 : 1.25); if (target) { zx = [-1.8, 0, 1.8][Math.floor(ctx.rand() * 3)]; zz = [-2.5, -5][Math.floor(ctx.rand() * 2)]; zoneM.position.set(zx, 0.03, zz); balls--; } ctx.sfx('thud'); };
  const point = (mineP: boolean, why: string) => { b.live = false; wait = 1; ctx.toast(why);
    if (target) { if (balls <= 0) { over = true; fx.after(0.6, () => ctx.end({ won: hits >= 10, note: `${hits} of 20 balls landed in the zone.` })); } return; }
    if (wall) { lives--; ctx.sfx('hit'); if (lives <= 0) { over = true; ctx.end({ note: `Your longest effort: ${ctx.score} returns in total.` }); } return; }
    if (mineP) { mine++; ctx.addScore(1); ctx.sfx('coin'); } else { theirs++; ctx.sfx('hit'); ctx.buzz(50); }
    if (mine >= WIN || theirs >= WIN) { over = true; fx.after(0.7, () => ctx.end({ won: mine > theirs, note: `Final score ${mine} to ${theirs}.` })); } };
  const pt = new THREE.Vector3();
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input;
      if (!useBot) { const ax = inp.axisX(), ay = inp.axisY(); if (ax || ay) { tx = clamp(tx + ax * 9 * dt, -CW - 0.6, CW + 0.6); tz2 = clamp(tz2 - ay * 6 * dt, CL * 0.5, CL + 0.4); } else if (inp.down && inp.ground(0, pt)) { tx = clamp(pt.x, -CW - 0.6, CW + 0.6); tz2 = clamp(pt.z, CL * 0.5, CL + 0.4); } }
      px = damp(px, tx, 14, dt); pz = damp(pz, tz2, 10, dt); me.position.set(px, 0, pz); myR.position.set(px, 0.8 * sc, pz - 0.35); me.step(tm * 6);
      stage.setView({ target: [0, 0.5, table ? 0.6 : 1.2], dir: [0, 0.62, 1], width: CW * 2 + 2.2, height: CL * 2 + (table ? 3 : 4.5), fov: 45 }); stage.shadowArea(CL + 3, 0, 0, 0);
      if (over) return;
      if (!b.live) { wait -= dt; if (wait <= 0) serve(); bm.position.set(0, -5, 0); }
      else { b.vy -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        if (b.y < 0.12) { b.y = 0.12; b.vy = -b.vy * 0.78; b.bounces++; ctx.sfx('blip', 0.7); const inC = Math.abs(b.x) <= CW + 0.05 && Math.abs(b.z) <= CL + 0.05 && Math.sign(b.z) === b.to;
          if (b.bounces === 1) { if (target && lastHitter === 0) { const hit = Math.abs(b.x - zx) < 0.95 && Math.abs(b.z - zz) < 1.15; if (hit) { hits++; ctx.addScore(10); ctx.sfx('coin'); fx.burst(b.x, 0.3, b.z, P.sun, 8); } return point(true, hit ? 'In the zone' : inC ? 'In, but outside the zone' : 'Out'); } if (!inC && lastHitter >= 0) return point(lastHitter !== 0, 'Out'); }
          else if (b.bounces === 2) return point(b.to === -1, b.to === 1 ? 'Two bounces' : 'Winner!'); }
        // the far side: rival, wall or nothing
        if (b.to === -1 && !target) { const speedUp = Math.max(0.62, (table ? 0.85 : 1.15) - rally * 0.03);
          if (wall) { if (b.z <= -CL) { b.z = -CL; lastHitter = 1; rally++; send(clamp((ctx.rand() - 0.5) * CW * 1.9, -CW + 0.3, CW - 0.3), CL * (0.45 + ctx.rand() * 0.3), speedUp); ctx.sfx('thud'); } }
          else { const t = (-CL + 0.6 - b.z) / b.vz, pxx = b.x + b.vx * Math.max(0, t); fxx += clamp(pxx - fxx, -1, 1) * (table ? 5.2 : 4.3) * dt; if (b.z <= -CL + 0.7 && b.bounces <= 1 && Math.abs(b.x - fxx) < 0.95 * sc + 0.2) { lastHitter = 1; rally++; const wild = ctx.rand() < 0.07 + rally * 0.012; send(wild ? (ctx.rand() < 0.5 ? -1 : 1) * (CW + 0.5) : (ctx.rand() - 0.5) * CW * 1.7, CL * (0.45 + ctx.rand() * 0.35), speedUp); ctx.sfx('thud'); } else if (b.z < -CL - 1.5) return point(true, 'Winner!'); } }
        if (b.to === 1 && b.z >= pz - 0.45 && b.z <= pz + 0.3 && b.y < 2.2 * sc + 0.4 && Math.abs(b.x - px) < 1.0 * sc + 0.15) { const off = (b.x - px) / (1.0 * sc); lastHitter = 0; rally++; if (wall) ctx.addScore(1); const depth = target ? -(1.2 + (pz - CL * 0.5) / (CL * 0.5 + 0.4) * 5.2) : -CL * (0.5 + ctx.rand() * 0.3); send(clamp(-off * CW * 1.25 + px * 0.3, -CW - 1, CW + 1), depth, Math.max(0.6, (table ? 0.8 : 1.05) - rally * 0.02)); ctx.sfx('thud'); ctx.buzz(10); myR.position.y = 1.2 * sc; }
        else if (b.z > CL + 2) return point(false, target ? 'Missed it' : 'Missed');
        bm.position.set(b.x, b.y, b.z); }
      foe.position.set(fxx, 0, -CL + 0.4); foeR.position.set(fxx, 0.8 * sc, -CL + 0.75);
      ctx.info(wall ? `Lives ${lives}` : target ? `Balls left ${Math.max(0, balls)}  ·  In the zone ${hits}` : `You ${mine}  ·  Rival ${theirs}`);
    },
    bot() { useBot = true; if (!b.live || b.to !== 1) { tx = damp(tx, 0, 0.04, 1); botAim = (ctx.rand() - 0.5) * 1.2; return; } const wantZ = target ? CL * 0.5 + ((-zz - 1.2) / 5.2) * (CL * 0.5 + 0.4) : CL - 0.6; tz2 = clamp(wantZ, CL * 0.5, CL + 0.4); const t = Math.max(0, (pz - 0.2 - b.z) / b.vz), bx = b.x + b.vx * t; const aimOff = target ? clamp(-(zx - bx * 0.3) / (CW * 1.25), -0.9, 0.9) : botAim * 0.6; const lag = ctx.attract ? 0 : Math.sin(tm * 1.3) * (0.35 + rally * 0.05); tx = bx - aimOff * sc + lag; },
  };
}
function volley(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), HW = 4.8, NH = 1.7, PR = 0.55, BRAD = 0.32;
  scene.add(slab(40, 10, P.sand, 0)); const sea = box(40, 6, 0.3, 0x4fb7dd, 0.02); sea.position.set(0, 3, -2.5); sea.castShadow = false; scene.add(sea);
  const net = box(0.12, NH, 3, P.white, 0.03); net.position.y = NH / 2; scene.add(net);
  interface Pl { o: THREE.Mesh; x: number; y: number; vx: number; vy: number; side: -1 | 1; home: number; ai: boolean }
  const mk = (side: -1 | 1, home: number, col: number, ai: boolean): Pl => { const o = ball(PR, col, 1); scene.add(o); return { o, x: home, y: PR, vx: 0, vy: 0, side, home, ai }; };
  const pls = [mk(-1, -1.6, ctx.colors[0], false), mk(-1, -3.8, ctx.colors[3], true), mk(1, 1.6, P.grape, true), mk(1, 3.8, P.coral, true)], me = pls[0];
  const bm = ball(BRAD, P.white, 1); scene.add(bm);
  let b = { x: -3, y: 4, vx: 0, vy: 0 }, touches = 0, lastSide = 0, mine = 0, theirs = 0, over = false, wait = 0.8, live = false, serveTo: -1 | 1 = -1, useBot = false, mv = 0, jump = false, tm = 0, lastTouch: Pl | null = null; const pt = new THREE.Vector3();
  const point = (toMe: boolean, why: string) => { live = false; wait = 1.1; if (toMe) { mine++; ctx.addScore(1); ctx.sfx('coin'); } else { theirs++; ctx.sfx('hit'); } ctx.toast(why); serveTo = toMe ? 1 : -1; if (mine >= 5 || theirs >= 5) { over = true; fx.after(0.7, () => ctx.end({ won: mine > theirs, note: `Final score ${mine} to ${theirs}.` })); } };
  const landing = () => { let x = b.x, y = b.y, vx = b.vx, vy = b.vy; for (let i = 0; i < 200 && y > PR + 0.6; i++) { vy -= 11 / 60; x += vx / 60; y += vy / 60; if (Math.abs(x) > HW) vx = -vx; } return x; };
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input;
      stage.setView({ target: [0, 3, 0], dir: [0, 0.1, 1], width: HW * 2 + 0.6, height: 9 }); stage.shadowArea(9, 0, 0, 0);
      if (over) return;
      if (!useBot) { mv = inp.axisX(); if (!mv && inp.down && inp.ground(0, pt)) mv = clamp((pt.x - me.x) * 3, -1, 1); jump = inp.hit('ArrowUp') || inp.hit('Space') || inp.swipe === 'up' || inp.tap; }
      if (!live) { wait -= dt; b.x = serveTo * 2.4; b.y = 4.2; b.vx = b.vy = 0; if (wait <= 0) { live = true; touches = 0; lastSide = 0; lastTouch = null; b.vx = serveTo * 0.5; } }
      const lx = live ? landing() : 0;
      for (const p of pls) { let m = 0, j = false;
        if (p === me) { m = mv; j = jump; }
        else if (live) { const mineSide = Math.sign(lx) === p.side || Math.sign(b.x) === p.side, mate = pls.find((q) => q.side === p.side && q !== p)!, closer = Math.abs(lx - p.x) <= Math.abs(lx - mate.x) + (p.home * p.side < 2.5 ? 0.3 : -0.3) || mate === lastTouch;
          const tgt = mineSide && closer && p !== lastTouch ? lx + p.side * 0.28 : p.home; m = clamp((tgt - p.x) * 4, -1, 1) * (p.side === 1 ? 0.82 : 0.95); j = mineSide && Math.abs(b.x - p.x) < 0.9 && b.y < 2.9 && b.y > 1.6 && b.vy < 0 && Math.abs(p.x) < 2.6; }
        else m = clamp((p.home - p.x) * 3, -1, 1);
        p.vx = m * 5.2; p.x = clamp(p.x + p.vx * dt, p.side < 0 ? -HW + PR : PR + 0.1, p.side < 0 ? -PR - 0.1 : HW - PR); if (j && p.y <= PR + 0.01) p.vy = 7.2; p.vy -= 18 * dt; p.y = Math.max(PR, p.y + p.vy * dt); if (p.y === PR) p.vy = 0; p.o.position.set(p.x, p.y, 0); }
      jump = false;
      if (live) { b.vy -= 11 * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (Math.abs(b.x) > HW - BRAD) { b.x = Math.sign(b.x) * (HW - BRAD); b.vx = -b.vx * 0.8; }
        if (Math.abs(b.x) < BRAD + 0.06 && b.y < NH + BRAD * 0.5) { b.x = Math.sign(b.x || b.vx * -1) * (BRAD + 0.06); b.vx = -b.vx * 0.6; }
        const side = b.x < 0 ? -1 : 1; if (side !== lastSide) { lastSide = side; touches = 0; lastTouch = null; }
        for (const p of pls) { const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy); if (d < PR + BRAD && d > 0) { const nx = dx / d, ny = dy / d, rvx = b.vx - p.vx, rvy = b.vy - p.vy, vn = rvx * nx + rvy * ny; if (vn < 0) { b.vx -= 1.9 * vn * nx; b.vy -= 1.9 * vn * ny; b.vx += -p.side * 1.1; b.vy = Math.max(b.vy, 5.2); const sp = Math.hypot(b.vx, b.vy); if (sp > 11) { b.vx *= 11 / sp; b.vy *= 11 / sp; } if (lastTouch !== p) { touches++; lastTouch = p; } ctx.sfx('thud'); if (touches > 3) return point(p.side === 1, 'Four touches'); } b.x = p.x + nx * (PR + BRAD); b.y = p.y + ny * (PR + BRAD); } }
        if (b.y < BRAD) { fx.burst(b.x, 0.2, 0, P.sand, 6); return point(b.x > 0, b.x > 0 ? 'Point!' : 'It landed on your side'); } }
      bm.position.set(b.x, b.y, 0); ctx.info(`You ${mine}  ·  Rivals ${theirs}  ·  Touches ${touches}/3`);
    },
    bot() { useBot = true; if (!live) { mv = 0; return; } const lx = landing(), mate = pls[1], mineB = lx < 0 && (Math.abs(lx - me.x) <= Math.abs(lx - mate.x) + 0.3 || lastTouch === mate) && lastTouch !== me; const tgt = mineB ? lx - 0.28 + (ctx.attract ? 0 : Math.sin(tm * 2.1) * 0.25) : me.home; mv = clamp((tgt - me.x) * 4, -1, 1); jump = lx < 0 && Math.abs(b.x - me.x) < 0.9 && b.y < 2.9 && b.y > 1.6 && b.vy < 0 && me.x > -2.6; },
  };
}
