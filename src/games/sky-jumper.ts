import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, cone, fit, loadModels } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp, damp } from '../engine/rng';

// Sky Jumper. Version "cloud-climb": climb as high as you can; fall off the bottom and the run ends.
const HALF = 4.4, G = 30, JUMP = 14.5;
interface Plat { g: THREE.Group; x: number; y: number; w: number; vx: number; spring: boolean; squash: number }

export default async function create(ctx: Ctx): Promise<Game> {
  const { scene, stage } = ctx;
  const models = await loadModels(['towering-cloud-2e00f1'] as const);
  // Far clouds drift behind the climb for depth.
  const back: THREE.Object3D[] = [];
  for (let i = 0; i < 7; i++) {
    const src = models['towering-cloud-2e00f1'];
    const o = src ? fit(src.clone(true), 3 + ctx.rand() * 3.5) : ball(2, P.white);
    o.traverse((m) => { (m as THREE.Mesh).castShadow = false; });
    o.position.set((ctx.rand() - 0.5) * 30, i * 9 - 6, -20 - ctx.rand() * 14); scene.add(o); back.push(o);
  }
  // The jumper: a round chick made in code.
  const hero = new THREE.Group();
  const body = ball(0.5, P.sun, 1); const beak = cone(0.14, 0.3, P.coral, 5); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.02, 0.52);
  const tuft = cone(0.12, 0.3, P.coral, 4); tuft.position.y = 0.55;
  hero.add(body, beak, tuft);
  for (const s of [-1, 1]) { const eye = ball(0.085, P.ink, 0); eye.position.set(s * 0.2, 0.16, 0.42); const wing = ball(0.2, 0xf0a92e, 0); wing.scale.set(0.5, 1, 1.2); wing.position.set(s * 0.48, -0.05, 0); hero.add(eye, wing); }
  scene.add(hero);

  const plats: Plat[] = [];
  const makePlat = (x: number, y: number, w: number, spring: boolean, vx: number): Plat => {
    const g = new THREE.Group(), n = Math.max(3, Math.round(w / 0.55));
    for (let i = 0; i < n; i++) {
      const b = ball(0.36 + ((i * 7) % 3) * 0.05, spring ? P.mint : P.snow, 1);
      b.scale.y = 0.62; b.position.set(-w / 2 + (w * (i + 0.5)) / n, i % 2 ? 0.05 : -0.02, (i % 2 ? -1 : 1) * 0.12); g.add(b);
    }
    g.position.set(x, y - 0.25, 0); scene.add(g);
    const p = { g, x, y, w, vx, spring, squash: 0 }; plats.push(p); return p;
  };
  let topY = 0;
  const addNext = () => {
    const h = topY, gap = clamp(1.5 + h / 120 + ctx.rand() * 1.3, 1.5, 3.0);
    const w = clamp(2.1 - h / 300, 1.35, 2.1);
    const last = plats[plats.length - 1];
    const x = clamp(last.x + (ctx.rand() - 0.5) * 7, -HALF + w / 2, HALF - w / 2);
    topY += gap;
    makePlat(x, topY, w, ctx.rand() < 0.08, h > 45 && ctx.rand() < Math.min(0.35, h / 400) ? (ctx.rand() < 0.5 ? -1 : 1) * (1 + ctx.rand()) : 0);
  };
  makePlat(0, 0, 3, false, 0);
  while (topY < 24) addNext();

  let x = 0, y = 0.5, vy = JUMP, vx = 0, best = 0, camY = 2, over = false, face = 0, botJit = 0, botLast = -1;
  const view = () => stage.setView({ target: [0, camY + 3.2, 0], dir: [0, 0.12, 1], width: HALF * 2 + 0.6, height: 15 });
  view(); stage.shadowArea(12, 0, camY, 0);
  ctx.info('Keep climbing');
  const target = new THREE.Vector3();
  let botX = 0, useBot = false;

  return {
    update(dt) {
      if (over) { vy -= G * dt; y += vy * dt; hero.position.y = y; hero.rotation.z += dt * 6; return; }
      const inp = ctx.input, ax = inp.axisX();
      let want = vx;
      if (useBot) want = clamp((botX - x) * 9, -11, 11);
      else if (ax) want = ax * 9.5;
      else if (inp.down && inp.wall(0, target)) want = clamp((target.x - x) * 10, -13, 13);
      else want = 0;
      vx = damp(vx, want, 12, dt);
      x += vx * dt; if (x > HALF + 0.5) x -= HALF * 2 + 1; else if (x < -HALF - 0.5) x += HALF * 2 + 1;
      const prevY = y; vy -= G * dt; y += vy * dt;
      for (const p of plats) {
        if (p.vx) { p.x += p.vx * dt; if (Math.abs(p.x) > HALF - p.w / 2) p.vx *= -1; p.g.position.x = p.x; }
        if (p.squash > 0) { p.squash = Math.max(0, p.squash - dt * 4); p.g.scale.y = 1 - p.squash * 0.35; }
        if (vy < 0 && prevY - 0.5 >= p.y && y - 0.5 < p.y && Math.abs(x - p.x) < p.w / 2 + 0.3) {
          y = p.y + 0.5; vy = p.spring ? JUMP * 1.55 : JUMP; p.squash = 1;
          ctx.sfx(p.spring ? 'coin' : 'pop', 0.9 + ctx.rand() * 0.2); if (p.spring) ctx.toast('Boing!');
          botJit = (ctx.rand() - 0.5) * (ctx.attract ? 0.5 : 1.5) * (!ctx.attract && ctx.rand() < 0.06 ? 3 : 1);
        }
      }
      if (y > best) { best = y; ctx.setScore(best * 2); }
      while (topY < best + 24) addNext();
      while (plats.length && plats[0].y < camY - 12) { scene.remove(plats.shift()!.g); }
      const wantCam = Math.max(camY, y - 1);
      if (wantCam !== camY) { camY = damp(camY, wantCam, 6, dt); view(); stage.shadowArea(12, 0, camY, 0); }
      back.forEach((o, i) => { o.position.x += dt * (0.2 + i * 0.05); if (o.position.x > 20) o.position.x = -20; if (o.position.y < camY - 14) o.position.y += 60; });
      face = damp(face, clamp(vx * 0.09, -0.9, 0.9), 10, dt);
      const stretch = clamp(1 + vy * 0.012, 0.85, 1.2);
      hero.position.set(x, y, 0); hero.rotation.y = face; hero.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
      if (y < camY - 7.5) { over = true; ctx.sfx('lose'); ctx.buzz(80); ctx.end({ note: `You climbed ${Math.round(best * 2)} metres.` }); }
    },
    bot() {
      useBot = true;
      // Aim for the lowest cloud that is above the feet and within one jump.
      let pick: Plat | null = null;
      const feet = y - 0.5;
      for (const p of plats) if (p.y > feet + (vy > 0 ? 0.2 : -0.1) && (!pick || p.y < pick.y)) pick = p;
      if (vy < 0 && pick && pick.y > feet + 0.05) { // falling and the pick is above: fall back to the one below
        let below: Plat | null = null;
        for (const p of plats) if (p.y <= feet && (!below || p.y > below.y)) below = p;
        if (below) pick = below;
      }
      if (pick) { if (plats.indexOf(pick) !== botLast) botLast = plats.indexOf(pick); botX = pick.x + pick.vx * 0.25 + botJit * pick.w * 0.3; }
    },
  };
}
