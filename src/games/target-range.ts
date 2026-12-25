import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, mat } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';
import { Fx, person } from '../engine/kit';

// Target Range. Aim with the pointer and tap to shoot at a wall of targets:
//  fairground-range  moving ducks against the clock
//  sniper-wind       ten shots; allow for wind and drop
//  trick-shot-range  the target hides behind a shield, so bank the shot off the side walls
//  reaction-range    shoot the robbers, spare the friends
//  clay-sky          clays fly in arcs: hit them in the air
interface T { o: THREE.Object3D; x: number; y: number; r: number; vx: number; vy: number; kind: 'duck' | 'foe' | 'friend' | 'clay' | 'bull'; life: number; pts: number }
const XW = 4, YT = 8.2;
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, fair = V === 'fairground-range', sniper = V === 'sniper-wind', trick = V === 'trick-shot-range', react = V === 'reaction-range', clay = V === 'clay-sky';
  const fx = new Fx(scene);
  const wall = box(XW * 2 + 2, YT + 2, 0.4, fair ? P.grape : sniper ? 0x86cf7c : trick ? P.slate : react ? P.sand : 0x9ad3f5, 0.05); wall.position.set(0, YT / 2, -0.6); wall.castShadow = false; if (!clay) scene.add(wall);
  const counter = box(XW * 2 + 2, 1, 1.4, P.wood, 0.1); counter.position.set(0, -0.3, 0.6); scene.add(counter);
  if (fair) for (let k = 0; k < 3; k++) { const sh = box(XW * 2 + 1, 0.16, 0.7, P.sun, 0.05); sh.position.set(0, 1.6 + k * 2.2, -0.1); scene.add(sh); }
  const cross = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 5, 20), mat(P.white, { emissive: 0xffffff })); cross.position.z = 0.5; scene.add(cross);
  const ts: T[] = []; let tm = 0, over = false, spawnT = 0.6, timeLeft = 45, shotsLeft = sniper ? 10 : trick ? 3 : 0, lives = 3, hits = 0, streak = 0, launched = 0, useBot = false, botT = 0.8, round = 0;
  let aimX = 0, aimY = 4, wind = 0, dist = 1;
  // trick shot state
  let shield = { x: 0, y: 4.5, w: 3 }, shieldM: THREE.Mesh | null = null, shotBall: THREE.Mesh | null = null, sb = { x: 0, y: 0, vx: 0, vy: 0, n: 0 }, tries = 0;
  const windArrow = cone(0.25, 0.8, P.coral, 4); if (sniper) { windArrow.position.set(0, YT - 0.2, 0.2); scene.add(windArrow); }
  const add = (o: THREE.Object3D, t: Omit<T, 'o'>) => { o.position.set(t.x, t.y, 0); scene.add(o); ts.push({ o, ...t }); return ts[ts.length - 1]; };
  const duck = (gold: boolean) => { const g = new THREE.Group(), b = ball(0.42, gold ? P.sun : P.cream, 1), h = ball(0.25, gold ? P.sun : P.cream, 1), k = cone(0.1, 0.25, P.coral, 4); b.scale.z = 0.5; h.position.set(0.3, 0.4, 0); k.rotation.z = -Math.PI / 2; k.position.set(0.6, 0.4, 0); g.add(b, h, k); return g; };
  const bull = (r: number) => { const g = new THREE.Group(); [P.white, P.coral, P.white, P.coral].forEach((c, i) => { const d = cyl(r * (1 - i * 0.25), r * (1 - i * 0.25), 0.06 + i * 0.02, c, 18); d.rotation.x = Math.PI / 2; d.castShadow = false; g.add(d); }); return g; };
  const newRound = () => { for (const t of ts.splice(0)) scene.remove(t.o); round++;
    if (sniper) { dist = 1 + Math.min(2, round * 0.22); wind = Math.round((ctx.rand() - 0.5) * 6 * 10) / 10; add(bull(0.75), { x: (ctx.rand() - 0.5) * 4, y: 3 + ctx.rand() * 3, r: 0.75, vx: 0, vy: 0, kind: 'bull', life: 99, pts: 10 }); windArrow.rotation.z = wind > 0 ? -Math.PI / 2 : Math.PI / 2; windArrow.scale.setScalar(0.4 + Math.abs(wind) * 0.35); }
    if (trick) { const tx = (ctx.rand() - 0.5) * 4.4, ty = 5.4 + ctx.rand() * 2; add(bull(0.55), { x: tx, y: ty, r: 0.55, vx: 0, vy: 0, kind: 'bull', life: 99, pts: 30 }); shield = { x: tx * 0.55, y: ty * 0.55 + 0.6, w: 2.6 + Math.min(1.2, round * 0.15) }; if (shieldM) scene.remove(shieldM); shieldM = box(shield.w, 0.3, 0.6, P.coral, 0.1); shieldM.position.set(shield.x, shield.y, 0); scene.add(shieldM); tries = 0; shotsLeft = 3; } };
  if (sniper || trick) newRound();
  if (trick) for (const s of [-1, 1]) { const w = box(0.3, YT, 0.8, P.sun, 0.08); w.position.set(s * (XW + 0.15), YT / 2, 0); scene.add(w); }
  const stepBall = (b: typeof sb, dt: number): 'hit' | 'dead' | null => { b.x += b.vx * dt; b.y += b.vy * dt; if (Math.abs(b.x) > XW) { b.x = Math.sign(b.x) * XW; b.vx = -b.vx; b.n++; }
    if (Math.abs(b.y - shield.y) < 0.25 && Math.abs(b.x - shield.x) < shield.w / 2 + 0.1) return 'dead'; const t = ts[0]; if (t && Math.hypot(b.x - t.x, b.y - t.y) < t.r + 0.12) return 'hit'; return b.y > YT + 0.5 || b.y < 0 || b.n > 3 ? 'dead' : null; };
  const simAngle = (a: number) => { const b = { x: 0, y: 0.5, vx: Math.sin(a) * 12, vy: Math.cos(a) * 12, n: 0 }; for (let i = 0; i < 400; i++) { const r = stepBall(b, 1 / 60); if (r) return r === 'hit'; } return false; };
  const pop = (t: T, pts: number) => { scene.remove(t.o); ts.splice(ts.indexOf(t), 1); fx.burst(t.x, t.y, 0.3, P.sun, 8); if (pts) ctx.addScore(pts); };
  const lose = (why: string) => { lives--; ctx.sfx('hit'); ctx.buzz(60); stage.shake(0.3, 0.2); ctx.toast(why); if (lives <= 0) { over = true; ctx.end({ note: `You hit ${hits} targets.` }); } };
  const shoot = (x: number, y: number) => {
    if (over) return; ctx.sfx('shoot'); ctx.buzz(10);
    if (trick) { if (shotBall) return; const a = Math.atan2(x, Math.max(0.2, y - 0.5)); sb = { x: 0, y: 0.5, vx: Math.sin(a) * 12, vy: Math.cos(a) * 12, n: 0 }; shotBall = ball(0.14, mat(P.white, { emissive: 0xffffff }), 1); scene.add(shotBall); return; }
    if (sniper) { const ix = x + wind * 0.3 * dist, iy = y - 0.28 * dist * dist, t = ts[0], d = Math.hypot(ix - t.x, iy - t.y), pts = d < t.r * 0.25 ? 10 : d < t.r * 0.5 ? 7 : d < t.r * 0.75 ? 4 : d < t.r ? 2 : 0; const m = ball(0.1, P.ink, 0); m.position.set(ix, iy, 0.15); scene.add(m); fx.after(0.8, () => scene.remove(m));
      shotsLeft--; if (pts) { ctx.addScore(pts); ctx.sfx('coin', 0.8 + pts * 0.05); ctx.toast(pts === 10 ? 'Bullseye' : `+${pts}`); hits++; } else ctx.toast('Missed'); if (shotsLeft <= 0) { over = true; fx.after(0.6, () => ctx.end({ note: `${hits} of 10 shots on target.` })); } else fx.after(0.7, newRound); return; }
    const t = [...ts].reverse().find((q) => Math.hypot(q.x - x, q.y - y) < q.r + 0.12); fx.burst(x, y, 0.2, P.white, 3, 2);
    if (!t) { streak = 0; return; }
    if (t.kind === 'friend') { pop(t, 0); return lose('That was a friend'); }
    hits++; streak++; ctx.sfx('coin', 1 + Math.min(streak, 10) * 0.04); pop(t, t.pts + (streak >= 5 ? 5 : 0));
  };
  const pt = new THREE.Vector3();
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input;
      if (!useBot) { if (inp.wall(0, pt)) { aimX = clamp(pt.x, -XW, XW); aimY = clamp(pt.y, 0.4, YT); } if (inp.justDown && !over) shoot(aimX, aimY); }
      cross.position.set(aimX, aimY, 0.5);
      stage.setView({ target: [0, YT / 2 + 0.2, 0], dir: [0, 0.03, 1], width: XW * 2 + 0.8, height: YT + 3.4 }); stage.shadowArea(9, 0, 4, 0);
      if (over) return;
      if (fair || clay || react) { spawnT -= dt; const d = Math.min(1, tm / 45);
        if (spawnT <= 0) {
          if (fair) { const row = Math.floor(ctx.rand() * 3), dirn = row % 2 ? -1 : 1, gold = ctx.rand() < 0.12; add(duck(gold), { x: -dirn * (XW + 0.8), y: 2.1 + row * 2.2, r: 0.5, vx: dirn * (1.6 + d * 2 + ctx.rand()) * (gold ? 1.7 : 1), vy: 0, kind: 'duck', life: 12, pts: gold ? 30 : 10 }).o.scale.x = dirn; spawnT = 0.9 - d * 0.45; }
          else if (clay) { if (launched >= 25) { if (!ts.length) { over = true; ctx.end({ won: hits >= 18, note: `You hit ${hits} of 25 clays.` }); } } else { const n = launched > 8 && ctx.rand() < 0.4 ? 2 : 1; for (let k = 0; k < n && launched < 25; k++) { const s = ctx.rand() < 0.5 ? -1 : 1, c = cyl(0.38, 0.3, 0.12, P.coral, 10); add(c, { x: s * (XW + 0.3), y: 0.8 + ctx.rand() * 1.5, r: 0.42, vx: -s * (2.6 + ctx.rand() * 1.8), vy: 7.5 + ctx.rand() * 2, kind: 'clay', life: 9, pts: 10 }); launched++; } spawnT = 1.5 - d * 0.5; ctx.sfx('whoosh'); } }
          else { const foe = ctx.rand() < 0.65, col = [-2.6, 0, 2.6][Math.floor(ctx.rand() * 3)], rowY = [1.8, 4.2, 6.4][Math.floor(ctx.rand() * 3)]; if (!ts.some((q) => q.x === col && q.y === rowY)) { const g = new THREE.Group(), p = person(foe ? P.ink : P.mint); p.rotation.y = Math.PI; p.position.y = -0.7; g.add(p); if (foe) { const mask = box(0.5, 0.14, 0.1, P.coral, 0.03); mask.position.set(0, 0.55, 0.26); g.add(mask); } else { const hat = cone(0.3, 0.3, P.sun, 8); hat.position.y = 0.85; g.add(hat); } add(g, { x: col, y: rowY, r: 0.75, vx: 0, vy: 0, kind: foe ? 'foe' : 'friend', life: Math.max(0.75, 1.7 - d * 0.9), pts: 10 }); ctx.sfx('blip'); } spawnT = Math.max(0.4, 1.1 - d * 0.6); }
        }
        for (const t of [...ts]) { t.x += t.vx * dt; t.y += t.vy * dt; if (clay) { t.vy -= 7 * dt; t.o.rotation.z += dt * 4; } t.life -= dt; t.o.position.set(t.x, t.y, 0);
          const gone = t.life <= 0 || Math.abs(t.x) > XW + 1.2 || t.y < -0.5; if (gone) { scene.remove(t.o); ts.splice(ts.indexOf(t), 1); if (t.kind === 'foe') lose('Too slow'); if (clay) streak = 0; } }
        if (fair) { timeLeft -= dt; ctx.info(`${Math.max(0, Math.ceil(timeLeft))} s`); if (timeLeft <= 0) { over = true; ctx.end({ note: `You hit ${hits} ducks.` }); } }
        if (react) ctx.info(`Lives ${lives}`); if (clay) ctx.info(`Clay ${Math.min(launched, 25)}/25`);
      }
      if (sniper) ctx.info(`Shots ${shotsLeft}  ·  Wind ${Math.abs(wind).toFixed(1)} ${wind > 0 ? '→' : wind < 0 ? '←' : ''}  ·  ${Math.round(dist * 100)} m`);
      if (trick) { ctx.info(`Target ${round}/8  ·  Shots ${shotsLeft}`);
        if (shotBall) { let r: 'hit' | 'dead' | null = null; for (let i = 0; i < 2 && !r; i++) r = stepBall(sb, dt / 2); shotBall.position.set(sb.x, sb.y, 0.1);
          if (r) { scene.remove(shotBall); shotBall = null; tries++; shotsLeft--; if (r === 'hit') { hits++; ctx.sfx('coin'); pop(ts[0], [30, 20, 10][tries - 1] ?? 10); } else ctx.sfx('thud');
            if (r === 'hit' || shotsLeft <= 0) { if (round >= 8) { over = true; ctx.end({ won: hits >= 6, note: `You hit ${hits} of 8 hidden targets.` }); } else fx.after(0.5, newRound); } } } }
    },
    bot(dt) {
      useBot = true; botT -= dt; if (botT > 0 || over) return; const miss = !ctx.attract && ctx.rand() < 0.2;
      if (trick) { if (shotBall || !ts.length) return; const good: number[] = []; for (let a = -1.35; a <= 1.35; a += 0.02) if (simAngle(a)) good.push(a); const a = good.length && !miss ? good[Math.floor(ctx.rand() * good.length)] : (ctx.rand() - 0.5) * 2; aimX = Math.sin(a) * 4; aimY = 0.5 + Math.cos(a) * 4; shoot(aimX, aimY); botT = 0.9; return; }
      if (sniper) { const t = ts[0]; if (!t) return; aimX = t.x - wind * 0.3 * dist + (miss ? 0.6 : (ctx.rand() - 0.5) * 0.3); aimY = t.y + 0.28 * dist * dist + (ctx.rand() - 0.5) * 0.3; shoot(aimX, aimY); botT = 1.3; return; }
      const cand = ts.filter((q) => Math.abs(q.x) < XW - 0.3 && q.y > 0.6 && (q.kind !== 'friend' || (miss && ctx.rand() < 0.15)) && (!react || q.life < 99)); if (!cand.length) return;
      const t = cand[Math.floor(ctx.rand() * cand.length)]; aimX = t.x + (miss ? 0.9 : 0); aimY = t.y; shoot(aimX, aimY); botT = react ? 0.45 : 0.55 + ctx.rand() * 0.3;
    },
  };
}
