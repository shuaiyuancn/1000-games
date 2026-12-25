import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, cyl, mat } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx } from '../engine/kit';
import { damp } from '../engine/rng';

// Helix Drop. "spiral-fall": turn the tower so the ball drops through the gaps. Red ledges end the run.
const SEG = 12, GAP = 3.2, R = 2.4, BALL_R = 2.0;
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene);
  const tower = new THREE.Group(); scene.add(tower);
  const wedge = (() => { const s = new THREE.Shape(), a = (Math.PI * 2) / SEG; s.absarc(0, 0, R, 0, a, false); s.absarc(0, 0, 0.7, a, 0, true);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.36, bevelEnabled: false, curveSegments: 3 }); g.rotateX(Math.PI / 2); g.userData.shared = true; return g; })();
  const rings: { y: number; kinds: number[]; g: THREE.Group }[] = []; // 0 gap, 1 safe, 2 red
  let made = 0;
  const addRing = () => {
    const n = made++, y = -n * GAP, kinds = new Array(SEG).fill(1), g = new THREE.Group();
    const gs = Math.floor(ctx.rand() * SEG), gw = n === 0 ? 3 : 2 + (ctx.rand() < 0.4 ? 1 : 0); for (let i = 0; i < gw; i++) kinds[(gs + i) % SEG] = 0;
    if (n > 0) { const reds = Math.min(1 + Math.floor(n / 6), 5); for (let i = 0; i < reds; i++) { const k = Math.floor(ctx.rand() * SEG); if (kinds[k] === 1 && kinds[(k + 1) % SEG] !== 0 || kinds[k] === 1 && ctx.rand() < 0.5) kinds[k] = 2; } }
    kinds.forEach((k, i) => { if (!k) return; const m = new THREE.Mesh(wedge, mat(k === 2 ? P.coral : n % 2 ? P.cream : 0xf4e2bd)); m.rotation.y = -(i * Math.PI * 2) / SEG; m.castShadow = m.receiveShadow = true; g.add(m); });
    g.position.y = y; tower.add(g); rings.push({ y, kinds, g });
  };
  const pole = cyl(0.7, 0.7, 4000, P.slate, 12); pole.position.y = -1990; tower.add(pole);
  for (let i = 0; i < 9; i++) addRing();
  const b = ball(0.3, P.sun, 2); scene.add(b);
  let by = 2, vy = 0, rot = Math.PI / 2 + 0.5, passed = 0, streak = 0, over = false, camY = 0, lastX = 0, botRot: number | null = null, botRing: unknown = null;
  const view = () => stage.setView({ target: [0, camY - 2.6, 0], dir: [0, 0.55, 1], width: 6.6, height: 11 });
  view(); ctx.info('Find the gaps');
  // The ball sits toward the camera at +z. Which wedge is under it depends on how far the tower has turned.
  const under = (ring: { kinds: number[] }) => { const local = ((Math.PI / 2 + rot) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2); return ring.kinds[Math.floor(local / ((Math.PI * 2) / SEG)) % SEG]; };
  return {
    update(dt) {
      fx.update(dt); if (over) return;
      const inp = ctx.input;
      if (botRot !== null) rot = damp(rot, botRot, 9, dt); else { if (inp.justDown) lastX = inp.x; if (inp.down) { rot += (inp.x - lastX) * 3.4 * Math.max(1, stage.aspect); lastX = inp.x; } rot += inp.axisX() * dt * 3.2; }
      tower.rotation.y = rot;
      vy -= 26 * dt; const prev = by; by += vy * dt;
      for (const r of rings) { const top = r.y + 0.3;
        if (vy < 0 && prev >= top && by < top) { const k = under(r);
          if (k === 0) { passed++; streak++; ctx.addScore(streak); ctx.sfx('pop', 0.8 + Math.min(streak, 10) * 0.08); if (streak >= 3) ctx.toast(`${streak} in a row`); r.kinds.fill(0); fx.to(r.g.scale, { x: 1.6, y: 0.01, z: 1.6 }, 0.25, undefined, () => tower.remove(r.g)); }
          else if (k === 2 && streak < 3) { over = true; b.scale.set(1.4, 0.3, 1.4); by = top; ctx.sfx('hit'); ctx.buzz(100); stage.shake(0.4, 0.3); ctx.end({ note: `You fell ${passed} floors.` }); }
          else { if (streak >= 3) { fx.burst(0, top, BALL_R, P.sun, 10); r.kinds.fill(0); tower.remove(r.g); ctx.sfx('hit'); passed++; ctx.addScore(2); } else { by = top; vy = 8.5; ctx.sfx('tap', 0.8); b.scale.set(1.3, 0.7, 1.3); } streak = 0; } } }
      b.position.set(0, by + 0.3, BALL_R - 0.5); b.scale.x = b.scale.z = damp(b.scale.x, 1, 10, dt); b.scale.y = damp(b.scale.y, 1, 10, dt);
      while (rings.length && rings[0].y > by + 8) rings.shift(); while (made * GAP < -by + 30) addRing();
      const want = Math.min(camY, by); if (want !== camY) { camY = damp(camY, want, 8, dt); view(); stage.shadowArea(8, 0, camY, 0); }
    },
    bot() {
      const next = rings.find((r) => r.y + 0.3 < by && r.kinds.some((k) => k === 0)); if (!next) return;
      // Turn the tower so the middle of the nearest gap sits under the ball.
      const a = (Math.PI * 2) / SEG; let bestD = 1e9, target = rot;
      next.kinds.forEach((k, i) => { if (k !== 0 || (next.kinds[(i + 1) % SEG] !== 0 && next.kinds[(i + SEG - 1) % SEG] !== 0 && next.kinds.filter((x) => !x).length > 1)) return;
        let want = (i + 0.5) * a - Math.PI / 2, d = want - rot; d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; if (Math.abs(d) < Math.abs(bestD)) { bestD = d; target = rot + d; } });
      if (next !== botRing) { botRing = next; botRot = target + (ctx.attract ? 0 : (ctx.rand() - 0.5) * 0.62); }
    },
  };
}
