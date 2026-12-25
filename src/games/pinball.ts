import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';
import { Fx, label } from '../engine/kit';

// Pinball. Touch the left or right half of the screen (or use the arrow keys) to flip.
//  forest-pinball   three balls, bumpers and mushrooms: chase a high score
//  quest-pinball    hit the numbered targets in order to finish quests
//  peg-drop         no flippers: aim once at the top and watch the ball fall through the pegs
//  multiball-mine   three balls at once, smashing gems
//  pinball-siege    the ball is your weapon against creatures marching on the castle
interface Bl { x: number; y: number; vx: number; vy: number; m: THREE.Mesh }
interface Bm { x: number; y: number; r: number; kind: 'bump' | 'gem' | 'target' | 'foe' | 'peg' | 'gold'; hp: number; m: THREE.Object3D; n: number; t: number }
const TW = 3.1, TH = 10.4, R = 0.22;
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, quest = V === 'quest-pinball', peg = V === 'peg-drop', multi = V === 'multiball-mine', siege = V === 'pinball-siege', fx = new Fx(scene);
  const T = new THREE.Group(); scene.add(T); const P3 = (o: THREE.Object3D, x: number, y: number, h = 0.2) => { o.position.set(x, h, -y); return o; };
  scene.add(slab(30, 40, P.night, -0.3)); T.add(P3(box(TW * 2 + 0.5, 0.2, TH + 0.5, peg ? 0x2e6f8e : siege ? 0x4a3f6b : multi ? 0x5a4636 : 0x2f7d4f, 0.08), 0, TH / 2, -0.1));
  const segs: [number, number, number, number][] = [[-TW, 0, -TW, TH], [TW, 0, TW, TH], [-TW, TH, TW, TH], [-TW, TH - 1.2, -TW + 1.2, TH], [TW, TH - 1.2, TW - 1.2, TH]];
  const SLOTS = [10, 30, 60, 120, 60, 30, 10], SW = TW * 2 / SLOTS.length;
  if (peg) for (let i = 1; i < SLOTS.length; i++) segs.push([-TW + i * SW, 0, -TW + i * SW, 0.9]); else { segs.push([-TW, 3.3, -1.85, 1.62], [TW, 3.3, 1.85, 1.62]); }
  for (const [x1, y1, x2, y2] of segs) { const l = Math.hypot(x2 - x1, y2 - y1), w = box(l + 0.1, 0.5, 0.16, P.cream, 0.04); P3(w, (x1 + x2) / 2, (y1 + y2) / 2, 0.25); w.rotation.y = Math.atan2(y2 - y1, x2 - x1); T.add(w); }
  if (peg) SLOTS.forEach((v, i) => { const l = label(String(v), 0.55, '#ffffff'); P3(l, -TW + (i + 0.5) * SW, 0.45, 0.05); T.add(l); });
  const FL = 1.38, flips = [-1, 1].map((s) => { const piv = new THREE.Group(), m = box(FL, 0.3, 0.26, P.coral, 0.1); m.position.x = s * -FL / 2; piv.add(m); P3(piv, s * 1.85, 1.55, 0.25); if (!peg) T.add(piv); return { s, a: -0.5, pa: -0.5, piv, on: false }; });
  const bms: Bm[] = [], balls: Bl[] = [];
  const addB = (kind: Bm['kind'], x: number, y: number, n = 0): Bm => { const r = kind === 'bump' ? 0.5 : kind === 'peg' || kind === 'gold' ? 0.13 : kind === 'foe' ? 0.36 : 0.32; let m: THREE.Object3D;
    if (kind === 'bump') { const g = new THREE.Group(), c = cyl(r, r, 0.4, P.white, 12), cap = cyl(r * 1.1, r * 0.9, 0.16, P.coral, 12); cap.position.y = 0.28; g.add(c, cap); m = g; } else if (kind === 'gem') m = cyl(0.01, r, 0.5, [P.sky, P.rose, P.mint, P.sun][n % 4], 6); else if (kind === 'target') { const g = new THREE.Group(), c = cyl(r, r, 0.3, P.sun, 10), l = label(String(n), 0.4, '#2b2540'); l.position.y = 0.17; g.add(c, l); m = g; } else if (kind === 'foe') { const g = new THREE.Group(), b2 = ball(r, P.grape, 1); for (const s of [-1, 1]) { const e = ball(0.07, P.white, 0); e.position.set(s * 0.13, 0.15, 0.28); g.add(e); } g.add(b2); m = g; } else m = cyl(r, r, 0.4, kind === 'gold' ? P.sun : P.cream, 8);
    P3(m, x, y, kind === 'foe' ? 0.36 : 0.22); T.add(m); const b: Bm = { x, y, r, kind, hp: kind === 'foe' ? 1 + Math.floor(n / 6) : 1, m, n, t: 0 }; bms.push(b); return b; };
  const rem = (b: Bm) => { T.remove(b.m); bms.splice(bms.indexOf(b), 1); };
  let left = peg ? 10 : siege ? 99 : 3, over = false, tm = 0, useBot = false, spawnT = 0.6, qn = 1, quests = 0, castle = 5, foeT = 2, foeN = 0, aimX = 0, canDrop = peg, bonus = 0, botMiss = false;
  const gems = () => { for (let i = 0; i < 9 + Math.min(bonus, 6); i++) addB('gem', -2.4 + ctx.rand() * 4.8, 4 + ctx.rand() * 5.4, i); };
  const targets = () => { const n = 4 + Math.min(quests, 2); qn = 1; for (let i = 0; i < n; i++) addB('target', -2.3 + (i % 3) * 2.3 + (ctx.rand() - 0.5), 4.6 + Math.floor(i / 3) * 2 + ctx.rand(), i + 1); };
  if (peg) { for (let r = 0; r < 8; r++) for (let c = 0; c < (r % 2 ? 6 : 7); c++) addB(ctx.rand() < 0.1 ? 'gold' : 'peg', -TW + (c + (r % 2 ? 1 : 0.5)) * SW, 1.9 + r * 0.95); }
  else if (multi) { gems(); addB('bump', 0, 6.4); } else if (siege) { addB('bump', -1.6, 5.2); addB('bump', 1.6, 5.2); } else { for (const [x, y] of [[-1.4, 7.2], [1.4, 7.2], [0, 5.6]]) addB('bump', x, y); if (quest) targets(); else for (let i = 0; i < 5; i++) addB('gem', -2.2 + i * 1.1, 8.9, i); }
  const aimM = ball(R, mat(P.white, { opacity: 0.6 }), 1); if (peg) T.add(aimM);
  const newBall = (x: number, y: number, vx: number, vy: number) => { const m = ball(R, P.white, 1); T.add(m); balls.push({ x, y, vx, vy, m }); };
  const launch = () => { const n = multi ? 3 : 1; for (let i = 0; i < n; i++) newBall(-1.5 + ctx.rand() * 3, TH - 0.8 - i * 0.5, (ctx.rand() - 0.5) * 4, -2); ctx.sfx('whoosh'); };
  const hitB = (b: Bm, bl: Bl, sp: number) => { if (b.kind === 'bump') { ctx.addScore(10); ctx.sfx('pop'); b.t = 0.15; } else if (b.kind === 'gem') { ctx.addScore(multi ? 15 : 25); ctx.sfx('coin'); fx.burst(b.x, 0.4, -b.y, P.sky, 6); rem(b); if (!bms.some((q) => q.kind === 'gem')) { ctx.addScore(100); bonus++; ctx.toast('All clear! +100'); if (multi) { gems(); newBall(0, TH - 1, 1, -2); } else for (let i = 0; i < 5; i++) addB('gem', -2.2 + i * 1.1, 8.9, i); } }
    else if (b.kind === 'target') { if (b.n === qn) { ctx.addScore(30 * qn); ctx.sfx('coin', 1 + qn * 0.1); qn++; rem(b); if (!bms.some((q) => q.kind === 'target')) { quests++; ctx.addScore(200); ctx.toast(`Quest ${quests} complete! +200`); ctx.sfx('win'); targets(); } } else if (sp > 2) ctx.sfx('blip', 0.7); }
    else if (b.kind === 'foe') { b.hp--; ctx.sfx('pop'); if (b.hp <= 0) { ctx.addScore(10); fx.burst(b.x, 0.4, -b.y, P.grape, 7); rem(b); } }
    else if (b.kind === 'gold') { ctx.addScore(15); ctx.sfx('coin', 1.4); b.t = 0.2; } else if (sp > 2) ctx.sfx('blip', 1.5 + ctx.rand() * 0.4); void bl; };
  const collideSeg = (b: Bl, x1: number, y1: number, x2: number, y2: number, th: number, e: number, svx = 0, svy = 0, kick = 0) => { const dx = x2 - x1, dy = y2 - y1, t = clamp(((b.x - x1) * dx + (b.y - y1) * dy) / (dx * dx + dy * dy), 0, 1), cx = x1 + dx * t, cy = y1 + dy * t, ox = b.x - cx, oy = b.y - cy, d = Math.hypot(ox, oy); if (d >= R + th || d === 0) return false; const nx = ox / d, ny = oy / d, rvx = b.vx - svx * t, rvy = b.vy - svy * t, vn = rvx * nx + rvy * ny; b.x = cx + nx * (R + th); b.y = cy + ny * (R + th); if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; if (kick && Math.hypot(svx, svy) * t > 2) { b.vx += nx * kick * t; b.vy += ny * kick * t; } } return true; };
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input; stage.setView({ target: [0, 0, -TH / 2 + 0.4], dir: [0, 1, 0.38], width: TW * 2 + 0.9, height: TH + 3.4 }); stage.shadowArea(13, 0, 0, -5);
      if (over) return;
      if (!useBot) { const l = inp.keys.has('ArrowLeft') || inp.keys.has('KeyA') || inp.keys.has('Space') || (inp.down && inp.x < 0), r = inp.keys.has('ArrowRight') || inp.keys.has('KeyD') || inp.keys.has('Space') || (inp.down && inp.x >= 0); if ((l && !flips[0].on) || (r && !flips[1].on)) ctx.sfx('tap', 0.8); flips[0].on = l; flips[1].on = r; }
      if (peg) { const pt = new THREE.Vector3(); if (!useBot) { if (inp.ground(0.2, pt)) aimX = clamp(pt.x, -TW + 0.4, TW - 0.4); aimX = clamp(aimX + inp.axisX() * 4 * dt, -TW + 0.4, TW - 0.4); if (canDrop && (inp.justUp || inp.hit('Space')) && left > 0) { newBall(aimX, TH - 0.5, (ctx.rand() - 0.5) * 0.4, 0); canDrop = false; left--; ctx.sfx('whoosh'); } } aimM.visible = canDrop && left > 0; P3(aimM, aimX, TH - 0.5, 0.3); }
      else if (!balls.length) { spawnT -= dt; if (spawnT <= 0 && left > 0) { launch(); spawnT = 1; } }
      for (const f of flips) { f.pa = f.a; f.a = clamp(f.a + (f.on ? 1 : -1) * 16 * dt, -0.5, 0.55); f.piv.rotation.y = f.s < 0 ? f.a : -f.a; }
      if (siege) { foeT -= dt; if (foeT <= 0) { foeT = Math.max(0.7, 2.6 - tm * 0.025); addB('foe', -2.4 + ctx.rand() * 4.8, TH - 0.6, foeN++); } for (const b of bms.slice()) if (b.kind === 'foe') { b.y -= (0.42 + tm * 0.004) * dt; P3(b.m, b.x, b.y, 0.36); if (b.y < 3.4) { rem(b); castle--; ctx.sfx('lose'); ctx.buzz(60); stage.shake(0.15, 0.2); ctx.toast(`The castle is hit: ${Math.max(castle, 0)} left`); if (castle <= 0) { over = true; ctx.end({ note: `The castle fell after ${foeN} creatures.` }); return; } } } }
      const N = 5, h = dt / N; for (let k = 0; k < N; k++) for (const b of balls) { b.vy -= (peg ? 9 : 10.5) * h; b.x += b.vx * h; b.y += b.vy * h; for (const s of segs) collideSeg(b, s[0], s[1], s[2], s[3], 0.08, 0.45);
          if (!peg) for (const f of flips) { const ex = f.s * 1.85 - f.s * Math.cos(f.a) * FL, ey = 1.55 + Math.sin(f.a) * FL, pex = f.s * 1.85 - f.s * Math.cos(f.pa) * FL, pey = 1.55 + Math.sin(f.pa) * FL; collideSeg(b, f.s * 1.85, 1.55, ex, ey, 0.14, 0.3, (ex - pex) / dt, (ey - pey) / dt, f.on && f.a < 0.5 ? 5 : 0); }
          for (const q of bms.slice()) { const dx = b.x - q.x, dy = b.y - q.y, d = Math.hypot(dx, dy); if (d < R + q.r && d > 0) { const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny; b.x = q.x + nx * (R + q.r); b.y = q.y + ny * (R + q.r); if (vn < 0) { const e = q.kind === 'peg' || q.kind === 'gold' ? 0.5 : 0.6; b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; if (q.kind === 'bump') { b.vx += nx * 5; b.vy += ny * 5; } if (peg) b.vx += (ctx.rand() - 0.5) * 0.5; hitB(q, b, -vn); } } }
          const sp = Math.hypot(b.vx, b.vy); if (sp > 19) { b.vx *= 19 / sp; b.vy *= 19 / sp; } if (sp < 0.25 && !peg) { b.vx += (ctx.rand() - 0.5) * 1.5; b.vy += 0.8; } }
      for (const q of bms) if (q.t > 0) { q.t -= dt; q.m.scale.setScalar(1 + q.t * 2); }
      for (const b of balls.slice()) { P3(b.m, b.x, b.y, 0.25); if (b.y < (peg ? 0.35 : -0.4)) { T.remove(b.m); balls.splice(balls.indexOf(b), 1);
          if (peg) { const i = clamp(Math.floor((b.x + TW) / SW), 0, SLOTS.length - 1); ctx.addScore(SLOTS[i]); ctx.sfx(SLOTS[i] >= 60 ? 'win' : 'coin'); ctx.toast(`+${SLOTS[i]}`); canDrop = true; if (left <= 0) { over = true; fx.after(0.5, () => ctx.end({ won: ctx.score >= 450, note: `Ten balls scored ${ctx.score}.` })); } }
          else if (!balls.length) { ctx.sfx('lose'); if (siege) spawnT = 1.6; else { left--; if (left <= 0) { over = true; ctx.end({ won: quest ? quests >= 1 : undefined, note: quest ? `${quests} ${quests === 1 ? 'quest' : 'quests'} finished.` : 'All three balls played.' }); return; } ctx.toast(`${left} ${left === 1 ? 'ball' : 'balls'} left`); spawnT = 1; } } } }
      ctx.info(peg ? `Balls ${left}` : siege ? `Castle ${castle}  ·  Creatures stopped ${Math.max(0, foeN - bms.filter((b) => b.kind === 'foe').length - (5 - castle))}` : quest ? `Balls ${left}  ·  Next target ${qn}  ·  Quests ${quests}` : `Balls ${left}`);
    },
    bot(dt) { useBot = true; void dt; if (peg) { if (canDrop && left > 0) { aimX = (ctx.rand() - 0.5) * (ctx.attract ? 1 : 3.4); newBall(aimX, TH - 0.5, (ctx.rand() - 0.5) * 0.4, 0); canDrop = false; left--; } return; }
      const miss = ctx.attract ? 0 : 0.12 + tm * (siege ? 0.001 : 0.008); for (const f of flips) { const near = balls.find((b) => b.y < 2.35 && b.y > 0.9 && b.vy < 1 && (f.s < 0 ? b.x < 0.15 && b.x > -2.2 : b.x > -0.15 && b.x < 2.2)); if (near && !f.on) botMiss = ctx.rand() < miss; f.on = !!near && !botMiss && (near.y < 1.95 || Math.abs(near.x) < 1); } },
  };
}
