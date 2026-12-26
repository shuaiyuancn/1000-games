import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';
import { Fx } from '../engine/kit';

// Orbit Launcher. Let gravity do the steering.
//  slingshot-orbit  drag back and launch a probe around the planets to the green one
//  moon-lander      hold to fire the engine, slide to tilt, and land softly on the pad
//  orbit-hopper     tap to leave your ring and catch the next one
//  satellite-stack  tap to launch when the way up to the marked orbit is clear
//  comet-catcher    hold to strengthen the planet's pull and catch comets in the ring
export default function create(ctx: Ctx): Game { const V = ctx.variant; return V === 'moon-lander' ? lander(ctx) : V === 'orbit-hopper' ? hopper(ctx) : V === 'satellite-stack' ? stack(ctx) : V === 'comet-catcher' ? comets(ctx) : sling(ctx); }
const stars = (scene: THREE.Scene, rand: () => number, vertical = false) => { for (let i = 0; i < 60; i++) { const s = ball(0.03 + rand() * 0.04, mat(P.white, { emissive: 0xffffff }), 0); s.castShadow = false; if (vertical) s.position.set((rand() - 0.5) * 30, rand() * 24, -6); else s.position.set((rand() - 0.5) * 22, -1, (rand() - 0.5) * 60); scene.add(s); } };
function sling(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), g = new THREE.Group(), LEVELS = 5; scene.add(g); stars(scene, ctx.rand);
  interface Wl { x: number; y: number; m: number; r: number } let wells: Wl[] = [], tx = 0, ty = 6, level = 0, tries = 3, over = false, flying = false, px = 0, py = -6, vx = 0, vy = 0, ax = 0, ay = 0, aiming = false, useBot = false, botT = 1, ft = 0, sol: [number, number] | null = null;
  const probe = cone(0.2, 0.5, P.white, 6); probe.rotation.x = -Math.PI / 2; const pp = new THREE.Group(); pp.add(probe); scene.add(pp); const dots = Array.from({ length: 10 }, () => { const d = ball(0.06, mat(P.white, { emissive: 0xffffff }), 0); d.castShadow = false; scene.add(d); return d; }), trail: THREE.Mesh[] = [];
  const sim = (sx: number, sy: number, n: number, each?: (x: number, y: number, k: number) => void): number => { let x = 0, y = -6, qx = sx, qy = sy; for (let k = 0; k < n; k++) { for (const w of wells) { const dx = w.x - x, dy = w.y - y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2); if (d < w.r + 0.15) return -1; qx += dx / d * w.m / d2 / 60; qy += dy / d * w.m / d2 / 60; } x += qx / 60; y += qy / 60; if (Math.hypot(x - tx, y - ty) < 0.75) return 1; if (Math.abs(x) > 5.5 || y > 9 || y < -8) return 0; each?.(x, y, k); } return 0; };
  const search = (): [number, number] | null => { for (let sp = 6; sp <= 11; sp += 0.5) for (let a = 0.3; a < Math.PI - 0.3; a += 0.02) if (sim(Math.cos(a) * sp, Math.sin(a) * sp, 500) === 1 && sim(Math.cos(a + 0.012) * sp, Math.sin(a + 0.012) * sp, 500) === 1) return [Math.cos(a + 0.006) * sp, Math.sin(a + 0.006) * sp]; return null; };
  const build = () => { g.clear(); for (;;) { wells = []; const n = 1 + Math.min(2, Math.floor((level + 1) / 2)); for (let i = 0; i < n; i++) wells.push({ x: (ctx.rand() - 0.5) * 6, y: -2.5 + (i + ctx.rand()) * (7 / n), m: 25 + ctx.rand() * 30, r: 0.55 + ctx.rand() * 0.35 }); tx = (ctx.rand() - 0.5) * 7; ty = 5.5 + ctx.rand() * 1.5; if (wells.some((w) => Math.hypot(w.x - tx, w.y - ty) < 2 || Math.hypot(w.x, w.y + 6) < 2.5)) continue; const direct = sim((tx) / Math.hypot(tx, ty + 6) * 9, (ty + 6) / Math.hypot(tx, ty + 6) * 9, 300) === 1; if (direct && level > 0) continue; sol = search(); if (sol) break; }
    wells.forEach((w, i) => { const m = ball(w.r, [P.coral, P.grape, P.sun][i % 3], 1); m.position.set(w.x, 0, -w.y); g.add(m); const halo = cyl(w.r + Math.sqrt(w.m) * 0.22, w.r + Math.sqrt(w.m) * 0.22, 0.02, mat(P.white, { opacity: 0.08 }), 24); halo.position.set(w.x, -0.3, -w.y); halo.castShadow = false; g.add(halo); }); const t = ball(0.6, P.mint, 1); t.position.set(tx, 0, -ty); g.add(t); const home = ball(0.5, P.sky, 1); home.position.set(0, -0.2, 6.7); g.add(home); tries = 3; reset(); };
  const reset = () => { flying = false; px = 0; py = -6; for (const t of trail) scene.remove(t); trail.length = 0; };
  const fire = (sx: number, sy: number) => { if (flying || over) return; flying = true; vx = sx; vy = sy; ft = 0; ctx.sfx('whoosh'); };
  build();
  return {
    update(dt) {
      fx.update(dt); const inp = ctx.input; stage.setView({ target: [0, 0, -0.6], dir: [0, 1, 0.25], width: 11.5, height: 17 }); stage.shadowArea(14, 0, 0, 0);
      if (over) return;
      if (!flying && !useBot) { if (inp.down) { const dx = inp.startX - inp.x, dy = inp.startY - inp.y, l = Math.hypot(dx, dy); aiming = l > 0.04; const p = clamp(4 + l * 14, 4, 11); ax = dx / (l || 1) * p; ay = Math.max(0.2, dy / (l || 1)) * p; } if (inp.justUp && aiming) { fire(ax, ay); aiming = false; } }
      dots.forEach((d) => (d.visible = false)); if (!flying && aiming) sim(ax, ay, 60, (x, y, k) => { if (k % 6 === 5) { const d = dots[(k - 5) / 6]; d.visible = true; d.position.set(x, 0, -y); } });
      if (flying) { ft += dt; for (const w of wells) { const dx = w.x - px, dy = w.y - py, d2 = dx * dx + dy * dy, d = Math.sqrt(d2); vx += dx / d * w.m / d2 * dt; vy += dy / d * w.m / d2 * dt; if (d < w.r + 0.15) { fx.burst(px, 0.2, -py, P.sun, 10); ctx.sfx('hit'); miss(); return; } } px += vx * dt; py += vy * dt; if (Math.floor(ft * 20) > Math.floor((ft - dt) * 20)) { const t = ball(0.05, mat(P.white, { opacity: 0.5 }), 0); t.castShadow = false; t.position.set(px, 0, -py); scene.add(t); trail.push(t); }
        if (Math.hypot(px - tx, py - ty) < 0.75) { ctx.addScore(30 + tries * 10); ctx.sfx('win'); fx.burst(tx, 0.4, -ty, P.mint, 12); level++; if (level >= LEVELS) { over = true; ctx.end({ won: true, note: 'Five planets reached.' }); return; } ctx.toast(`Mission ${level + 1}`); build(); return; }
        if (Math.abs(px) > 5.6 || py > 9 || py < -8 || ft > 9) { miss(); return; } }
      pp.position.set(px, 0.1, -py); pp.rotation.y = flying ? Math.atan2(-vx, -(-vy)) + Math.PI : aiming ? Math.atan2(-ax, ay) + Math.PI : Math.PI;
      ctx.info(`Mission ${Math.min(level + 1, LEVELS)}/${LEVELS}  ·  Probes ${tries}`);
      function miss() { tries--; ctx.sfx('lose'); if (tries <= 0) { over = true; ctx.end({ won: level >= 3, note: `Out of probes on mission ${level + 1}.` }); } else { ctx.toast(`${tries} probes left`); reset(); } }
    },
    bot(dt) { useBot = true; if (flying || over) return; botT -= dt; if (botT > 0) return; botT = 0.8; const s = sol ?? [0, 9], n = ctx.attract ? 0 : 0.5; fire(s[0] + (ctx.rand() - 0.5) * n, s[1] + (ctx.rand() - 0.5) * n); },
  };
}
function lander(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), g = new THREE.Group(), LEVELS = 5; scene.add(g); stars(scene, ctx.rand, true);
  let level = 0, lives = 3, over = false, x = 0, y = 9, vx = 0, vy = 0, tilt = 0, fuel = 100, padX = 0, padW = 2, hs: number[] = [], thrust = false, wantTilt = 0, useBot = false, wait = 0, tm = 0; const W = 12, N = 25;
  const ship = new THREE.Group(), body = cone(0.4, 0.9, P.white, 6), base = cyl(0.42, 0.5, 0.25, ctx.colors[0], 6), flame = cone(0.2, 0.6, P.sun, 5); body.position.y = 0.7; base.position.y = 0.15; flame.rotation.z = Math.PI; flame.position.y = -0.3; for (const s of [-1, 1]) { const l = box(0.08, 0.4, 0.08, P.stone, 0.02); l.position.set(s * 0.4, -0.05, 0); l.rotation.z = s * 0.5; ship.add(l); } ship.add(body, base, flame); scene.add(ship);
  const gx = (i: number) => -W / 2 + i * W / (N - 1), ground = (px: number) => { const f = clamp((px + W / 2) / W * (N - 1), 0, N - 1.001), i = Math.floor(f); return hs[i] + (hs[i + 1] - hs[i]) * (f - i); };
  const build = () => { g.clear(); padW = Math.max(1.3, 2.4 - level * 0.25); const pi = 3 + Math.floor(ctx.rand() * (N - 8)); hs = Array.from({ length: N }, (_, i) => 0.6 + Math.sin(i * 0.9 + level) * 0.5 + ctx.rand() * (0.6 + level * 0.25)); const pn = Math.ceil(padW / (W / (N - 1))) + 1; for (let k = 0; k < pn; k++) hs[pi + k] = hs[pi]; padX = gx(pi) + (pn - 1) * W / (N - 1) / 2;
    for (let i = 0; i < N - 1; i++) { const x1 = gx(i), x2 = gx(i + 1), hm = (hs[i] + hs[i + 1]) / 2, m = box(x2 - x1 + 0.02, hm + 14, 2, 0x8e8e9c, 0.02); m.position.set((x1 + x2) / 2, hm / 2 - 7, 0); g.add(m); } const pad = box(padW, 0.12, 1.4, P.mint, 0.03); pad.position.set(padX, hs[pi] + 0.06, 0); g.add(pad);
    x = (ctx.rand() - 0.5) * 7; y = 9.5; vx = (ctx.rand() - 0.5) * 1.5; vy = 0; tilt = 0; fuel = Math.max(55, 100 - level * 9); wait = 0; };
  build();
  const fail = (why: string) => { fx.burst(x, y, 0, P.sun, 14); ctx.sfx('lose'); ctx.buzz(70); stage.shake(0.2, 0.3); lives--; if (lives <= 0) { over = true; ctx.end({ won: level >= 3, note: why }); return; } ctx.toast(`${why} ${lives} ships left`); build(); };
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input; stage.setView({ target: [0, 4.2, 0], dir: [0, 0.05, 1], width: W + 0.5, height: 12.5 }); stage.shadowArea(14, 0, 0, 0);
      if (over) return; if (wait > 0) { wait -= dt; if (wait <= 0) { level++; if (level >= LEVELS) { over = true; ctx.end({ won: true, note: 'Five soft landings.' }); return; } ctx.toast(`Landing ${level + 1}`); build(); } return; }
      if (!useBot) { thrust = inp.down || inp.keys.has('ArrowUp') || inp.keys.has('Space') || inp.keys.has('KeyW'); wantTilt = inp.down ? clamp((inp.x - inp.startX) * 2.2, -0.7, 0.7) : -inp.axisX() * -0.6; }
      tilt += clamp(wantTilt - tilt, -2.5 * dt, 2.5 * dt); const on = thrust && fuel > 0; if (on) { fuel -= 11 * dt; vx += Math.sin(tilt) * 6.2 * dt; vy += Math.cos(tilt) * 6.2 * dt; if (Math.floor(tm * 12) > Math.floor((tm - dt) * 12)) ctx.sfx('blip', 0.4); } vy -= 2.4 * dt; x += vx * dt; y += vy * dt; if (Math.abs(x) > W / 2 - 0.3) { x = Math.sign(x) * (W / 2 - 0.3); vx = -vx * 0.4; }
      const gy = Math.max(ground(x - 0.35), ground(x + 0.35), ground(x)); if (y <= gy) { y = gy; const onPad = Math.abs(x - padX) < padW / 2 - 0.2; if (onPad && vy > -1.7 && Math.abs(vx) < 1.1 && Math.abs(tilt) < 0.35) { ctx.addScore(50 + Math.round(fuel)); ctx.sfx('win'); wait = 1; vx = vy = 0; tilt = 0; } else { fail(!onPad ? 'Missed the pad.' : 'Too hard a landing.'); return; } }
      ship.position.set(x, y + 0.2, 0); ship.rotation.z = -tilt; flame.visible = on; flame.scale.y = 0.7 + Math.sin(tm * 40) * 0.3;
      ctx.info(`Fuel ${Math.max(0, Math.round(fuel))}  ·  Speed ${Math.hypot(vx, vy).toFixed(1)}  ·  Ships ${lives}`);
    },
    bot() { useBot = true; const h = y - ground(x), dx = padX - x, far = Math.abs(dx) > padW / 2 - 0.45, wantVx = clamp(dx * 0.7, -1.6, 1.6); wantTilt = clamp((wantVx - vx) * 0.6, -0.45, 0.45); const hold = far ? Math.max(0, 2.2 - h) : 0, sloppy = ctx.attract ? 0 : 0.25 + level * 0.2 + Math.sin(tm * 2) * 0.3, wantVy = hold > 0 ? hold : -(0.5 + sloppy * 0.8 + h * 0.45); thrust = vy < wantVy; },
  };
}
function hopper(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), g = new THREE.Group(); scene.add(g); stars(scene, ctx.rand);
  interface Rg { x: number; y: number; r: number; m: THREE.Object3D } const rings: Rg[] = []; let cur = 0, ang = 0, dir = 1, free = false, px = 0, py = 0, vx = 0, vy = 0, lives = 3, over = false, camY = 0, useBot = false, press = false, tm = 0, botWait = 0; const SP = 5.2;
  const ship = ball(0.2, P.white, 1); scene.add(ship);
  const addRing = () => { const last = rings[rings.length - 1], n = rings.length, r = Math.max(0.7, 1.5 - n * 0.03) * (0.8 + ctx.rand() * 0.4), x = last ? clamp(last.x + (ctx.rand() < 0.5 ? -1 : 1) * (1.6 + ctx.rand() * 1.6), -3.4, 3.4) : 0, y = last ? last.y + last.r + r + 1.2 + ctx.rand() * 1.2 : 0; const m = new THREE.Group(); const segs = 28; for (let i = 0; i < segs; i++) { const a = i / segs * Math.PI * 2, d = box(r * 0.24, 0.06, 0.06, [P.sky, P.mint, P.sun, P.rose][n % 4], 0.01); d.castShadow = false; d.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); d.rotation.y = -a + Math.PI / 2; m.add(d); } m.position.set(x, 0, -y); g.add(m); rings.push({ x, y, r, m }); };
  for (let i = 0; i < 6; i++) addRing();
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input; if (!useBot) press = inp.justDown || inp.hit('Space');
      const c = rings[cur]; camY += (c.y + 3 - camY) * Math.min(1, dt * 3); stage.setView({ target: [0, 0, -camY], dir: [0, 1, 0.2], width: 9.5, height: 14 }); stage.shadowArea(12, 0, 0, -camY);
      if (over) return;
      if (!free) { const w = SP / c.r * dir; ang += w * dt; px = c.x + Math.cos(ang) * c.r; py = c.y + Math.sin(ang) * c.r; if (press) { free = true; vx = -Math.sin(ang) * SP * dir; vy = Math.cos(ang) * SP * dir; ctx.sfx('whoosh', 1.2); } }
      else { px += vx * dt; py += vy * dt; const n = rings[cur + 1], d = Math.hypot(px - n.x, py - n.y); if (d <= n.r + 0.12) { const a = Math.atan2(py - n.y, px - n.x), cross = (px - n.x) * vy - (py - n.y) * vx; cur++; ang = a; dir = cross >= 0 ? 1 : -1; free = false; ctx.addScore(1); ctx.sfx('coin', 1 + (cur % 8) * 0.06); fx.burst(px, 0.2, -py, P.sun, 6); addRing(); if (rings.length > 9) { const old = rings.shift()!; g.remove(old.m); cur--; } }
        else if (Math.hypot(px - c.x, py - c.y) > 9) { lives--; ctx.sfx('lose'); ctx.buzz(50); if (lives <= 0) { over = true; ctx.end({ note: `Lost in space after ${ctx.score} rings.` }); return; } ctx.toast(`${lives} lives left`); free = false; } }
      press = false; ship.position.set(px, 0.1, -py); ctx.info(`Lives ${lives}`);
    },
    bot(dt) { useBot = true; botWait -= dt; if (free || over || botWait > 0) return; const c = rings[cur], n = rings[cur + 1], lag = ctx.attract ? 0 : Math.min(0.14, 0.02 + ctx.score * 0.004) * (ctx.rand() < 0.5 ? 1 : 0), a2 = ang + SP / c.r * dir * lag, x = c.x + Math.cos(a2) * c.r, y = c.y + Math.sin(a2) * c.r, tx = -Math.sin(a2) * dir, ty = Math.cos(a2) * dir, t = (n.x - x) * tx + (n.y - y) * ty; if (t <= 0) return; const md = Math.hypot(x + tx * t - n.x, y + ty * t - n.y); if (md < n.r * 0.55) { press = true; botWait = 0.3; } },
  };
}
function stack(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene); stars(scene, ctx.rand); const planet = ball(1.2, P.sky, 2); planet.position.y = -0.4; scene.add(planet);
  const RAD = [2.3, 3.2, 4.1], SPD = [0.9, -0.62, 0.42]; RAD.forEach((r, i) => { const o = cyl(r + 0.03, r + 0.03, 0.01, mat([P.mint, P.sun, P.rose][i], { opacity: 0.12 }), 40); o.position.y = -0.6 - i * 0.01; o.castShadow = false; scene.add(o); });
  interface Sat { lane: number; a: number; m: THREE.Object3D } const sats: Sat[] = []; let lane = 0, rocket: { r: number; m: THREE.Object3D; lane: number } | null = null, lives = 3, over = false, timer = 6, useBot = false, press = false, tm = 0; const PA = -Math.PI / 2;
  const mk = (c: number) => { const o = new THREE.Group(), b = box(0.26, 0.2, 0.26, c, 0.04), w = box(0.7, 0.04, 0.16, P.sky, 0.01); o.add(b, w); scene.add(o); return o; }, mark = ball(0.14, mat(P.white, { emissive: 0xffffff }), 0); scene.add(mark);
  const pos = (lane2: number, a: number): [number, number] => [Math.cos(a) * RAD[lane2], Math.sin(a) * RAD[lane2]];
  const safe = (ln: number): boolean => { let ok = true; for (let t = 0, r = 1.3; r < RAD[ln]; t += 0.05, r += 3 * 0.05) for (const s of sats) { const [sx, sy] = pos(s.lane, s.a + SPD[s.lane] * t); if (Math.hypot(sx - Math.cos(PA) * r, sy - Math.sin(PA) * r) < 0.55) ok = false; } const tArr = (RAD[ln] - 1.3) / 3; for (const s of sats) if (s.lane === ln) { let d = Math.abs(((s.a + SPD[ln] * tArr - PA) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI); if (d * RAD[ln] < 0.8) ok = false; } return ok; };
  const crash = (x: number, y: number) => { fx.burst(x, 0.2, -y, P.sun, 14); ctx.sfx('lose'); ctx.buzz(60); stage.shake(0.2, 0.25); lives--; if (lives <= 0) { over = true; ctx.end({ won: sats.length >= 12, note: `${ctx.score} satellites reached orbit.` }); } else ctx.toast(`Collision: ${lives} left`); };
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input; if (!useBot) press = inp.justDown || inp.hit('Space'); stage.setView({ target: [0, 0, 0], dir: [0, 1, 0.3], width: 9.6, height: 13 }); stage.shadowArea(12, 0, 0, 0);
      if (over) return; planet.rotation.y += dt * 0.2;
      for (const s of sats) { s.a += SPD[s.lane] * dt; const [x, y] = pos(s.lane, s.a); s.m.position.set(x, 0, -y); s.m.rotation.y = s.a; }
      const [mx, my] = pos(lane, PA); mark.position.set(mx, 0, -my); mark.visible = !rocket; mark.scale.setScalar(1 + Math.sin(tm * 6) * 0.2);
      if (!rocket) { timer -= dt; if (press || timer <= 0) { rocket = { r: 1.3, m: mk(P.white), lane }; timer = Math.max(2.5, 6 - sats.length * 0.15); ctx.sfx('whoosh'); } }
      else { rocket.r += 3 * dt; const rx = Math.cos(PA) * rocket.r, ry = Math.sin(PA) * rocket.r; rocket.m.position.set(rx, 0, -ry); const hit = sats.find((s) => { const [x, y] = pos(s.lane, s.a); return Math.hypot(x - rx, y - ry) < 0.42; }); if (hit) { scene.remove(rocket.m, hit.m); sats.splice(sats.indexOf(hit), 1); rocket = null; crash(rx, ry); }
        else if (rocket.r >= RAD[rocket.lane]) { sats.push({ lane: rocket.lane, a: PA, m: rocket.m }); rocket = null; ctx.addScore(1); ctx.sfx('coin'); lane = Math.floor(ctx.rand() * 3); if (ctx.score >= 24) { over = true; ctx.end({ won: true, note: 'Twenty-four satellites in orbit.' }); } } }
      press = false; ctx.info(`Lives ${lives}  ·  Auto-launch ${Math.max(0, Math.ceil(timer))} s`);
    },
    bot() { useBot = true; if (rocket || over) return; if (safe(lane) || (!ctx.attract && ctx.rand() < 0.004)) press = true; },
  };
}
function comets(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene); stars(scene, ctx.rand); const planet = ball(0.9, P.grape, 2); planet.position.y = -0.2; scene.add(planet); const glow = cyl(1.5, 1.5, 0.02, mat(P.rose, { opacity: 0.25, emissive: P.rose }), 30); glow.position.y = -0.5; glow.castShadow = false; scene.add(glow);
  const R1 = 2.3, R2 = 3.2; for (const r of [R1, R2]) { const o = cyl(r, r, 0.01, mat(P.sun, { opacity: r === R2 ? 0.14 : 0.0 }), 40); o.position.y = -0.7; o.castShadow = false; scene.add(o); } const inner = cyl(R1, R1, 0.012, mat(P.night, { opacity: 0.9 }), 40); inner.position.y = -0.68; inner.castShadow = false; scene.add(inner);
  interface Cm { x: number; y: number; vx: number; vy: number; m: THREE.Mesh; held: boolean; a: number; r: number } let cs: Cm[] = [], hold = false, lives = 3, over = false, tm = 0, spawn = 1, useBot = false, time = 75;
  const acc = (c: { x: number; y: number; vx: number; vy: number }, on: boolean, dt: number) => { const d2 = c.x * c.x + c.y * c.y, d = Math.sqrt(d2), gm = on ? 26 : 3; c.vx -= c.x / d * gm / d2 * dt; c.vy -= c.y / d * gm / d2 * dt; c.x += c.vx * dt; c.y += c.vy * dt; return d; };
  const caught = (c: { x: number; y: number; vx: number; vy: number }) => { const d = Math.hypot(c.x, c.y); if (d < R1 || d > R2) return false; const vr = (c.vx * c.x + c.vy * c.y) / d; return Math.abs(vr) < 1.1 && Math.hypot(c.vx, c.vy) < 5.2; };
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input; if (!useBot) hold = inp.down || inp.keys.has('Space'); stage.setView({ target: [0, 0, 0], dir: [0, 1, 0.3], width: 10.5, height: 14 }); stage.shadowArea(12, 0, 0, 0);
      if (over) return; time -= dt; glow.scale.setScalar(hold ? 1.5 + Math.sin(tm * 12) * 0.08 : 1); spawn -= dt;
      if (spawn <= 0) { spawn = Math.max(1.1, 2.6 - tm * 0.02); const a = ctx.rand() * Math.PI * 2, x = Math.cos(a) * 7.5, y = Math.sin(a) * 7.5, off = (2 + ctx.rand() * 2.6) * (ctx.rand() < 0.5 ? 1 : -1), tx = -Math.sin(a) * off, ty = Math.cos(a) * off, l = Math.hypot(tx - x, ty - y), sp = 2.6 + ctx.rand() * 1.4; const m = ball(0.17, P.white, 0); scene.add(m); cs.push({ x, y, vx: (tx - x) / l * sp, vy: (ty - y) / l * sp, m, held: false, a: 0, r: 0 }); }
      for (const c of cs.slice()) { if (c.held) { c.a += 1.4 / c.r * dt; c.m.position.set(Math.cos(c.a) * c.r, 0, -Math.sin(c.a) * c.r); continue; } const d = acc(c, hold, dt); c.m.position.set(c.x, 0, -c.y);
        if (d < 1.05) { scene.remove(c.m); cs.splice(cs.indexOf(c), 1); lives--; ctx.sfx('lose'); ctx.buzz(50); fx.burst(c.x, 0.3, -c.y, P.sun, 10); if (lives <= 0) { over = true; ctx.end({ note: `The planet took three hits. ${ctx.score} comets caught.` }); return; } ctx.toast(`Impact: ${lives} left`); }
        else if (caught(c)) { c.held = true; c.r = d; c.a = Math.atan2(c.y, c.x); (c.m.material as THREE.MeshStandardMaterial).color.setHex(P.sun); ctx.addScore(1); ctx.sfx('coin'); fx.burst(c.x, 0.2, -c.y, P.sun, 6); }
        else if (d > 9.5) { scene.remove(c.m); cs.splice(cs.indexOf(c), 1); } }
      if (time <= 0) { over = true; ctx.end({ won: ctx.score >= 8, note: `${ctx.score} comets joined the ring.` }); return; }
      ctx.info(`Time ${Math.ceil(time)}  ·  Lives ${lives}`);
    },
    bot() { useBot = true; const free = cs.filter((c) => !c.held && Math.hypot(c.x, c.y) < 6.5); if (!free.length) { hold = false; return; } const score = (on: boolean) => { let s = 0; for (const c of free) { const q = { x: c.x, y: c.y, vx: c.vx, vy: c.vy }; let best = 5; for (let k = 0; k < 70; k++) { const d = acc(q, on, 1 / 40); if (d < 1.1) { best = 30; break; } if (caught(q)) { best = -10 + k * 0.05; break; } best = Math.min(best, Math.abs(d - 2.75)); } s += best; } return s; }; const a = score(true), b = score(false); hold = a < b - (ctx.attract ? 0 : (ctx.rand() - 0.5) * 3); },
  };
}
void slab;
