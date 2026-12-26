import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx } from '../engine/kit';

// Sky Jumper, four more ways. You bounce by yourself.
//  crumble-climb  every platform breaks after one bounce
//  spring-climb   no steering in the air: where you point when you land sets the next leap
//  lava-climb     the lava below keeps rising, faster and faster
//  cargo-climb    carry an egg: long drops and birds crack it
const HALF = 4.2, G = 30, JUMP = 14.5;
export default function create(ctx: Ctx): Game {
  const { scene } = ctx, V = ctx.variant, crumble = V === 'crumble-climb', spring = V === 'spring-climb', lava = V === 'lava-climb', cargo = V === 'cargo-climb', fx = new Fx(scene), GOAL = lava ? 200 : crumble ? 150 : 120; const back = slab(60, 60, lava ? 0x2a1f2e : 0x000000, 0); back.visible = false; scene.add(back);
  interface Pl { x: number; y: number; w: number; vx: number; m: THREE.Mesh; on: boolean; used: boolean } const plats: Pl[] = []; let topY = 0;
  const addP = (x: number, y: number, w = 1.7) => { const mv = !spring && y > 20 && ctx.rand() < 0.25, m = box(w, 0.35, 1.2, crumble ? 0xd9c7a3 : mv ? P.sky : y >= GOAL ? P.sun : P.mint, 0.12); m.position.set(x, y - 0.18, 0); scene.add(m); plats.push({ x, y, w, vx: mv ? (ctx.rand() < 0.5 ? -1 : 1) * (1 + ctx.rand()) : 0, m, on: true, used: false }); topY = y; };
  addP(0, 0, 3); const grow = (to: number) => { while (topY < to) { const y = topY + 2 + ctx.rand() * (spring ? 0.8 : 1.1), last = plats[plats.length - 1], x = Math.max(-HALF + 1, Math.min(HALF - 1, last.x + (ctx.rand() * 2 - 1) * (spring ? 3.4 : 3.8))); if (y >= GOAL) { addP(0, GOAL, 5); break; } addP(x, y); if (crumble && ctx.rand() < 0.5) addP(Math.max(-HALF + 1, Math.min(HALF - 1, -x + (ctx.rand() - 0.5) * 2)), y + (ctx.rand() - 0.5) * 0.6); } };
  const hero = new THREE.Group(), hb = ball(0.42, P.sun, 1), beak = cone(0.12, 0.25, P.coral, 4), egg = ball(0.26, P.white, 1); hb.position.y = 0.42; beak.rotation.z = -Math.PI / 2; beak.position.set(0.42, 0.45, 0); egg.scale.y = 1.25; egg.position.y = 1.05; egg.visible = cargo; hero.add(hb, beak, egg); scene.add(hero);
  const lavaM = box(40, 30, 3, 0xff5a3c, 0); lavaM.visible = lava; lavaM.castShadow = false; scene.add(lavaM); interface Bd { x: number; y: number; vx: number; m: THREE.Group } const birds: Bd[] = []; let nextBird = 14;
  let x = 0, y = 0.01, vx = 0, vy = JUMP, camY = 0, best = 0, lavaY = -9, cracks = 0, aim = 0, over = false, useBot = false, botX = 0, lastP: Pl = plats[0], safe = 0, peak = 0;
  const end = (won: boolean, note: string) => { over = true; ctx.sfx(won ? 'win' : 'lose'); ctx.end({ won: won ? true : ctx.score > 0 ? undefined : false, note }); };
  const crack = (why: string) => { if (safe > 0) return; safe = 1; cracks++; ctx.sfx('hit'); ctx.buzz(60); ctx.stage.shake(0.25, 0.25); fx.burst(x, y + 1, 0, P.white, 8); ctx.toast(cracks >= 3 ? 'The egg broke' : `Crack ${cracks} of 3: ${why}`); if (cracks >= 3) { egg.visible = false; end(false, `The egg broke at ${Math.floor(best)} m.`); } };
  return {
    update(dt) { fx.update(dt); grow(camY + 22); camY += (Math.max(camY, y - 1) - camY) * Math.min(1, dt * 6); ctx.stage.setView({ target: [0, camY + 3.2, 0], dir: [0, 0.04, 1], width: HALF * 2 + 1.4, height: 15.5 }); ctx.stage.shadowArea(12, 0, camY + 3, 0); hero.position.set(x, y, 0); hero.scale.x = vx < -0.5 ? -1 : 1; lavaM.position.set(0, lavaY - 15, 0);
      for (const p of plats) { if (p.vx) { p.x += p.vx * dt; if (Math.abs(p.x) > HALF - 0.9) p.vx = -p.vx; p.m.position.x = p.x; } } for (const b of birds) { b.x += b.vx * dt; b.m.position.set(b.x, b.y + Math.sin(b.x) * 0.3, 0); }
      ctx.info(lava ? `${Math.floor(best)}/${GOAL} m  ·  Lava ${Math.max(0, y - lavaY).toFixed(0)} m below` : cargo ? `${Math.floor(best)}/${GOAL} m  ·  Cracks ${cracks}/3` : `${Math.floor(best)}/${GOAL} m`); if (over) return; safe -= dt;
      const i = ctx.input; let want = botX; if (!useBot) { if (i.down) { const w = i.wall(0); if (w) aim = w.x; } aim += i.axisX() * 9 * dt; aim = Math.max(-HALF, Math.min(HALF, aim)); want = aim; } if (!spring) vx = Math.max(-11, Math.min(11, (want - x) * 9));
      vy -= G * dt; const py = y; x += vx * dt; y += vy * dt; if (x > HALF) { x = HALF; vx = spring ? -vx : 0; } if (x < -HALF) { x = -HALF; vx = spring ? -vx : 0; } peak = Math.max(peak, y);
      if (vy < 0) for (const p of plats) if (p.on && py >= p.y && y < p.y && Math.abs(p.x - x) < p.w / 2 + 0.35) { y = p.y; if (cargo && peak - p.y > 6.2) crack('that drop was too long'); peak = y; vy = JUMP; lastP = p; ctx.sfx('blip', 1 + Math.min(1, y / 200)); if (spring) { const t = 0.9; vx = Math.max(-9, Math.min(9, (want - x) / t)); } if (crumble && p.y > 0 && p.y < GOAL) { p.on = false; fx.burst(p.x, p.y, 0, 0xd9c7a3, 10); scene.remove(p.m); } if (p.y >= GOAL) { ctx.setScore(GOAL + (cargo ? (3 - cracks) * 50 : 0)); end(true, cargo ? `Egg delivered with ${cracks} cracks.` : `Top reached at ${GOAL} metres.`); return; } break; }
      if (y > best) { best = y; ctx.setScore(Math.floor(best)); } if (lava) { lavaY += (1.3 + best / 70) * dt; lavaY = Math.max(lavaY, camY - 11); if (y < lavaY + 0.2) { end(false, `The lava caught you at ${Math.floor(best)} m.`); return; } }
      if (cargo) { if (best > nextBird) { nextBird += 13 + ctx.rand() * 6; const dir = ctx.rand() < 0.5 ? -1 : 1, g = new THREE.Group(), b = box(0.7, 0.3, 0.3, 0x3a3f55, 0.1), wg = box(0.3, 0.06, 1.1, 0x555b78, 0.02); g.add(b, wg); scene.add(g); birds.push({ x: -dir * 7, y: camY + 7 + ctx.rand() * 3, vx: dir * (2.4 + ctx.rand() * 1.5), m: g }); } for (const b of birds) if (Math.hypot(b.x - x, b.y - (y + 0.8)) < 0.8) crack('a bird hit it'); }
      if (y < camY - 5.5) end(false, `Fell at ${Math.floor(best)} m.`); for (let k = plats.length - 1; k >= 0; k--) if (plats[k].y < camY - 9) { scene.remove(plats[k].m); plats.splice(k, 1); } },
    bot() { useBot = true; if (over) return; const cand = plats.filter((p) => p.on && p.y > lastP.y + 0.4 && p.y - lastP.y < 3.3).sort((a, b) => Math.abs(a.x - lastP.x) - Math.abs(b.x - lastP.x))[0] ?? (lastP.on ? lastP : plats.filter((p) => p.on && p.y < y).sort((a, b) => b.y - a.y)[0]); if (!cand) return; const n = ctx.attract ? 0 : (ctx.rand() - 0.5) * 0.5; let tx = cand.x + cand.vx * 0.4 + n; if (cargo) { const b = birds.find((q) => Math.abs(q.y - (y + 0.8)) < 1.4 && Math.abs(q.x - x) < 2.2); if (b && vy > 0) tx = x + Math.sign(x - b.x || 1) * 1.5; } botX = spring ? x + (tx - x) : tx; if (spring) { const dy = cand.y - lastP.y, disc = JUMP * JUMP - 2 * G * dy, t = disc > 0 ? (JUMP + Math.sqrt(disc)) / G : 0.9; botX = x + ((cand.x - x) / t) * 0.9; } },
  };
}
