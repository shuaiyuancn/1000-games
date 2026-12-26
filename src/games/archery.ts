import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';
import { Fx, person } from '../engine/kit';

// Archery. Hold to draw the bow, steer the wobbling sight, and let go to shoot.
//  meadow-archery     ten arrows at a target that moves further away
//  horseback-archery  you ride past the targets, so shoot ahead of them
//  apple-archery      hit the apple, never the friend underneath
//  wind-archery       read the flag and aim off
//  archer-duel        trade arcing shots with a rival: drag back to set angle and power
const XW = 4, YT = 8;
export default function create(ctx: Ctx): Game {
  const V = ctx.variant; if (V === 'archer-duel') return duel(ctx);
  const { scene, stage } = ctx, horse = V === 'horseback-archery', apple = V === 'apple-archery', windV = V === 'wind-archery', fx = new Fx(scene);
  scene.add(slab(40, 30, 0x7cc672, 0)); const hill = box(40, 6, 1, 0x58b368, 0.3); hill.position.set(0, 1, -3); scene.add(hill);
  const sight = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 5, 18), mat(P.white, { emissive: 0xffffff })); sight.position.z = 0.6; scene.add(sight); const dot = ball(0.04, mat(P.coral, { emissive: P.coral }), 0); sight.add(dot);
  const flag = box(0.9, 0.4, 0.04, P.coral, 0.02), pole = cyl(0.04, 0.04, 2.2, P.ink, 5); pole.position.set(-3.4, 6.6, 0); if (windV) scene.add(flag, pole);
  interface T { g: THREE.Group; x: number; y: number; r: number; vx: number; friend?: THREE.Object3D; alive: boolean }
  const ts: T[] = []; let arrows = horse ? 14 : 10, shots = 0, wind = 0, lives = 3, over = false, tm = 0, holdT = 0, drawing = false, aimX = 0, aimY = 4, useBot = false, botT = 0.6, flying: { x: number; y: number; t: number } | null = null, hits = 0, spawnT = 0.5;
  const mkTarget = (r: number) => { const g = new THREE.Group(); [P.white, P.ink, P.sky, P.coral, P.sun].forEach((c, i) => { const d = cyl(r * (1 - i * 0.2), r * (1 - i * 0.2), 0.08 + i * 0.015, c, 22); d.rotation.x = Math.PI / 2; d.castShadow = false; g.add(d); }); const leg = box(0.1, 3, 0.1, P.wood, 0.03); leg.position.set(0, -r - 1.2, -0.1); g.add(leg); return g; };
  const place = () => { for (const t of ts.splice(0)) { scene.remove(t.g); if (t.friend) scene.remove(t.friend); }
    if (apple) { const g = new THREE.Group(), a = ball(0.24, P.coral, 1), stem = box(0.04, 0.12, 0.04, P.bark, 0.01); stem.position.y = 0.28; g.add(a, stem); const f = person(ctx.colors[3]); f.rotation.y = Math.PI; f.scale.setScalar(1.25); scene.add(f); const x = (ctx.rand() - 0.5) * 5, y = 2.2 + ctx.rand() * 0.6; f.position.set(x, y - 0.24 - 1.72, 0); g.position.set(x, y, 0); scene.add(g); ts.push({ g, x, y, r: Math.max(0.2, 0.3 - shots * 0.008), vx: shots > 4 ? (ctx.rand() < 0.5 ? -1 : 1) * 0.5 : 0, friend: f, alive: true }); return; }
    const r = Math.max(0.62, 1.25 - shots * 0.06), g = mkTarget(r), x = (ctx.rand() - 0.5) * 4.4, y = 3 + ctx.rand() * 3; g.position.set(x, y, 0); scene.add(g); ts.push({ g, x, y, r, vx: 0, alive: true }); if (windV) { wind = Math.round((ctx.rand() - 0.5) * 8 * 10) / 10; } };
  if (!horse) place();
  const impactOf = (x: number, y: number): [number, number] => [x + wind * 0.22, y - (windV ? 0.25 : 0.12)];
  const loose = () => { if (flying || over) return; const sw = sway(); const [ix, iy] = impactOf(aimX + sw[0], aimY + sw[1]); flying = { x: ix, y: iy, t: 0.3 }; arrows--; shots++; ctx.sfx('shoot'); holdT = 0; drawing = false; };
  const sway = (): [number, number] => { const a = 0.07 + Math.min(0.5, Math.max(0, holdT - 1.6) * 0.14) + (horse ? 0.06 : 0); return [Math.sin(tm * 2.3) * a + Math.sin(tm * 5.1) * a * 0.4, Math.cos(tm * 1.9) * a]; };
  const landed = (x: number, y: number) => { const arrow = cyl(0.03, 0.03, 0.7, P.bark, 5); arrow.rotation.x = Math.PI / 2; arrow.position.set(x, y, 0.3); scene.add(arrow); fx.after(1.2, () => scene.remove(arrow));
    const t = ts.find((q) => q.alive && Math.hypot(q.x - x, q.y - y) < q.r);
    if (apple) { const tg = ts[0]; if (t) { hits++; ctx.addScore(10); ctx.sfx('coin'); ctx.toast('Apple split'); fx.burst(x, y, 0.3, P.coral, 8); } else if (tg && Math.abs(tg.x - x) < 0.45 && y < tg.y - 0.2 && y > tg.y - 2.2) { lives--; ctx.sfx('hit'); ctx.buzz(80); ctx.toast('Careful! That was your friend'); } else { ctx.sfx('thud'); ctx.toast('Missed'); }
      if (lives <= 0) { over = true; return fx.after(0.7, () => ctx.end({ won: false, note: 'Three arrows hit the friend.' })); } }
    else if (t) { const pts = Math.max(1, 10 - Math.floor(Math.hypot(t.x - x, t.y - y) / (t.r / 10))); ctx.addScore(pts); hits++; ctx.sfx('coin', 0.8 + pts * 0.05); ctx.toast(pts === 10 ? 'Bullseye!' : `${pts}`); if (horse) { t.alive = false; t.g.rotation.x = -1.2; } }
    else { ctx.sfx('thud'); ctx.toast('Missed'); }
    if (arrows <= 0) { over = true; return fx.after(0.8, () => ctx.end({ won: hits >= 6, note: `${hits} of ${shots} arrows scored.` })); } if (!horse) fx.after(0.7, place); };
  const pt = new THREE.Vector3();
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input;
      stage.setView({ target: [0, YT / 2, 0], dir: [0, 0.04, 1], width: XW * 2 + 0.8, height: YT + 3.6 }); stage.shadowArea(9, 0, 3, 0);
      if (!useBot && !over) { if (inp.down && inp.wall(0, pt)) { drawing = true; aimX = clamp(pt.x, -XW, XW); aimY = clamp(pt.y + 0.9, 0.6, YT); } const ax = inp.axisX(), ay = inp.axisY(); if (ax || ay) { aimX = clamp(aimX + ax * 4 * dt, -XW, XW); aimY = clamp(aimY + ay * 4 * dt, 0.6, YT); } if (inp.keys.has('Space')) drawing = true; if ((inp.justUp || (drawing && !inp.down && !inp.keys.has('Space'))) && drawing && holdT > 0.15) loose(); else if (!inp.down && !inp.keys.has('Space')) drawing = false; }
      if (drawing) holdT += dt; else holdT = 0; const sw = sway(); sight.position.set(aimX + sw[0], aimY + sw[1], 0.6); sight.scale.setScalar(drawing ? Math.max(0.7, 1.5 - holdT) : 1.5);
      if (over) return;
      if (horse) { spawnT -= dt; if (spawnT <= 0 && ts.filter((t) => t.alive).length < 2) { const r = 0.9, g = mkTarget(r), y = 3 + ctx.rand() * 2.5; scene.add(g); ts.push({ g, x: XW + 1.5, y, r, vx: -(2.2 + Math.min(2.5, shots * 0.2)), alive: true }); spawnT = 1.6 + ctx.rand(); } hill.position.x = -((tm * 3) % 4); }
      for (let i = ts.length - 1; i >= 0; i--) { const t = ts[i]; t.x += t.vx * dt; if (apple && Math.abs(t.x) > 2.8) t.vx = -t.vx; t.g.position.x = t.x; if (t.friend) t.friend.position.x = t.x; if (horse && t.x < -XW - 1.5) { scene.remove(t.g); ts.splice(i, 1); } }
      if (windV) { flag.position.set(-3.4 + Math.sign(wind || 1) * 0.5, 7.4, 0); flag.scale.x = 0.3 + Math.abs(wind) * 0.3; flag.rotation.y = Math.sin(tm * 6) * 0.2; }
      if (flying) { flying.t -= dt; if (flying.t <= 0) { const f = flying; flying = null; landed(f.x, f.y); } }
      ctx.info(`${apple ? `Friends' patience ${lives}  ·  ` : ''}Arrows ${Math.max(0, arrows)}${windV ? `  ·  Wind ${Math.abs(wind).toFixed(1)} ${wind > 0 ? '→' : '←'}` : ''}`);
    },
    bot(dt) {
      useBot = true; if (over || flying) return; const t = ts.filter((q) => q.alive && (!horse || (q.x < 3.2 && q.x > -2.5)))[0]; if (!t) { drawing = false; return; }
      drawing = true; const lead = t.vx * 0.3, err = ctx.attract ? 0.05 : 0.22; aimX = t.x + lead - wind * 0.22; aimY = t.y + (windV ? 0.25 : 0.12); botT -= dt; if (botT <= 0 && holdT > 0.5) { const sw = sway(); if (Math.hypot(sw[0], sw[1]) < (apple ? 0.07 : 0.12) || holdT > 1.5) { aimX += (ctx.rand() - 0.5) * err; aimY += (ctx.rand() - 0.5) * err; loose(); botT = 0.7; } }
    },
  };
}
function duel(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), GR = 9; scene.add(slab(60, 12, 0x7cc672, 0));
  const me = person(ctx.colors[0]), foe = person(P.grape); me.rotation.y = -Math.PI / 2; foe.rotation.y = Math.PI / 2; scene.add(me, foe);
  const wallM = box(0.6, 2.4, 2, P.stone, 0.1); scene.add(wallM); const arrow = cyl(0.04, 0.04, 0.9, P.bark, 5); arrow.visible = false; scene.add(arrow);
  const dots = Array.from({ length: 8 }, () => { const d = ball(0.07, mat(P.white, { emissive: 0xffffff }), 0); d.castShadow = false; scene.add(d); return d; });
  let fx0 = 6, wallH = 2.4, myHp = 3, foeHp = 3, turn = 0, over = false, ang = 0.8, pow = 10, aiming = false, useBot = false, wait = 0, botT = 1, foeErr = 2.2, wind = 0, sh: { x: number; y: number; vx: number; vy: number; by: number } | null = null;
  const MX = -4.6; const layout = () => { fx0 = 2.6 + ctx.rand() * 2; wallH = 1.6 + ctx.rand() * 2; wallM.scale.y = wallH / 2.4; wallM.position.set((MX + fx0) / 2, wallH / 2, 0); me.position.set(MX, 0, 0); foe.position.set(fx0, 0, 0); wind = Math.round((ctx.rand() - 0.5) * 4 * 10) / 10; };
  layout();
  const sim = (who: number, a: number, p: number) => { let x = who ? fx0 : MX, y = 1.1, vx = Math.cos(a) * p * (who ? -1 : 1), vy = Math.sin(a) * p; const wx = (MX + fx0) / 2; for (let i = 0; i < 400; i++) { vx += wind * 0.3 / 60; vy -= GR / 60; x += vx / 60; y += vy / 60; if (Math.abs(x - wx) < 0.35 && y < wallH) return 99; const tx = who ? MX : fx0; if (Math.abs(x - tx) < 0.35 && y < 1.5 && y > 0) return 0; if (y <= 0) return Math.abs(x - tx); } return 99; };
  const solve = (who: number, err: number) => { let best = { a: 0.9, p: 10, d: 1e9 }; for (let a = 0.4; a <= 1.4; a += 0.05) for (let p = 5; p <= 16; p += 0.25) { const d = sim(who, a, p); if (d < best.d) best = { a, p, d }; } return { a: best.a + (ctx.rand() - 0.5) * 0.06 * err, p: best.p + (ctx.rand() - 0.5) * 1.2 * err }; };
  const fire = (who: number, a: number, p: number) => { sh = { x: who ? fx0 : MX, y: 1.1, vx: Math.cos(a) * p * (who ? -1 : 1), vy: Math.sin(a) * p, by: who }; arrow.visible = true; ctx.sfx('shoot'); };
  const endShot = (hit: boolean) => { const by = sh!.by; sh = null; arrow.visible = false; if (hit) { if (by === 0) { foeHp--; ctx.addScore(100); ctx.toast('Hit!'); ctx.sfx('coin'); fx.burst(fx0, 1, 0, P.sun, 8); } else { myHp--; ctx.toast('You were hit'); ctx.sfx('hit'); ctx.buzz(70); stage.shake(0.3, 0.2); } } else ctx.sfx('thud');
    if (foeHp <= 0) { over = true; ctx.addScore(myHp * 50); return ctx.end({ won: true, note: `You won with ${myHp} hearts left.` }); } if (myHp <= 0) { over = true; return ctx.end({ won: false, note: 'The rival archer won.' }); }
    turn = 1 - turn; wait = 0.8; botT = 0.9; if (turn === 0) { wind = Math.round((ctx.rand() - 0.5) * 4 * 10) / 10; if (hit) layout(); } };
  return {
    update(dt) {
      fx.update(dt); wait -= dt; const inp = ctx.input, mine = turn === 0 && !sh && !over && wait <= 0;
      if (mine && !useBot) { const ax = inp.axisX(), ay = inp.axisY(); if (ax || ay) { ang = clamp(ang + ay * dt * 0.8, 0.2, 1.45); pow = clamp(pow + ax * dt * 5, 5, 16); aiming = true; } if (inp.down) { const dx = inp.startX - inp.x, dy = inp.startY - inp.y, l = Math.hypot(dx, dy * 1.6); if (l > 0.06) { aiming = true; ang = clamp(Math.atan2(dy * 1.6, Math.max(0.02, dx)), 0.2, 1.45); pow = clamp(5 + l * 12, 5, 16); } } if ((inp.justUp || inp.hit('Space')) && aiming) { fire(0, ang, pow); aiming = false; } }
      { let x = MX, y = 1.1, vx = Math.cos(ang) * pow, vy = Math.sin(ang) * pow; dots.forEach((d) => { for (let k = 0; k < 5; k++) { vx += wind * 0.3 / 60; vy -= GR / 60; x += vx / 60; y += vy / 60; } d.position.set(x, y, 0); d.visible = mine && aiming; }); }
      if (turn === 1 && !sh && !over && wait <= 0) { const s = solve(1, foeErr); foeErr = Math.max(0.4, foeErr * 0.8); fire(1, s.a, s.p); }
      if (sh) { for (let k = 0; k < 2 && sh; k++) { sh.vx += wind * 0.3 * dt / 2; sh.vy -= GR * dt / 2; sh.x += sh.vx * dt / 2; sh.y += sh.vy * dt / 2; const wx = (MX + fx0) / 2, tx = sh.by ? MX : fx0; if (Math.abs(sh.x - tx) < 0.35 && sh.y < 1.5 && sh.y > 0) { endShot(true); break; } if ((Math.abs(sh.x - wx) < 0.35 && sh.y < wallH) || sh.y <= 0 || Math.abs(sh.x) > 14) { endShot(false); break; } } if (sh) { arrow.position.set(sh.x, sh.y, 0); arrow.rotation.z = Math.atan2(sh.vy, sh.vx) - Math.PI / 2; } }
      ctx.info(`You ${'♥'.repeat(Math.max(0, myHp))}  ·  Rival ${'♥'.repeat(Math.max(0, foeHp))}${wind ? `  ·  Wind ${Math.abs(wind).toFixed(1)} ${wind > 0 ? '→' : '←'}` : ''}`);
      stage.setView({ target: [0, 3.6, 0], dir: [0, 0.1, 1], width: 11.2, height: 11 }); stage.shadowArea(10, 0, 0, 0);
    },
    bot(dt) { useBot = true; if (turn !== 0 || sh || over || wait > 0) return; aiming = true; botT -= dt; if (botT > 0) return; const s = solve(0, ctx.attract ? 0.5 : 1.3); ang = s.a; pow = s.p; fire(0, ang, pow); aiming = false; },
  };
}
