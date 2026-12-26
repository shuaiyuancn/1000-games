import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, banner, setBanner } from '../engine/kit';

// Reaction Tests.
//  green-light      wait for green, then tap as fast as you can
//  odd-one-out      one shape in the grid is different: find it
//  colour-word      press the colour of the ink, not the word it spells
//  stop-the-clock   the clock goes dark: stop it on exactly ten seconds
//  direction-swipe  swipe the way a white arrow points, and the opposite way for a red one
const tag = (text: string, h: number, x: number, y: number, z: number, parent: THREE.Object3D, color = '#ffffff') => { const b = banner(text, h, color); b.position.set(x, y, z); b.rotation.x = -0.75; parent.add(b); return b; };
const own = (m: THREE.Mesh) => { if (!m.userData.own) { m.material = (m.material as THREE.Material).clone(); m.userData.own = true; } return m.material as THREE.MeshStandardMaterial; };
const view = (ctx: Ctx, h = 10) => { ctx.stage.setView({ target: [0, 0.3, 0], dir: [0, 1, 0.75], width: 9.2, height: h }); ctx.stage.shadowArea(12, 0, 0, 0); };
export default function create(ctx: Ctx): Game { const v = ctx.variant; return v === 'odd-one-out' ? odd(ctx) : v === 'colour-word' ? stroop(ctx) : v === 'stop-the-clock' ? clock(ctx) : v === 'direction-swipe' ? arrows(ctx) : green(ctx); }

function green(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x2b2540, -0.05)); const post = box(2.4, 0.4, 5.4, 0x3d3a50, 0.2), lamps = [P.coral, P.sun, P.mint].map((c, i) => { const l = ball(0.75, c, 1); own(l).emissive = new THREE.Color(c); l.position.set(0, 0.7, (i - 1) * 1.7 - 0.6); scene.add(l); return l; }); post.position.set(0, 0.2, -0.6); scene.add(post); const msg = tag('', 0.9, 0, 0.6, 3.4, scene);
  let phase: 'wait' | 'go' | 'gap' = 'gap', t = 1.2, el = 0, round = 0, total = 0, best = 9999, over = false, useBot = false, botAt = 0; const TOTAL = 5; setBanner(msg, 'Wait for green');
  const press = () => { if (over || phase === 'gap') return; if (phase === 'wait') { ctx.sfx('hit'); ctx.stage.shake(0.2, 0.2); setBanner(msg, 'Too early', '#ff9a8a'); phase = 'gap'; t = 1.2; round++; done(); return; } const ms = Math.round(el * 1000); best = Math.min(best, ms); total += ms; ctx.addScore(Math.max(10, 700 - ms)); ctx.sfx('pop'); fx.burst(0, 1, 1.1, P.mint, 12); setBanner(msg, `${ms} ms`, '#9fd9ae'); phase = 'gap'; t = 1.3; round++; done(); };
  const done = () => { if (round >= TOTAL) { over = true; ctx.sfx(ctx.score > 0 ? 'win' : 'lose'); ctx.end({ won: ctx.score > 0, note: best < 9999 ? `Best reaction ${best} ms.` : 'Five false starts.' }); } };
  return {
    update(dt) { fx.update(dt); view(ctx); lamps.forEach((l, i) => (own(l).emissiveIntensity = (i === 0 && phase === 'wait') || (i === 2 && phase === 'go') ? 0.9 : 0)); lamps.forEach((l, i) => own(l).color.setHex((i === 0 && phase === 'wait') || (i === 2 && phase === 'go') ? [P.coral, P.sun, P.mint][i] : 0x4a4660)); ctx.info(`Go ${Math.min(TOTAL, round + 1)}/${TOTAL}`); if (over) return; t -= dt; if (phase === 'gap' && t <= 0) { phase = 'wait'; t = 1.2 + ctx.rand() * 2.6; setBanner(msg, 'Wait for green'); } else if (phase === 'wait' && t <= 0) { phase = 'go'; el = 0; botAt = 0.2 + ctx.rand() * 0.16; ctx.sfx('blip', 1.5); setBanner(msg, 'GO', '#9fd9ae'); } else if (phase === 'go') { el += dt; if (el > 2) press(); } if (!useBot && (ctx.input.justDown || ctx.input.hit('Space'))) press(); },
    bot() { useBot = true; if (over) return; if (phase === 'go' && el >= botAt) press(); else if (phase === 'wait' && !ctx.attract && ctx.rand() < 0.0015) press(); },
  };
}

function odd(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x3d5a5a, -0.05)); let items: THREE.Mesh[] = [], n = 3, diff = 0, time = 35, found = 0, over = false, useBot = false, botT = 0.8; const S = () => 7.8 / n, X = (i: number) => ((i % n) - (n - 1) / 2) * S(), Z = (i: number) => (Math.floor(i / n) - (n - 1) / 2) * S();
  const mk = (kind: number, col: number, s: number) => { const m = kind === 0 ? ball(0.38 * s, col, 1) : kind === 1 ? box(0.62 * s, 0.62 * s, 0.62 * s, col, 0.08) : kind === 2 ? cone(0.42 * s, 0.75 * s, col, 5) : cyl(0.36 * s, 0.36 * s, 0.6 * s, col, 10); return m; };
  const fresh = () => { items.forEach((m) => scene.remove(m)); n = Math.min(6, 3 + Math.floor(found / 3)); diff = Math.floor(ctx.rand() * n * n); const kind = Math.floor(ctx.rand() * 4), cols = [P.coral, P.sky, P.sun, P.mint, P.grape], col = cols[Math.floor(ctx.rand() * 5)], mode = found < 4 ? 0 : Math.floor(ctx.rand() * 3), s = S() / 1.3, c = new THREE.Color(col), hsl = { h: 0, s: 0, l: 0 }; c.getHSL(hsl); const shade = new THREE.Color().setHSL(hsl.h, hsl.s, Math.min(0.9, hsl.l + Math.max(0.09, 0.2 - found * 0.008))).getHex();
    items = Array.from({ length: n * n }, (_, i) => { const d = i === diff, m = d ? (mode === 0 ? mk((kind + 1) % 4, col, s) : mode === 1 ? mk(kind, shade, s) : mk(kind, col, s * 0.72)) : mk(kind, col, s); m.position.set(X(i), 0.45 * s, Z(i)); scene.add(m); return m; }); };
  const pick = (i: number) => { if (over) return; if (i === diff) { found++; ctx.addScore(20 + n * 5); ctx.sfx('pop', 1 + found * 0.03); fx.burst(X(i), 0.6, Z(i), P.sun, 8); fresh(); } else { time -= 2; ctx.sfx('hit'); ctx.stage.shake(0.15, 0.15); } };
  fresh();
  return {
    update(dt) { fx.update(dt); view(ctx); ctx.info(`Found ${found}  ·  ${Math.max(0, Math.ceil(time))}s`); if (over) return; time -= dt; if (time <= 0) { over = true; ctx.sfx(found ? 'win' : 'lose'); ctx.end({ won: found > 0 ? undefined : false, note: `${found} odd ones found.` }); return; } if (!useBot && ctx.input.tap) { const g = ctx.input.ground(0.3); if (g) { const c = Math.round(g.x / S() + (n - 1) / 2), r = Math.round(g.z / S() + (n - 1) / 2); if (c >= 0 && r >= 0 && c < n && r < n) pick(c + r * n); } } },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = (ctx.attract ? 0.7 : 0.9 + ctx.rand()) + n * 0.08; pick(!ctx.attract && ctx.rand() < 0.07 ? (diff + 1) % (n * n) : diff); },
  };
}

function stroop(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x2b2540, -0.05)); const NAMES = ['RED', 'BLUE', 'GREEN', 'YELLOW'], INK = ['#ff6b5e', '#5fb0ff', '#62d98a', '#ffd84d'], card = box(8, 0.3, 3.6, 0x15121f, 0.2); card.position.set(0, 0.1, -0.6); scene.add(card); const word = tag('', 1.7, 0, 0.9, -0.6, scene); let w = 0, ink = 0, time = 40, n = 0, streak = 0, over = false, useBot = false, botT = 0.9;
  const fresh = () => { const pw = w, pi = ink; do { w = Math.floor(ctx.rand() * 4); ink = ctx.rand() < 0.25 ? w : Math.floor(ctx.rand() * 4); } while (w === pw && ink === pi); setBanner(word, NAMES[w], INK[ink]); };
  const answer = (i: number) => { if (over) return; if (i === ink) { n++; streak++; ctx.addScore(10 + Math.min(10, streak)); ctx.sfx('pop', 1 + Math.min(1, streak * 0.05)); fx.burst(0, 1, -0.6, P.white, 5); } else { streak = 0; time -= 3; ctx.sfx('hit'); ctx.stage.shake(0.15, 0.15); ctx.toast('Ink, not word: 3 seconds lost'); } fresh(); };
  ctx.buttons(NAMES.map((nm, i) => ({ id: String(i), label: nm[0] + nm.slice(1).toLowerCase() })), (id) => { if (!useBot) answer(+id); }); fresh();
  return {
    update(dt) { fx.update(dt); view(ctx, 9); ctx.info(`Right ${n}  ·  ${Math.max(0, Math.ceil(time))}s`); if (over) return; time -= dt; if (time <= 0) { over = true; ctx.sfx(n ? 'win' : 'lose'); ctx.end({ won: n > 0 ? undefined : false, note: `${n} inks named.` }); return; } if (!useBot) ['Digit1', 'Digit2', 'Digit3', 'Digit4'].forEach((c, i) => { if (ctx.input.hit(c)) answer(i); }); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.7 : 0.8 + ctx.rand() * 0.6; answer(!ctx.attract && ctx.rand() < 0.08 ? w : ink); },
  };
}

function clock(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x3d3a50, -0.05)); const face = cyl(3.2, 3.2, 0.3, 0xf4efe6, 28), hand = box(0.14, 0.12, 2.7, P.coral, 0.04), pivot = new THREE.Group(); face.position.set(0, 0.1, -0.8); pivot.position.set(0, 0.34, -0.8); hand.position.z = -1.35; pivot.add(hand); scene.add(face, pivot); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, d = ball(0.12, P.ink, 0); d.position.set(Math.sin(a) * 2.8, 0.3, -0.8 - Math.cos(a) * 2.8); scene.add(d); } const num = tag('', 1.3, 0, 0.9, 3.5, scene), msg = tag('Tap to start', 0.7, 0, 0.6, 4.7, scene, '#cfc9e6');
  let phase: 'idle' | 'run' | 'show' = 'idle', t = 0, n = 0, wait = 0, over = false, useBot = false, botAt = 10; const TOTAL = 3, HIDE = 3;
  const press = () => { if (over || wait > 0) return; if (phase === 'idle') { phase = 'run'; t = 0; botAt = 10 + (ctx.attract ? (ctx.rand() - 0.5) * 0.2 : (ctx.rand() - 0.5) * 1.4); ctx.sfx('blip'); setBanner(msg, 'Stop on 10.00', '#cfc9e6'); } else if (phase === 'run') { phase = 'show'; const err = Math.abs(t - 10), pts = Math.max(0, Math.round(500 - err * 400)); ctx.addScore(pts); ctx.sfx(err < 0.3 ? 'coin' : 'pop'); if (err < 0.3) fx.burst(0, 1, -0.8, P.sun, 16); setBanner(msg, err < 0.1 ? 'Spot on' : `${err.toFixed(2)}s ${t > 10 ? 'late' : 'early'}`, '#ffe08a'); n++; wait = 1.2; if (n >= TOTAL) { over = true; ctx.sfx(ctx.score > 0 ? 'win' : 'lose'); ctx.end({ won: ctx.score > 0, note: 'Three tries at ten seconds.' }); } } else { phase = 'idle'; setBanner(msg, 'Tap to start', '#cfc9e6'); } };
  return {
    update(dt) { fx.update(dt); wait -= dt; view(ctx, 11.5); if (phase === 'run') { t += dt; if (t > 14) press(); } const dark = phase === 'run' && t > HIDE; pivot.visible = !dark; pivot.rotation.y = -(t / 10) * Math.PI * 2; setBanner(num, dark ? '?.??' : t.toFixed(2), '#ffffff'); ctx.info(`Try ${Math.min(TOTAL, n + 1)}/${TOTAL}`); if (!over && !useBot && (ctx.input.justDown || ctx.input.hit('Space'))) press(); },
    bot() { useBot = true; if (over || wait > 0) return; if (phase !== 'run') press(); else if (t >= botAt) press(); },
  };
}

function arrows(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x2f3a5a, -0.05)); const pad = cyl(3.4, 3.4, 0.3, 0x1f2740, 28); pad.position.y = 0.05; scene.add(pad); const arrow = new THREE.Group(), shaft = box(0.8, 0.4, 2.6, P.white, 0.1), head = cone(1.2, 1.8, P.white, 3); shaft.position.z = 0.7; head.rotation.x = -Math.PI / 2; head.position.z = -1.3; head.scale.y = 1; arrow.add(shaft, head); arrow.position.y = 0.5; scene.add(arrow); const msg = tag('', 0.8, 0, 0.6, 4.4, scene);
  const DIRS = ['up', 'right', 'down', 'left'] as const; let d = 0, red = false, time = 40, n = 0, streak = 0, over = false, useBot = false, botT = 0.9;
  const fresh = () => { const pd = d; do d = Math.floor(ctx.rand() * 4); while (d === pd && ctx.rand() < 0.7); red = n >= 3 && ctx.rand() < 0.4; arrow.rotation.y = -d * Math.PI / 2; [shaft, head].forEach((m) => own(m).color.setHex(red ? P.coral : P.white)); setBanner(msg, red ? 'Opposite' : 'Same way', red ? '#ff9a8a' : '#ffffff'); arrow.scale.setScalar(0.6); };
  const swipe = (s: string) => { if (over) return; const want = DIRS[(d + (red ? 2 : 0)) % 4]; if (s === want) { n++; streak++; ctx.addScore(10 + Math.min(10, streak)); ctx.sfx('pop', 1 + Math.min(1, streak * 0.05)); fx.burst(0, 1, 0, red ? P.coral : P.white, 6); } else { streak = 0; time -= 2; ctx.sfx('hit'); ctx.stage.shake(0.15, 0.15); } fresh(); };
  fresh();
  return {
    update(dt) { fx.update(dt); view(ctx, 10.5); arrow.scale.setScalar(Math.min(1, arrow.scale.x + dt * 5)); ctx.info(`Right ${n}  ·  ${Math.max(0, Math.ceil(time))}s`); if (over) return; time -= dt; if (time <= 0) { over = true; ctx.sfx(n ? 'win' : 'lose'); ctx.end({ won: n > 0 ? undefined : false, note: `${n} arrows read correctly.` }); return; } if (!useBot && ctx.input.swipe) swipe(ctx.input.swipe); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.6 : 0.7 + ctx.rand() * 0.5; swipe(DIRS[(d + (red ? 2 : 0) + (!ctx.attract && ctx.rand() < 0.07 ? 1 : 0)) % 4]); },
  };
}
