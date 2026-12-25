import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';
import { Fx, person } from '../engine/kit';

// Arena Survivor. You move; the weapons fire by themselves:
//  pumpkin-field     last three minutes in an open field
//  tiny-arena        the safe ring keeps shrinking
//  one-weapon        pick one weapon at the start and level it up
//  guard-the-well    the monsters go for the well, not for you
//  reverse-survivor  you send the monsters at a computer hero
interface Mon { o: THREE.Object3D; x: number; z: number; hp: number; sp: number; r: number; dmg: number; hitT: number }
interface Shot { o: THREE.Object3D; x: number; z: number; vx: number; vz: number; life: number; dmg: number }
const R = 8.5;
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, tinyA = V === 'tiny-arena', oneW = V === 'one-weapon', well = V === 'guard-the-well', rev = V === 'reverse-survivor';
  const fx = new Fx(scene); scene.add(slab(60, 60, V === 'pumpkin-field' ? 0x7cc672 : tinyA ? P.sand : rev ? P.slate : 0x86cf7c, 0));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 5, 40), mat(P.coral, { emissive: P.coral })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.06; if (tinyA) scene.add(ring);
  const wellM = cyl(1, 1.1, 0.9, P.stone, 10), water = cyl(0.8, 0.8, 0.05, P.sky, 10); wellM.position.y = 0.45; water.position.y = 0.92; if (well) scene.add(wellM, water);
  const hero = person(rev ? P.sun : ctx.colors[0]); scene.add(hero);
  const mons: Mon[] = [], shots: Shot[] = [], gems: { o: THREE.Object3D; x: number; z: number }[] = [], blades: THREE.Mesh[] = [];
  let hx = well ? 2.5 : 0, hz = 0, hp = rev ? 24 : 5, inv = 0, tm = 0, fireT = 0, spawnT = 1, lvl = 1, xp = 0, over = false, zone = R, wellHp = 10, mvx = 0, mvz = 0, useBot = false, kills = 0, energy = 4, weapon = oneW ? '' : 'gun', waveT = 0, dealt = 0;
  const LIMIT = rev ? 90 : 180;
  const TYPES = { imp: { hp: 2, sp: 2.6, r: 0.45, dmg: 1, col: P.grape, cost: 2 }, brute: { hp: 9, sp: 1.5, r: 0.8, dmg: 2, col: P.coral, cost: 5 }, dart: { hp: 1, sp: 4.6, r: 0.35, dmg: 1, col: P.sun, cost: 3 } } as const;
  const spawnMon = (kind: keyof typeof TYPES, x?: number, z?: number) => { const t = TYPES[kind], a = ctx.rand() * 6.283, d = Math.min(1, tm / 150); const o = new THREE.Group(), b = V === 'pumpkin-field' && kind === 'imp' ? ball(t.r, 0xf08a2a, 1) : kind === 'dart' ? cone(t.r, t.r * 2.4, t.col, 5) : ball(t.r, t.col, 1); b.position.y = t.r; o.add(b); for (const s of [-1, 1]) { const e = ball(t.r * 0.18, P.ink, 0); e.position.set(s * t.r * 0.35, t.r * 1.2, -t.r * 0.8); o.add(e); } scene.add(o);
    mons.push({ o, x: x ?? hx * 0 + Math.cos(a) * (R + 3), z: z ?? Math.sin(a) * (R + 3), hp: t.hp * (rev ? 1 : 1 + d * 2.2), sp: t.sp * (1 + d * 0.35), r: t.r, dmg: t.dmg, hitT: 0 }); };
  const hurtHero = (n: number) => { if (inv > 0 || over) return; hp -= n; dealt += n; inv = rev ? 0.25 : 1; ctx.sfx('hit'); if (!rev) { ctx.buzz(60); stage.shake(0.3, 0.2); } fx.burst(hx, 1, hz, P.coral, 6); };
  const kill = (m: Mon) => { scene.remove(m.o); mons.splice(mons.indexOf(m), 1); fx.burst(m.x, 0.5, m.z, P.grape, 5, 3); ctx.sfx('pop'); if (!rev) { kills++; ctx.addScore(1); const g = ball(0.16, mat(P.mint, { emissive: P.mint }), 0); g.position.set(m.x, 0.25, m.z); scene.add(g); gems.push({ o: g, x: m.x, z: m.z }); } };
  const hit = (m: Mon, d: number) => { m.hp -= d; m.hitT = 0.1; if (m.hp <= 0) kill(m); };
  const setBlades = (n: number) => { while (blades.length < n) { const b = box(0.9, 0.12, 0.3, P.sun, 0.05); scene.add(b); blades.push(b); } };
  const choose = (w: string) => { weapon = w; if (w === 'blades') setBlades(2); ctx.toast(w === 'gun' ? 'Blaster' : w === 'blades' ? 'Spinning blades' : 'Shock wave'); };
  const btn = oneW && !ctx.attract ? ctx.buttons([{ id: 'gun', label: 'Blaster' }, { id: 'blades', label: 'Blades' }, { id: 'wave', label: 'Shock wave' }], (id) => { if (!weapon) { choose(id); for (const k of ['gun', 'blades', 'wave']) btn!.set(k, { disabled: true, active: k === id }); } }) : null;
  const rbtn = rev && !ctx.attract ? ctx.buttons([{ id: 'imp', label: 'Imp', sub: '2' }, { id: 'dart', label: 'Dart', sub: '3' }, { id: 'brute', label: 'Brute', sub: '5' }], (id) => send(id as keyof typeof TYPES)) : null;
  const send = (k: keyof typeof TYPES) => { if (energy < TYPES[k].cost || over) return; energy -= TYPES[k].cost; const a = ctx.rand() * 6.283; spawnMon(k, Math.cos(a) * (R - 0.5), Math.sin(a) * (R - 0.5)); ctx.sfx('blip'); };
  if (oneW && ctx.attract) choose(['gun', 'blades', 'wave'][Math.floor(ctx.rand() * 3)]);
  const pt = new THREE.Vector3();
  const auto = () => { // steering used by the bot and by the computer hero
    let ax = 0, az = 0; for (const m of mons) { const dx = hx - m.x, dz = hz - m.z, d = Math.hypot(dx, dz); if (d < 5) { const w = (5 - d) / (d + 0.01); ax += dx * w + -dz * w * 0.6; az += dz * w + dx * w * 0.6; } }
    const cx = well ? 0 : 0, lim = tinyA ? zone - 1.2 : well ? 3.5 : R - 2.5, dc = Math.hypot(hx - cx, hz); if (dc > lim) { ax -= (hx / dc) * (dc - lim + 1) * 3; az -= (hz / dc) * (dc - lim + 1) * 3; }
    if (!rev) { const g = gems.find((q) => Math.hypot(q.x - hx, q.z - hz) < 4); if (g && Math.hypot(ax, az) < 1.5) { ax += g.x - hx; az += g.z - hz; } }
    const l = Math.hypot(ax, az); mvx = l > 0.15 ? ax / l : 0; mvz = l > 0.15 ? az / l : 0; };
  return {
    update(dt) {
      fx.update(dt); if (over) return; tm += dt; inv -= dt; const inp = ctx.input;
      if (oneW && !weapon) { ctx.info('Pick a weapon'); if (useBot) choose(['gun', 'blades', 'wave'][Math.floor(ctx.rand() * 3)]); view(); return; }
      if (rev) auto(); else if (!useBot) { mvx = inp.axisX(); mvz = -inp.axisY(); if (!mvx && !mvz && inp.down && inp.ground(0, pt)) { const dx = pt.x - hx, dz = pt.z - hz, l = Math.hypot(dx, dz); if (l > 0.3) { mvx = dx / l; mvz = dz / l; } } }
      const sp = rev ? 3.4 : 4.6; hx = clamp(hx + mvx * sp * dt, -R, R); hz = clamp(hz + mvz * sp * dt, -R, R); hero.position.set(hx, 0, hz); if (mvx || mvz) { hero.rotation.y = Math.atan2(-mvx, -mvz); hero.step(tm * 12); } hero.visible = inv <= 0 || Math.floor(tm * 16) % 2 === 0;
      // spawning
      if (rev) { energy = Math.min(10, energy + dt * (1.6 + tm / 40)); if (rbtn) for (const k of ['imp', 'dart', 'brute'] as const) rbtn.set(k, { disabled: energy < TYPES[k].cost }); }
      else { spawnT -= dt; if (spawnT <= 0) { const d = Math.min(1, tm / 150); spawnT = Math.max(0.22, 1.1 - d * 0.85); const r = ctx.rand(); spawnMon(tm < 15 ? 'imp' : r < 0.12 + d * 0.1 ? 'brute' : r < 0.3 + d * 0.15 ? 'dart' : 'imp'); } }
      if (tinyA) { zone = Math.max(3, R - tm * 0.045); ring.scale.set(zone, zone, 1); if (Math.hypot(hx, hz) > zone) hurtHero(1); }
      // weapons
      const near = mons.reduce<Mon | null>((b, m) => (!b || Math.hypot(m.x - hx, m.z - hz) < Math.hypot(b.x - hx, b.z - hz) ? m : b), null);
      const power = rev ? 1 + tm / 70 : lvl; fireT -= dt;
      if (weapon === 'gun' && fireT <= 0 && near && Math.hypot(near.x - hx, near.z - hz) < 9) { fireT = rev ? 0.5 : Math.max(0.16, 0.55 - power * 0.045); const n = rev ? 1 : 1 + Math.floor(lvl / 4); for (let k = 0; k < n; k++) { const a = Math.atan2(near.z - hz, near.x - hx) + (k - (n - 1) / 2) * 0.22, o = ball(0.14, mat(P.sun, { emissive: P.sun }), 0); o.position.set(hx, 0.7, hz); scene.add(o); shots.push({ o, x: hx, z: hz, vx: Math.cos(a) * 13, vz: Math.sin(a) * 13, life: 0.9, dmg: 1 + (oneW ? lvl * 0.5 : lvl * 0.2) }); } ctx.sfx('shoot'); }
      if (weapon === 'blades') { setBlades(Math.min(6, 2 + Math.floor(lvl / 2))); const rad = 1.7 + lvl * 0.12; blades.forEach((b, i) => { const a = tm * 3.4 + (i / blades.length) * 6.283, bx = hx + Math.cos(a) * rad, bz = hz + Math.sin(a) * rad; b.position.set(bx, 0.6, bz); b.rotation.y = -a; for (const m of [...mons]) if (m.hitT <= 0 && Math.hypot(m.x - bx, m.z - bz) < m.r + 0.5) hit(m, 1.5 + lvl * 0.4); }); }
      if (weapon === 'wave' && fireT <= 0) { fireT = Math.max(0.9, 2 - lvl * 0.1); const rad = 3 + lvl * 0.25; const w = new THREE.Mesh(new THREE.TorusGeometry(1, 0.1, 5, 30), mat(P.sky, { emissive: P.sky })); w.rotation.x = Math.PI / 2; w.position.set(hx, 0.3, hz); scene.add(w); fx.to(w.scale, { x: rad, y: rad }, 0.25, undefined, () => scene.remove(w)); for (const m of [...mons]) if (Math.hypot(m.x - hx, m.z - hz) < rad + m.r) hit(m, 2 + lvl * 0.7); ctx.sfx('whoosh'); }
      for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; s.x += s.vx * dt; s.z += s.vz * dt; s.life -= dt; s.o.position.set(s.x, 0.7, s.z); const m = mons.find((q) => Math.hypot(q.x - s.x, q.z - s.z) < q.r + 0.2); if (m) hit(m, s.dmg); if (m || s.life <= 0) { scene.remove(s.o); shots.splice(i, 1); } }
      for (const m of [...mons]) { m.hitT -= dt; const tx = well ? 0 : hx, tz = well ? 0 : hz, dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz) || 1; m.x += (dx / d) * m.sp * dt; m.z += (dz / d) * m.sp * dt; m.o.position.set(m.x, Math.abs(Math.sin(tm * 8 + m.x)) * 0.15, m.z); m.o.rotation.y = Math.atan2(-dx, -dz); m.o.scale.setScalar(m.hitT > 0 ? 1.2 : 1);
        if (well && d < 1.4) { wellHp -= m.dmg; kill(m); ctx.sfx('hit'); stage.shake(0.2, 0.15); continue; }
        if (Math.hypot(hx - m.x, hz - m.z) < m.r + 0.4) { hurtHero(m.dmg); if (rev) kill(m); } }
      for (let i = gems.length - 1; i >= 0; i--) { const g = gems[i], d = Math.hypot(g.x - hx, g.z - hz); if (d < 2.2) { g.x += ((hx - g.x) / d) * 9 * dt; g.z += ((hz - g.z) / d) * 9 * dt; g.o.position.set(g.x, 0.25, g.z); } if (d < 0.5) { scene.remove(g.o); gems.splice(i, 1); xp++; if (xp >= 3 + lvl * 2) { xp = 0; lvl++; ctx.toast(`Level ${lvl}`); ctx.sfx('coin', 1.2); } } }
      const left = Math.max(0, Math.ceil(LIMIT - tm)), clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      if (rev) { ctx.setScore(dealt * 10); ctx.info(`Hero ${Math.max(0, hp)}  ·  Energy ${Math.floor(energy)}  ·  ${clock}`); waveT += dt;
        if (hp <= 0) { over = true; ctx.addScore(left * 5); ctx.sfx('win'); ctx.end({ won: true, note: `The hero fell with ${left} seconds to spare.` }); } else if (left <= 0) { over = true; ctx.end({ won: false, note: `The hero survived with ${hp} health.` }); } return view(); }
      ctx.info(well ? `Well ${Math.max(0, wellHp)}  ·  ${clock}` : `Health ${Math.max(0, hp)}  ·  Lv ${lvl}  ·  ${clock}`);
      if (hp <= 0 || wellHp <= 0) { over = true; ctx.sfx('lose'); ctx.end({ note: well && wellHp <= 0 ? `The well fell after ${Math.floor(tm)} seconds.` : `You lasted ${Math.floor(tm)} seconds.` }); }
      else if (left <= 0) { over = true; ctx.addScore(100); ctx.sfx('win'); ctx.end({ won: true, note: `You survived all three minutes with ${kills} monsters beaten.` }); }
      view();
    },
    bot() { useBot = true; if (rev) { if (ctx.rand() < 0.08) { const k = (['imp', 'dart', 'brute'] as const)[Math.floor(ctx.rand() * 3)]; send(k); } return; } auto(); if (!ctx.attract && tm > 60 && Math.sin(tm * 0.9) > 0.6) { mvx = 0; mvz = 0; } },
  };
  function view() { stage.setView({ target: [hx * 0.75, 0, hz * 0.75 + 0.5], dir: [0, 1, 0.6], width: 11, height: 16 }); stage.shadowArea(14, hx * 0.75, 0, hz * 0.75); }
}
