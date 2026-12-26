import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';
import { Fx } from '../engine/kit';

// Basketball. Drag back from anywhere and let go to shoot; the dots show the start of the arc.
//  hoop-streak        score in a row, three misses allowed
//  moving-hoop        the basket slides
//  bank-only          a shot only counts off the backboard
//  three-point-clock  five racks of five balls in a minute
//  dunk-climb         launch from hoop to hoop, ever higher
const GR = 15, BR = 0.3, RIM = 0.52;
interface Hoop { g: THREE.Group; x: number; y: number; board: boolean; vx: number; vy: number; bx: number; by: number }
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, moving = V === 'moving-hoop', bankV = V === 'bank-only', clock = V === 'three-point-clock', climb = V === 'dunk-climb';
  const fx = new Fx(scene); const floor = slab(30, 8, climb ? P.slate : P.wood, 0); scene.add(floor); const back = box(30, 60, 0.3, climb ? 0x2b2540 : 0x355070, 0.02); back.position.set(0, 20, -1.6); back.castShadow = false; scene.add(back);
  const mkHoop = (x: number, y: number, board: boolean): Hoop => { const g = new THREE.Group(), rim = new THREE.Mesh(new THREE.TorusGeometry(RIM, 0.05, 5, 18), mat(P.coral)); rim.rotation.x = Math.PI / 2; g.add(rim); const net = new THREE.Mesh(new THREE.CylinderGeometry(RIM, RIM * 0.6, 0.6, 10, 1, true), mat(P.white, { opacity: 0.45 })); net.position.y = -0.32; net.castShadow = false; g.add(net); if (board) { const b = box(0.12, 1.5, 1.6, P.white, 0.03); b.position.set(RIM + 0.2, 0.55, 0); g.add(b); } scene.add(g); return { g, x, y, board, vx: 0, vy: 0, bx: x, by: y }; };
  let hoop = mkHoop(3, 4.6, !climb), next: Hoop | null = null; const bm = ball(BR, 0xf08a2a, 1); scene.add(bm);
  let b = { x: -3, y: 1.2, vx: 0, vy: 0, live: false, bank: false, scored: false, t: 0 }, misses = 0, streak = 0, made = 0, over = false, tm = 0, timeLeft = 60, rack = 0, ballN = 0, useBot = false, botT = 0.7, aiming = false, ax = 0, ay = 0, camY = 4, level = 0;
  const dots = Array.from({ length: 8 }, () => { const d = ball(0.07, mat(P.white, { emissive: 0xffffff }), 0); d.castShadow = false; scene.add(d); return d; });
  const place = () => { b.live = false; b.bank = false; b.scored = false; b.vx = b.vy = 0; if (climb) return; b.x = clock ? -3.6 + rack * 0.75 : -3.6 + ctx.rand() * 3.2; b.y = 1 + (clock ? 0 : ctx.rand() * 1.8); if (moving) { hoop.vx = 0; hoop.vy = 1 + Math.min(2, made * 0.15); } else if (!clock) { hoop.y = hoop.by = 3.8 + ctx.rand() * 2.2; } };
  if (climb) { hoop.x = hoop.bx = 0; hoop.y = hoop.by = 1.4; } else place();
  // One physics step shared by the live ball and the bot's look-ahead. Returns true when the ball drops through the hoop.
  const step = (s: typeof b, h: Hoop, dt: number): boolean => { s.vy -= GR * dt; const py = s.y; s.x += s.vx * dt; s.y += s.vy * dt; s.t += dt;
    for (const rx of [h.x - RIM, h.x + RIM]) { const dx = s.x - rx, dy = s.y - h.y, d = Math.hypot(dx, dy); if (d < BR + 0.05 && d > 0) { const nx = dx / d, ny = dy / d, vn = s.vx * nx + s.vy * ny; if (vn < 0) { s.vx -= 1.55 * vn * nx; s.vy -= 1.55 * vn * ny; } s.x = rx + nx * (BR + 0.05); s.y = h.y + ny * (BR + 0.05); } }
    if (h.board && s.x + BR > h.x + RIM + 0.14 && s.x < h.x + RIM + 0.5 && s.y > h.y - 0.2 && s.y < h.y + 1.3 && s.vx > 0) { s.x = h.x + RIM + 0.14 - BR; s.vx = -s.vx * 0.6; s.bank = true; }
    if (Math.abs(s.x) > 4.6 && !climb) { s.x = Math.sign(s.x) * 4.6; s.vx = -s.vx * 0.6; } if (climb && Math.abs(s.x) > 4.4) { s.x = Math.sign(s.x) * 4.4; s.vx = -s.vx * 0.8; }
    return py > h.y && s.y <= h.y && Math.abs(s.x - h.x) < RIM - 0.08 && s.vy < 0; };
  const sim = (vx: number, vy: number) => { const s = { ...b, vx, vy, t: 0, bank: false }, h = { ...(climb ? next! : hoop) }; for (let i = 0; i < 260; i++) { if (h.vy) { h.y = h.by + Math.sin((tm + s.t) * h.vy) * 1.3; h.x = h.bx + Math.sin((tm + s.t) * h.vy * 0.6) * 0.5; } if (h.vx) { h.x += h.vx / 60; if (Math.abs(h.x) > 3.3) h.vx = -h.vx; } if (step(s, h, 1 / 60)) return bankV ? s.bank : true; if (s.y < (climb ? b.y - 3 : -0.5)) return false; } return false; };
  const shoot = (vx: number, vy: number) => { if (b.live || over) return; b.vx = vx; b.vy = vy; b.live = true; b.t = 0; b.bank = false; ctx.sfx('whoosh'); };
  const nextHoop = () => { level++; const nx = clamp(hoop.x + (ctx.rand() < 0.5 ? -1 : 1) * (1.6 + ctx.rand() * 2), -3.2, 3.2), h = mkHoop(nx, hoop.y + 3 + ctx.rand() * 1.2, false); if (level > 4) h.vx = (0.6 + Math.min(1.6, level * 0.1)) * (ctx.rand() < 0.5 ? 1 : -1); return h; };
  const miss = () => { streak = 0; ctx.sfx('hit'); if (climb) { over = true; ctx.end({ won: made > 0, note: `You climbed ${made} hoops.` }); return; } if (clock) return nextBall(); misses++; if (misses >= 3) { over = true; ctx.end({ won: made > 0, note: `${made} baskets made.` }); } else { ctx.toast(`Miss ${misses} of 3`); place(); } };
  const nextBall = () => { ballN++; if (ballN >= 5) { ballN = 0; rack++; if (rack >= 5) { over = true; ctx.end({ won: made >= 13, note: `${made} of 25 shots made.` }); return; } ctx.toast(`Rack ${rack + 1}`); } place(); };
  const score = () => { made++; streak++; const pts = clock ? (ballN === 4 ? 2 : 1) : climb ? 1 : 1 + (streak >= 3 ? 1 : 0); ctx.addScore(pts); ctx.sfx('coin', 1 + Math.min(streak, 8) * 0.05); ctx.buzz(15); fx.burst(hoop.x, hoop.y, 0, P.sun, 8); if (streak >= 3 && !clock && !climb) ctx.toast(`Streak ${streak}: double points`); };
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input;
      for (const h of [hoop, next]) if (h && h !== (climb && !b.live ? hoop : null)) { if (h.vy) { h.y = h.by + Math.sin(tm * h.vy) * 1.3; h.x = h.bx + Math.sin(tm * h.vy * 0.6) * 0.5; } if (h.vx && (h !== hoop || !climb)) { h.x += h.vx * dt; if (Math.abs(h.x) > 3.3) h.vx = -h.vx; } h.g.position.set(h.x, h.y, 0); }
      hoop.g.position.set(hoop.x, hoop.y, 0);
      if (climb && !next) { next = nextHoop(); }
      const canAim = !b.live && !over;
      if (canAim && !useBot) { if (inp.down) { const dx = (inp.startX - inp.x) * 14, dy = (inp.startY - inp.y) * 22; if (Math.hypot(dx, dy) > 0.6) { aiming = true; ax = clamp(dx, -12, 12); ay = clamp(dy, 1, 19); } } if (inp.justUp && aiming) { shoot(ax, ay); aiming = false; } if (!inp.down) aiming = false; }
      dots.forEach((d, i) => { d.visible = canAim && aiming; if (d.visible) { const t = (i + 1) * 0.07; d.position.set(b.x + ax * t, b.y + ay * t - 0.5 * GR * t * t, 0); } });
      if (b.live && !over) { let sc = false; for (let k = 0; k < 2; k++) if (step(b, climb ? next! : hoop, dt / 2)) sc = true;
        if (sc && (!bankV || b.bank)) { b.scored = true; score(); if (climb) { b.live = false; scene.remove(hoop.g); hoop = next!; hoop.vx = 0; next = null; b.x = hoop.x; b.y = hoop.y - 0.15; } } else if (sc && bankV) ctx.toast('No bank: no basket');
        if (b.live && (b.y < (climb ? camY - 8 : -0.6) || b.t > 5)) { b.live = false; if (b.scored) { if (clock) nextBall(); else place(); } else miss(); } }
      if (climb && !b.live) { b.x = hoop.x; b.y = hoop.y - 0.15; }
      bm.position.set(b.x, b.y, 0); bm.rotation.z -= b.vx * dt;
      if (clock && !over) { timeLeft -= dt; if (timeLeft <= 0) { over = true; ctx.end({ won: made >= 13, note: `${made} shots made before the buzzer.` }); } }
      ctx.info(clock ? `${Math.max(0, Math.ceil(timeLeft))} s  ·  Rack ${Math.min(rack + 1, 5)}/5  ·  Ball ${ballN + 1}${ballN === 4 ? ' (2 pts)' : ''}` : climb ? `Hoop ${made}` : `Misses ${misses}/3${bankV ? '  ·  Off the board only' : ''}`);
      camY += ((climb ? b.y + 2.6 : 4.4) - camY) * Math.min(1, dt * 3); if (climb) { floor.position.y = Math.min(0, camY - 12); back.position.y = camY; }
      stage.setView({ target: [0, camY, 0], dir: [0, 0.06, 1], width: 9.6, height: 12.5 }); stage.shadowArea(9, 0, camY - 2, 0);
    },
    bot(dt) {
      useBot = true; if (b.live || over) return; botT -= dt; aiming = true; if (botT > 0) return; botT = clock ? 0.5 : 0.9;
      const good: [number, number][] = []; for (let vx = -11; vx <= 11; vx += 0.5) for (let vy = 6; vy <= 19; vy += 0.5) if (sim(vx, vy)) good.push([vx, vy]);
      if (!good.length) { if (moving || climb) { botT = 0.15; return; } shoot(6, 12); return; }
      const keys = new Set(good.map(([p, q]) => p + '|' + q)), solid = (g: [number, number]) => [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5], [0.5, 0.5], [-0.5, -0.5]].filter(([p, q]) => keys.has(g[0] + p + '|' + (g[1] + q))).length, mid = good.reduce((a, g) => (solid(g) > solid(a) ? g : a), good[0]), err = ctx.attract ? 0.1 : 0.45 + made * 0.06; ax = mid[0] + (ctx.rand() - 0.5) * err; ay = mid[1] + (ctx.rand() - 0.5) * err; shoot(ax, ay); aiming = false;
    },
  };
}
