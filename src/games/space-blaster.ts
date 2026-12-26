import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, fit, loadModels, mat } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp, damp } from '../engine/rng';

// Space Blaster. Version "comet-patrol": clear each formation before it reaches you, and dodge the comets.
const HW = 5.6, TOP = -12, BOTTOM = 8.5, PLAYER_Z = 7;
interface Foe { o: THREE.Object3D; kind: 'drone' | 'sat' | 'rock'; hp: number; r: number; x: number; z: number; hx: number; hz: number; vx: number; vz: number; dive: number; spin: number; flash: number }
interface Shot { m: THREE.Mesh; x: number; z: number; vz: number; vx: number; mine: boolean }

export default async function create(ctx: Ctx): Promise<Game> {
  const { scene, stage } = ctx;
  const models = await loadModels(['survey-drone-7c71f9', 'comm-satellite-fdc2cd', 'small-asteroid-7fc86a', 'medium-asteroid-ba674f'] as const);
  // Star field well below the play plane.
  const sg = new THREE.BufferGeometry(), sp = new Float32Array(360 * 3);
  for (let i = 0; i < 360; i++) { sp[i * 3] = (ctx.rand() - 0.5) * 60; sp[i * 3 + 1] = -8 - ctx.rand() * 14; sp[i * 3 + 2] = (ctx.rand() - 0.5) * 80; }
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.16, sizeAttenuation: true })); scene.add(stars);

  const ship = new THREE.Group();
  const hull = cone(0.42, 1.5, P.cream, 6); hull.rotation.x = -Math.PI / 2;
  const wing = box(2, 0.14, 0.6, P.coral, 0.06); wing.position.z = 0.35;
  const fin = box(0.14, 0.5, 0.5, P.coral, 0.05); fin.position.set(0, 0.25, 0.45);
  const pit = ball(0.24, P.sky, 1); pit.position.set(0, 0.2, -0.05);
  const flame = cone(0.2, 0.7, mat(P.sun, { emissive: P.sun }), 5); flame.rotation.x = Math.PI / 2; flame.position.z = 1; flame.castShadow = false;
  ship.add(hull, wing, fin, pit, flame); ship.position.set(0, 0, PLAYER_Z); scene.add(ship);

  const foes: Foe[] = [], shots: Shot[] = [], sparks: { m: THREE.Mesh; v: THREE.Vector3; t: number }[] = [];
  const shotMat = mat(P.sun, { emissive: P.sun }), foeShotMat = mat(P.coral, { emissive: P.coral });
  let wave = 0, lives = 3, x = 0, fireT = 0, inv = 0, over = false, sway = 0, drop = 0, pause = 1.2, rockT = 2, botX = 0, useBot = false;
  const lifeText = () => ctx.info(`Wave ${wave} · ${'♥'.repeat(Math.max(0, lives))}`);

  const addFoe = (kind: Foe['kind'], px: number, pz: number, hx = px, hz = pz): Foe => {
    const id = kind === 'drone' ? 'survey-drone-7c71f9' : kind === 'sat' ? 'comm-satellite-fdc2cd' : ctx.rand() < 0.5 ? 'small-asteroid-7fc86a' : 'medium-asteroid-ba674f';
    const size = kind === 'drone' ? 1.4 : kind === 'sat' ? 2.2 : 0.9 + ctx.rand() * 0.9;
    const src = models[id as keyof typeof models];
    const o: THREE.Object3D = src ? fit(src.clone(true), size) : ball(size / 2, kind === 'rock' ? P.stone : ctx.colors[1], 0);
    if (src) o.children[0].position.y = -size * 0.2;
    o.position.set(px, 0, pz); scene.add(o);
    const f: Foe = { o, kind, hp: kind === 'drone' ? 1 : kind === 'sat' ? 6 + wave : 2, r: size * 0.5, x: px, z: pz, hx, hz, vx: kind === 'rock' ? (ctx.rand() - 0.5) * 2 : 0, vz: kind === 'rock' ? 4 + ctx.rand() * 3 + wave * 0.3 : 0, dive: 0, spin: (ctx.rand() - 0.5) * 3, flash: 0 };
    foes.push(f); return f;
  };
  const startWave = () => {
    wave++; sway = 0; drop = 0;
    const cols = Math.min(4 + Math.floor(wave / 2), 7), rows = Math.min(2 + Math.floor((wave + 1) / 3), 4);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) addFoe('drone', (c - (cols - 1) / 2) * 1.6, TOP - 3 - r * 1.4, (c - (cols - 1) / 2) * 1.6, -9.5 + r * 1.45);
    if (wave % 3 === 0) addFoe('sat', 0, TOP - 8, 0, -11.2);
    lifeText(); ctx.toast(`Wave ${wave}`);
  };
  const burst = (px: number, pz: number, color: number, n = 6) => {
    for (let i = 0; i < n; i++) { const m = ball(0.12, mat(color, { emissive: color }), 0); m.castShadow = false; m.position.set(px, 0, pz); scene.add(m);
      const a = ctx.rand() * 6.28, s = 3 + ctx.rand() * 5; sparks.push({ m, v: new THREE.Vector3(Math.cos(a) * s, (ctx.rand() - 0.3) * 4, Math.sin(a) * s), t: 0.45 }); }
  };
  const fire = (px: number, pz: number, mine: boolean, vx = 0) => {
    const m = box(0.14, 0.14, 0.6, mine ? shotMat : foeShotMat, 0.05); m.castShadow = false; m.position.set(px, 0, pz); scene.add(m);
    shots.push({ m, x: px, z: pz, vz: mine ? -24 : 7 + wave * 0.35, vx, mine });
  };
  const hurt = () => {
    if (inv > 0 || over) return;
    lives--; inv = 1.8; lifeText(); ctx.sfx('hit'); ctx.buzz(90); stage.shake(0.45, 0.3); burst(x, PLAYER_Z, P.coral, 10);
    if (lives <= 0) { over = true; ship.visible = false; ctx.end({ note: `You reached wave ${wave}.` }); }
  };

  stage.setView({ target: [0, 0, -1.6], dir: [0, 1, 0.42], width: HW * 2 + 0.8, height: 19.5 });
  stage.shadowArea(14, 0, 0, -2);
  const aim = new THREE.Vector3();

  return {
    update(dt) {
      for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.t -= dt; s.m.position.addScaledVector(s.v, dt); s.m.scale.setScalar(Math.max(0.01, s.t * 2.2)); if (s.t <= 0) { scene.remove(s.m); s.m.geometry.dispose(); sparks.splice(i, 1); } }
      const pos = (stars.geometry.attributes.position as THREE.BufferAttribute); for (let i = 0; i < pos.count; i++) { let z = pos.getZ(i) + dt * 5; if (z > 40) z -= 80; pos.setZ(i, z); } pos.needsUpdate = true;
      if (over) return;
      const inp = ctx.input, ax = inp.axisX();
      let want = x;
      if (useBot) want = botX; else if (ax) want = x + ax * 14 * dt * 4; else if (inp.down && inp.ground(0, aim)) want = aim.x;
      const nx = clamp(damp(x, clamp(want, -HW, HW), 16, dt), -HW, HW);
      ship.rotation.z = damp(ship.rotation.z, clamp((x - nx) * 6, -0.6, 0.6), 10, dt); x = nx; ship.position.x = x;
      inv = Math.max(0, inv - dt); ship.visible = inv <= 0 || Math.floor(inv * 12) % 2 === 0;
      flame.scale.z = 0.8 + Math.sin(performance.now() / 40) * 0.25;
      if ((fireT -= dt) <= 0) { fire(x, PLAYER_Z - 0.9, true); fireT = 0.2; ctx.sfx('shoot', 0.95 + ctx.rand() * 0.1); }

      if (pause > 0) { pause -= dt; if (pause <= 0 && !foes.some((f) => f.kind !== 'rock')) startWave(); }
      sway += dt * (0.7 + wave * 0.05); drop += dt * (0.16 + wave * 0.035);
      if ((rockT -= dt) <= 0 && wave > 0) { addFoe('rock', (ctx.rand() - 0.5) * HW * 2, TOP - 2); rockT = Math.max(0.9, 3.4 - wave * 0.22) * (0.6 + ctx.rand() * 0.8); }
      const drones = foes.filter((f) => f.kind === 'drone');
      if (drones.length && ctx.rand() < dt * (0.35 + wave * 0.12)) { const d = drones[Math.floor(ctx.rand() * drones.length)]; if (d.z > TOP) { fire(d.x, d.z + 0.6, false); } }
      if (wave >= 2 && drones.length && ctx.rand() < dt * 0.12 * Math.min(wave, 6)) { const d = drones[Math.floor(ctx.rand() * drones.length)]; if (!d.dive) d.dive = 0.001; }
      for (let i = foes.length - 1; i >= 0; i--) {
        const f = foes[i];
        if (f.kind === 'rock') { f.x += f.vx * dt; f.z += f.vz * dt; f.o.rotation.x += f.spin * dt; f.o.rotation.y += f.spin * 0.7 * dt; }
        else if (f.dive > 0) { f.dive += dt; f.z += (7 + wave * 0.4) * dt; f.x = damp(f.x, x, 1.6, dt); f.o.rotation.y += dt * 8; }
        else {
          const tx = f.hx + Math.sin(sway) * (HW - 4.6 > 0 ? HW - 4.4 : 1.1), tz = f.hz + (f.kind === 'drone' ? drop : 0);
          f.x = damp(f.x, tx, 5, dt); f.z = damp(f.z, tz, 3, dt);
          if (f.kind === 'sat') { f.o.rotation.y += dt * 0.8; if (ctx.rand() < dt * 0.9) fire(f.x, f.z + 1, false, (x - f.x) * 0.5); }
          else f.o.rotation.y = Math.sin(sway * 2 + f.hx) * 0.3;
        }
        f.o.position.set(f.x, 0, f.z);
        if (f.flash > 0) { f.flash -= dt; f.o.scale.setScalar(1 + f.flash * 1.2); }
        if (Math.hypot(f.x - x, f.z - PLAYER_Z) < f.r + 0.55) { hurt(); if (f.kind !== 'sat') { burst(f.x, f.z, P.sun); scene.remove(f.o); foes.splice(i, 1); continue; } }
        if (f.z > BOTTOM + 2 || Math.abs(f.x) > HW + 4) {
          if (f.kind === 'drone' && !f.dive) { hurt(); }
          if (f.kind === 'drone' && f.dive) { f.z = TOP - 2; f.dive = 0; continue; }
          scene.remove(f.o); foes.splice(i, 1);
        }
      }
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i]; s.z += s.vz * dt; s.x += s.vx * dt; s.m.position.set(s.x, 0, s.z);
        let gone = s.z < TOP - 4 || s.z > BOTTOM + 2;
        if (s.mine) { for (let j = foes.length - 1; j >= 0 && !gone; j--) { const f = foes[j];
          if (Math.abs(f.x - s.x) < f.r + 0.1 && Math.abs(f.z - s.z) < f.r + 0.3) { gone = true; f.hp--; f.flash = 0.12;
            if (f.hp <= 0) { ctx.addScore(f.kind === 'drone' ? 10 : f.kind === 'sat' ? 60 : 5); burst(f.x, f.z, f.kind === 'rock' ? P.stone : P.sun, f.kind === 'sat' ? 14 : 6); ctx.sfx('pop', f.kind === 'rock' ? 0.7 : 1.1); scene.remove(f.o); foes.splice(j, 1);
              if (!foes.some((g) => g.kind !== 'rock') && pause <= 0) { ctx.addScore(50 * wave); pause = 1.6; ctx.sfx('coin'); } } else ctx.sfx('blip'); } } }
        else if (Math.abs(s.x - x) < 0.5 && Math.abs(s.z - PLAYER_Z) < 0.6) { gone = true; hurt(); }
        if (gone) { scene.remove(s.m); s.m.geometry.dispose(); shots.splice(i, 1); }
      }
    },
    bot() {
      useBot = true;
      // Dodge anything about to arrive, otherwise line up under the lowest target.
      const sloppy = ctx.attract ? 1 : 0.62;
      let danger = 0, push = 0;
      const threat = (tx: number, tz: number, r: number, speed: number) => {
        const eta = (PLAYER_Z - tz) / Math.max(1, speed);
        if (eta < -0.1 || eta > 0.9 * sloppy) return; const dx = x - tx;
        if (Math.abs(dx) < r + 0.9) { danger++; push += (dx >= 0 ? 1 : -1) * (r + 1.3 - Math.abs(dx)); }
      };
      for (const s of shots) if (!s.mine) threat(s.x + s.vx * 0.3, s.z, 0.3, s.vz);
      for (const f of foes) if (f.kind === 'rock' || f.dive) threat(f.x, f.z, f.r, f.kind === 'rock' ? f.vz : 8);
      if (danger) { botX = clamp(x + push * 2.2, -HW, HW); if (Math.abs(botX) >= HW - 0.01) botX = x - Math.sign(push) * 3; return; }
      let best: Foe | null = null;
      for (const f of foes) if (f.z > TOP && (!best || f.z > best.z)) best = f;
      botX = best ? best.x : 0;
    },
  };
}
