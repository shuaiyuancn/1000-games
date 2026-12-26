import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';
import { Fx } from '../engine/kit';

// Tank Duel. Small walled arenas seen from above. Drag to drive; a quick tap fires at that spot.
//  bank-shot-tanks   shells bounce twice, so fire round corners
//  mine-field-tanks  no gun: lay mines and lead the enemy over them
//  capture-tanks     bring the enemy flag home as often as you can in two minutes
//  fog-tanks         enemies show only up close, by muzzle flash and by their tracks
//  tank-squad        every order moves three tanks at once
interface Tank { o: THREE.Group; tur: THREE.Object3D; x: number; z: number; a: number; hp: number; team: 0 | 1; cd: number; tx: number; tz: number; think: number; home: [number, number]; trail: number }
interface Shell { o: THREE.Mesh; x: number; z: number; vx: number; vz: number; n: number; team: 0 | 1; life: number }
interface Mine { o: THREE.Mesh; x: number; z: number; team: 0 | 1; arm: number }
const AW = 6.5, AD = 9;
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, bank = V === 'bank-shot-tanks', minesV = V === 'mine-field-tanks', cap = V === 'capture-tanks', fog = V === 'fog-tanks', squad = V === 'tank-squad';
  const fx = new Fx(scene); scene.add(slab(AW * 2 + 6, AD * 2 + 6, fog ? 0x3a3f55 : cap ? 0x86cf7c : P.sand, 0));
  const walls: { x: number; z: number; w: number; d: number }[] = [];
  const wall = (x: number, z: number, w: number, d: number, show = true) => { walls.push({ x, z, w, d }); if (show) { const m = box(w, 0.9, d, fog ? P.slate : P.wood, 0.08); m.position.set(x, 0.45, z); scene.add(m); } };
  wall(0, -AD - 0.5, AW * 2 + 2, 1); wall(0, AD + 0.5, AW * 2 + 2, 1); wall(-AW - 0.5, 0, 1, AD * 2 + 2); wall(AW + 0.5, 0, 1, AD * 2 + 2);
  for (const [x, z, w, d] of bank ? [[-3, -3, 4, 0.8], [3, 3, 4, 0.8], [0, 0, 0.8, 3]] : cap ? [[-3.2, 0, 3, 0.8], [3.2, 0, 3, 0.8], [0, -4.5, 3, 0.8], [0, 4.5, 3, 0.8]] : minesV ? [[-3, -2, 0.8, 3], [3, 2, 0.8, 3]] : [[-3.4, -3, 2.6, 0.8], [3.4, 3, 2.6, 0.8], [2.5, -3.5, 0.8, 2.6], [-2.5, 3.5, 0.8, 2.6]]) wall(x, z, w, d);
  const blocked = (x: number, z: number, r: number) => walls.some((w) => Math.abs(x - w.x) < w.w / 2 + r && Math.abs(z - w.z) < w.d / 2 + r);
  const los = (ax: number, az: number, bx: number, bz: number) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4); for (let i = 1; i < n; i++) if (blocked(ax + (bx - ax) * i / n, az + (bz - az) * i / n, 0.05)) return false; return true; };
  const tanks: Tank[] = [], shells: Shell[] = [], mines: Mine[] = [], tracks: { o: THREE.Mesh; t: number }[] = [];
  const mkTank = (team: 0 | 1, x: number, z: number, hp: number) => { const o = new THREE.Group(), col = team ? P.coral : ctx.colors[1], hull = box(0.95, 0.4, 1.2, col, 0.12), tur = new THREE.Group(), dome = cyl(0.3, 0.36, 0.3, col - 0x101010, 8), gun = box(0.14, 0.14, 0.8, P.ink, 0.04); hull.position.y = 0.3; dome.position.y = 0.65; gun.position.set(0, 0.65, -0.55); tur.add(dome, gun); for (const s of [-1, 1]) { const tr = box(0.2, 0.3, 1.3, P.ink, 0.06); tr.position.set(s * 0.52, 0.18, 0); o.add(tr); } o.add(hull, tur); scene.add(o);
    const t: Tank = { o, tur, x, z, a: team ? Math.PI : 0, hp, team, cd: 1 + ctx.rand(), tx: x, tz: z, think: 0, home: [x, z], trail: 0 }; tanks.push(t); return t; };
  const mine0 = squad ? [mkTank(0, -1.6, AD - 2, 2), mkTank(0, 0, AD - 1.4, 2), mkTank(0, 1.6, AD - 2, 2)] : [mkTank(0, 0, AD - 1.5, minesV ? 3 : 3)];
  const me = mine0[0]; let wave = 0, over = false, tm = 0, useBot = false, tapFire: [number, number] | null = null, laying = false, timeLeft = 120, caps = 0, carrying = false, layCd = 0, botT = 0;
  const flag = cap ? (() => { const g = new THREE.Group(), p = cyl(0.05, 0.05, 1.6, P.ink, 5), f = box(0.6, 0.4, 0.05, P.coral, 0.02); p.position.y = 0.8; f.position.set(0.32, 1.35, 0); g.add(p, f); scene.add(g); return g; })() : null;
  const fogDisc = fog ? (() => { const m = new THREE.Mesh(new THREE.RingGeometry(3.6, 40, 40), new THREE.MeshBasicMaterial({ color: 0x14121f, transparent: true, opacity: 0.93, depthTest: false })); m.rotation.x = -Math.PI / 2; m.position.y = 1.4; m.renderOrder = 5; scene.add(m); return m; })() : null;
  const nextWave = () => { wave++; const n = cap ? 3 : Math.min(1 + wave, 5); for (let i = 0; i < n; i++) { let x = 0, z = 0; for (let k = 0; k < 30; k++) { x = (ctx.rand() - 0.5) * AW * 1.7; z = -AD + 1.2 + ctx.rand() * (cap ? 5 : 6); if (!blocked(x, z, 0.8)) break; } mkTank(1, x, z, minesV ? 1 : 1 + Math.floor(wave / 4)); }
    if (minesV) for (let i = 0; i < 3 + wave; i++) { const x = (ctx.rand() - 0.5) * AW * 1.8, z = (ctx.rand() - 0.5) * AD * 1.3; if (Math.hypot(x - me.x, z - me.z) > 3 && !blocked(x, z, 0.4)) addMine(x, z, 1); }
    if (wave > 1) ctx.toast(`Wave ${wave}`); };
  const addMine = (x: number, z: number, team: 0 | 1) => { const o = cyl(0.3, 0.36, 0.14, team ? P.coral : P.sky, 8); o.position.set(x, 0.07, z); scene.add(o); mines.push({ o, x, z, team, arm: team ? 0 : 0.35 }); };
  const fire = (t: Tank, ang: number) => { if (t.cd > 0) return; t.cd = t.team ? 2.2 - Math.min(0.9, wave * 0.1) : 0.7; const o = ball(0.13, mat(t.team ? P.coral : P.white, { emissive: t.team ? P.coral : 0xffffff }), 0); scene.add(o); shells.push({ o, x: t.x + Math.sin(ang) * 0.8, z: t.z + Math.cos(ang) * 0.8, vx: Math.sin(ang) * (t.team ? 6 : 9), vz: Math.cos(ang) * (t.team ? 6 : 9), n: bank ? 2 : 0, team: t.team, life: 4 }); t.tur.rotation.y = ang - t.a + Math.PI; ctx.sfx('shoot'); if (fog && t.team) fx.burst(t.x, 1.6, t.z, P.sun, 5, 2); };
  const dmg = (t: Tank, n = 1) => { t.hp -= n; fx.burst(t.x, 0.6, t.z, P.sun, 8); ctx.sfx('hit'); if (!t.team) { ctx.buzz(60); stage.shake(0.3, 0.2); }
    if (cap && !t.team) { t.hp = 3; t.x = t.home[0]; t.z = t.home[1]; carrying = false; ctx.toast('Back to base'); return; }
    if (t.hp <= 0) { scene.remove(t.o); tanks.splice(tanks.indexOf(t), 1); if (t.team) { ctx.addScore(cap ? 0 : 100); if (cap) fx.after(4, () => { if (!over) mkTank(1, t.home[0], t.home[1], 1); }); } } };
  const drive = (t: Tank, tx: number, tz: number, sp: number, dt: number) => { const dx = tx - t.x, dz = tz - t.z, d = Math.hypot(dx, dz); if (d < 0.25) return; const want = Math.atan2(dx, dz); let da = want - t.a; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283; t.a += clamp(da, -5 * dt, 5 * dt); const st = Math.min(sp * dt, d) * (Math.abs(da) < 1.2 ? 1 : 0.3), nx = t.x + Math.sin(t.a) * st, nz = t.z + Math.cos(t.a) * st; if (!blocked(nx, t.z, 0.55)) t.x = nx; if (!blocked(t.x, nz, 0.55)) t.z = nz;
    if (fog && t.team) { t.trail += st; if (t.trail > 0.8) { t.trail = 0; const m = box(0.7, 0.03, 0.25, 0x8088a8, 0.01); m.position.set(t.x, 1.45, t.z); m.rotation.y = t.a; (m.material as THREE.MeshStandardMaterial).depthTest = false; m.renderOrder = 6; scene.add(m); tracks.push({ o: m, t: 5 }); } } };
  nextWave();
  const pt = new THREE.Vector3(); let downT = 0;
  return {
    update(dt) {
      fx.update(dt); if (over) return; tm += dt; layCd -= dt; const inp = ctx.input, foes = tanks.filter((t) => t.team === 1), mineT = tanks.filter((t) => t.team === 0);
      if (!useBot) { const ax = inp.axisX(), ay = inp.axisY(); if (inp.down) downT += dt; if (ax || ay) { for (const t of mineT) { t.tx = t.x + ax * 2 + (t.home[0] - me.home[0]) * 0; t.tz = t.z - ay * 2; } } else if (inp.down && downT > 0.18 && inp.ground(0, pt)) mineT.forEach((t) => { t.tx = pt.x + (squad ? t.home[0] : 0); t.tz = pt.z + (squad ? t.home[1] - (AD - 2) : 0); }); else if (!inp.down && !squad) mineT.forEach((t) => { t.tx = t.x; t.tz = t.z; });
        if (inp.tap && inp.ground(0, pt)) { if (minesV) laying = true; else tapFire = [pt.x, pt.z]; } if (inp.hit('Space')) { if (minesV) laying = true; else { const f = foes[0]; if (f) tapFire = [f.x, f.z]; } } if (!inp.down) downT = 0; }
      for (const t of mineT) { drive(t, clamp(t.tx, -AW + 0.6, AW - 0.6), clamp(t.tz, -AD + 0.6, AD - 0.6), 3.6, dt); t.cd -= dt;
        if (!minesV) { if (tapFire && t === mineT[0]) { fire(t, Math.atan2(tapFire[0] - t.x, tapFire[1] - t.z)); } else { const f = foes.filter((q) => los(t.x, t.z, q.x, q.z) && (!fog || Math.hypot(q.x - t.x, q.z - t.z) < 3.8)).sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z))[0]; if (f && Math.hypot(f.x - t.x, f.z - t.z) < 8) fire(t, Math.atan2(f.x - t.x, f.z - t.z)); } } }
      tapFire = null;
      if (minesV && laying && layCd <= 0 && mines.filter((m) => !m.team).length < 4) { addMine(me.x, me.z, 0); layCd = 0.8; ctx.sfx('blip'); } laying = false;
      for (const t of foes) { t.cd -= dt; t.think -= dt; const tgt = mineT.sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z))[0]; if (!tgt) break;
        if (t.think <= 0) { t.think = 0.8 + ctx.rand(); if (minesV) { t.tx = tgt.x; t.tz = tgt.z; } else if (cap) { t.tx = t.home[0] + (ctx.rand() - 0.5) * 5; t.tz = t.home[1] + (ctx.rand() - 0.5) * 4; } else { t.tx = clamp(tgt.x + (ctx.rand() - 0.5) * 9, -AW + 1, AW - 1); t.tz = clamp(tgt.z - 3 - ctx.rand() * 5, -AD + 1, AD - 1); } }
        drive(t, t.tx, t.tz, minesV ? 1.9 + wave * 0.12 : 1.8, dt);
        if (minesV) { if (Math.hypot(tgt.x - t.x, tgt.z - t.z) < 1.05) { dmg(tgt); dmg(t, 9); } } else if (t.cd <= 0 && los(t.x, t.z, tgt.x, tgt.z) && Math.hypot(tgt.x - t.x, tgt.z - t.z) < 9) fire(t, Math.atan2(tgt.x - t.x, tgt.z - t.z) + (ctx.rand() - 0.5) * 0.3); }
      for (let i = shells.length - 1; i >= 0; i--) { const s = shells[i]; s.life -= dt; let dead = s.life <= 0; const nx = s.x + s.vx * dt, nz = s.z + s.vz * dt;
        if (blocked(nx, nz, 0.1)) { if (s.n > 0) { s.n--; if (blocked(nx, s.z, 0.1)) s.vx = -s.vx; else s.vz = -s.vz; ctx.sfx('blip', 1.4); } else dead = true; } else { s.x = nx; s.z = nz; }
        const hit = tanks.find((t) => t.team !== s.team && Math.hypot(t.x - s.x, t.z - s.z) < 0.65); if (hit) { dmg(hit); dead = true; }
        s.o.position.set(s.x, 0.65, s.z); if (dead) { scene.remove(s.o); shells.splice(i, 1); } }
      for (let i = mines.length - 1; i >= 0; i--) { const m = mines[i]; m.arm -= dt; if (m.arm > 0) continue; const t = tanks.find((q) => q.team !== m.team && Math.hypot(q.x - m.x, q.z - m.z) < 0.75); if (t) { dmg(t, m.team ? 1 : 9); scene.remove(m.o); mines.splice(i, 1); fx.burst(m.x, 0.3, m.z, P.coral, 10); } }
      for (let i = tracks.length - 1; i >= 0; i--) { const k = tracks[i]; k.t -= dt; if (k.t <= 0) { scene.remove(k.o); tracks.splice(i, 1); } }
      for (const t of tanks) { t.o.position.set(t.x, 0, t.z); t.o.rotation.y = t.a + Math.PI; }
      if (fogDisc && mineT[0]) fogDisc.position.set(mineT[0].x, 1.4, mineT[0].z);
      if (cap && flag) { const fhome: [number, number] = [0, -AD + 1.2]; if (!carrying && Math.hypot(me.x - fhome[0], me.z - fhome[1]) < 1) { carrying = true; ctx.sfx('coin'); ctx.toast('Flag taken: bring it home'); } if (carrying && Math.hypot(me.x - me.home[0], me.z - me.home[1]) < 1) { carrying = false; caps++; ctx.addScore(1); ctx.sfx('win'); ctx.toast('Captured'); }
        flag.position.set(carrying ? me.x : fhome[0], carrying ? 0.6 : 0, carrying ? me.z : fhome[1]); timeLeft -= dt; ctx.info(`${Math.max(0, Math.ceil(timeLeft))} s`); if (timeLeft <= 0) { over = true; ctx.end({ won: caps > 0, note: `You captured the flag ${caps} ${caps === 1 ? 'time' : 'times'}.` }); } }
      else { ctx.info(squad ? `Wave ${wave}  ·  Tanks ${mineT.length}` : `Wave ${wave}  ·  Armour ${Math.max(0, me.hp)}`);
        if (!mineT.length) { over = true; ctx.sfx('lose'); ctx.end({ note: `You were stopped on wave ${wave}.` }); }
        else if (!foes.length) { if (wave >= 8) { over = true; ctx.addScore(500); ctx.sfx('win'); ctx.end({ won: true, note: 'All eight waves cleared.' }); } else { for (const m of mines.splice(0)) scene.remove(m.o); nextWave(); } } }
      stage.setView({ target: [0, 0, 0.3], dir: [0, 1, 0.42], width: AW * 2 + 1.6, height: AD * 2 + 5 }); stage.shadowArea(AD + 3, 0, 0, 0);
    },
    bot(dt) {
      useBot = true; botT -= dt; const foes = tanks.filter((t) => t.team === 1), mineT = tanks.filter((t) => t.team === 0), lead = mineT[0]; if (!lead) return;
      const near = foes.sort((a, b) => Math.hypot(a.x - lead.x, a.z - lead.z) - Math.hypot(b.x - lead.x, b.z - lead.z))[0];
      if (cap) { const goal: [number, number] = carrying ? lead.home : [0, -AD + 1.2], side = lead.x > 0 ? 1 : -1; const far = Math.abs(lead.z - goal[1]) > 1.2; lead.tx = far ? side * 5.7 : goal[0]; lead.tz = far && Math.abs(lead.x) < 5.2 ? lead.z : goal[1]; return; }
      if (!near) return;
      if (minesV) { laying = true; const dx = lead.x - near.x, dz = lead.z - near.z, d = Math.hypot(dx, dz) || 1; if (botT <= 0) { botT = 0.5; const a = Math.atan2(dx, dz) + (d < 3.5 ? 0.9 : 2.2) * (Math.sin(tm * 0.3) > 0 ? 1 : -1); lead.tx = clamp(lead.x + Math.sin(a) * 3, -AW + 1, AW - 1); lead.tz = clamp(lead.z + Math.cos(a) * 3, -AD + 1, AD - 1); const em = mines.find((m) => m.team && Math.hypot(m.x - lead.tx, m.z - lead.tz) < 1.3); if (em) { lead.tx += 1.6; lead.tz -= 1.6; } } return; }
      if (botT <= 0) { botT = 0.9; const a = ctx.rand() * 6.283, r = 3.5 + ctx.rand() * 2.5; for (const t of mineT) { t.tx = clamp(near.x + Math.sin(a) * r + (t.home[0]), -AW + 1, AW - 1); t.tz = clamp(near.z + Math.cos(a) * r + 1.5, -AD + 1, AD - 1); }
        if ((bank || fog) && ctx.rand() < 0.7) tapFire = [near.x + (ctx.rand() - 0.5) * (fog ? 1.5 : 0.5), near.z + (ctx.rand() - 0.5) * (fog ? 1.5 : 0.5)]; }
    },
  };
}
