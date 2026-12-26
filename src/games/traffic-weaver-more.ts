import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx } from '../engine/kit';

// Traffic Weaver, four more ways. Four lanes, swipe to change lane.
//  near-miss      points only for passing right beside a car
//  wrong-way      everything is coming straight at you
//  ambulance-run  reach the hospital in time: a bump costs speed, not the run
//  police-chase   a patrol car copies your lane changes half a second late: dodge late so it hits the traffic
const LX = [-2.4, -0.8, 0.8, 2.4];
export default function create(ctx: Ctx): Game {
  const { scene } = ctx, V = ctx.variant, near = V === 'near-miss', wrong = V === 'wrong-way', amb = V === 'ambulance-run', cops = V === 'police-chase', fx = new Fx(scene); scene.add(slab(200, 400, amb ? 0x7cc672 : 0x6fbf73, -0.1)); const road = slab(7, 400, P.road, 0); scene.add(road);
  const dashes = new THREE.Group(); for (let k = 0; k < 3; k++) for (let j = 0; j < 22; j++) { const d = box(0.1, 0.02, 1.2, P.cream, 0); d.castShadow = false; d.position.set(-1.6 + k * 1.6, 0.02, -60 + j * 4); dashes.add(d); } scene.add(dashes);
  const car = (color: number, light = 0) => { const g = new THREE.Group(), b = box(1.1, 0.5, 2, color, 0.15), t = box(0.9, 0.4, 1, 0xdfe8f5, 0.12); b.position.y = 0.4; t.position.set(0, 0.8, 0.1); g.add(b, t); if (light) { const l = box(0.5, 0.16, 0.25, light, 0.05); l.position.set(0, 1.08, 0.1); g.add(l); } scene.add(g); return g; };
  const hero = car(amb ? P.white : P.sun, amb ? P.coral : 0); interface T { lane: number; z: number; v: number; m: THREE.Group; scored: boolean } let traffic: T[] = []; const copM = cops ? car(0x30364f, P.sky) : null;
  let lane = 1, hx = LX[1], speed = amb ? 14 : 16, dist = 0, clock = near ? 60 : amb ? 70 : 999, lives = wrong || amb ? 1 : 3, over = false, useBot = false, spawnD = 0, combo = 0, safe = 0, copLane = 1, copX = LX[1], copZ = 6, shaken = 0, botT = 0; const hist: { t: number; lane: number }[] = []; let time = 0; const GOAL = wrong ? 1500 : amb ? 1700 : 0;
  const end = (won: boolean, note: string) => { over = true; ctx.sfx(won ? 'win' : 'lose'); ctx.end({ won: won ? true : ctx.score > 0 ? undefined : false, note }); };
  const go = (d: number) => { const n = Math.max(0, Math.min(3, lane + d)); if (n !== lane && !over) { lane = n; ctx.sfx('whoosh', 1.3); hist.push({ t: time, lane }); } };
  const spawn = (z0 = -62) => { const free = Math.floor(ctx.rand() * 4), n = 1 + Math.floor(ctx.rand() * (wrong ? 1.6 : 2.4)), lanes = [0, 1, 2, 3].filter((l) => l !== free).sort(() => ctx.rand() - 0.5).slice(0, n); for (const l of lanes) { const m = car(ctx.colors[Math.floor(ctx.rand() * ctx.colors.length)]); if (wrong) m.rotation.y = Math.PI; traffic.push({ lane: l, z: z0 - ctx.rand() * 3, v: wrong ? -(6 + ctx.rand() * 3) : 6 + ctx.rand() * 4, m, scored: false }); } };
  spawn(-28); spawn(-45);
  return {
    update(dt) { fx.update(dt); time += dt; ctx.stage.setView({ target: [0, 0, -7], dir: [0, 1, 0.7], width: 9, height: 15 }); ctx.stage.shadowArea(14, 0, 0, -6); hx += (LX[lane] - hx) * Math.min(1, dt * 14); hero.position.set(hx, 0, 0); hero.rotation.y = (LX[lane] - hx) * -0.25; hero.visible = safe <= 0 || Math.floor(safe * 12) % 2 === 0; dashes.position.z = (dist % 4);
      for (const t of traffic) t.m.position.set(LX[t.lane], 0, t.z); if (copM) { copX += (LX[copLane] - copX) * Math.min(1, dt * 10); copM.position.set(copX, 0, copZ); }
      ctx.info(near ? `Combo x${Math.max(1, combo)}  ·  Lives ${Math.max(0, lives)}  ·  ${Math.ceil(clock)}s` : wrong ? `${Math.floor(dist)}/${GOAL} m` : amb ? `${Math.floor(dist)}/${GOAL} m  ·  ${Math.ceil(clock)}s` : `Shaken off ${shaken}/3  ·  Lives ${Math.max(0, lives)}`); if (over) return; safe -= dt;
      if (!useBot) { const s = ctx.input.swipe; if (s === 'left') go(-1); else if (s === 'right') go(1); else if (ctx.input.tap) go(ctx.input.x < 0 ? -1 : 1); }
      const top = amb ? 30 : wrong ? 13 + dist / 150 : 16 + Math.min(8, time / 8); speed += (top - speed) * Math.min(1, dt * (amb ? 0.35 : 1)); dist += speed * dt; if (!near && !cops) ctx.setScore(Math.floor(dist)); clock -= dt;
      spawnD -= speed * dt; if (spawnD <= 0) { spawnD = (wrong ? 11 : 13) + ctx.rand() * 6; spawn(); }
      for (const t of traffic) { t.z += (speed - t.v) * dt; if (!t.scored && t.z > 0.5) { t.scored = true; if (near) { if (Math.abs(t.lane - lane) === 1) { combo++; ctx.addScore(10 * Math.min(5, combo)); ctx.sfx('coin', 0.9 + Math.min(5, combo) * 0.1); fx.burst(hx, 0.8, 0, P.sun, 6); } } }
        if (safe <= 0 && t.lane === lane && Math.abs(t.z) < 1.9 && Math.abs(LX[t.lane] - hx) < 1) { ctx.sfx('hit'); ctx.buzz(80); ctx.stage.shake(0.35, 0.3); fx.burst(hx, 0.6, -1, P.coral, 12); t.z = 99; combo = 0; if (amb) { speed = 7; safe = 0.6; } else { lives--; safe = 1.2; if (lives <= 0) { end(false, near ? 'Three crashes.' : wrong ? `Head-on at ${Math.floor(dist)} m.` : 'Three crashes with the patrol still behind.'); return; } } }
        if (copM && t.lane === copLane && Math.abs(t.z - copZ) < 1.9 && t.z < 90) { t.z = 99; shaken++; ctx.addScore(200); ctx.sfx('pop', 0.7); ctx.stage.shake(0.3, 0.3); fx.burst(copX, 0.8, copZ, P.sky, 16); copZ = 26; if (shaken >= 3) { ctx.addScore(lives * 100); end(true, `All three patrol cars shaken off with ${lives} ${lives === 1 ? 'life' : 'lives'} left.`); return; } } }
      traffic = traffic.filter((t) => t.z < 14 || (scene.remove(t.m), false));
      if (copM) { copZ += (4.2 - copZ) * Math.min(1, dt * 0.6); while (hist.length && time - hist[0].t > 0.5) copLane = hist.shift()!.lane; if (time > 120) { end(false, 'The patrol kept up for two minutes.'); return; } }
      if (near && clock <= 0) { end(ctx.score >= 400, ctx.score >= 400 ? 'Beat the 400 target.' : '400 needed.'); return; } if (amb && clock <= 0) { end(false, `${Math.floor(GOAL - dist)} m short of the hospital.`); return; } if (GOAL && dist >= GOAL) { if (amb) ctx.addScore(Math.ceil(clock) * 20); end(true, amb ? `At the hospital with ${Math.ceil(clock)} seconds to spare.` : `${GOAL} metres against the flow.`); } },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; const ttc = (l: number) => { let best = 99; for (const t of traffic) if (t.lane === l && t.z < 1.5 && t.z > -70) { const rel = speed - t.v, c = (-t.z - 1.9) / rel; if (c < best) best = Math.max(0, c); } return best; }, here = ttc(lane), late = cops ? 0.34 : wrong ? 0.9 : 0.75 + (ctx.attract ? 0 : ctx.rand() * 0.2);
      if (here < late) { const opts = [lane - 1, lane + 1].filter((l) => l >= 0 && l <= 3).sort((a, b) => ttc(b) - ttc(a)); if (opts.length && ttc(opts[0]) > here) { go(opts[0] - lane); botT = 0.22; } } else if (near && here > 2) { const adj = [lane - 1, lane + 1].filter((l) => l >= 0 && l <= 3); if (!adj.some((l) => ttc(l) < 3)) { const far = [lane - 2, lane + 2].find((l) => l >= 0 && l <= 3 && ttc(l) < 3 && ttc(l) > 1); if (far !== undefined && ttc(lane + Math.sign(far - lane)) > 2) { go(Math.sign(far - lane)); botT = 0.3; } } } },
  };
}
