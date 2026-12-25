import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';
import { Fx } from '../engine/kit';

// Bowling. Drag back from the ball and let go to roll it: the pull sets the line and the pace.
//  ten-pin-lodge  ten frames with real strike and spare scoring
//  spare-lab      ten awkward leaves, one ball each
//  obstacle-lane  bumpers and a sliding gate stand in the way
//  giant-bowl     the ball grows as it rolls: steer it through every cluster
//  curling-rink   slide a stone to the button, and hold to sweep it further
interface Disc { o: THREE.Object3D; x: number; z: number; vx: number; vz: number; r: number; m: number; pin: boolean; down: boolean; fixed?: boolean }
const W = 1.7, Z0 = 7.5, PZ = -6.5;
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, ten = V === 'ten-pin-lodge', spare = V === 'spare-lab', obst = V === 'obstacle-lane', giant = V === 'giant-bowl', curl = V === 'curling-rink';
  const fx = new Fx(scene), LEN = giant ? 44 : 0, farZ = giant ? -LEN : PZ - 2;
  scene.add(slab(40, 120, curl ? 0x9ad3f5 : P.slate, -0.05)); const lane = slab(W * 2, Z0 - farZ + 2, curl ? 0xeaf6ff : 0xe2b979, 0); lane.position.z = (Z0 + farZ) / 2; scene.add(lane);
  if (!curl) for (const s of [-1, 1]) { const g = box(0.35, 0.1, Z0 - farZ + 2, P.ink, 0.03); g.position.set(s * (W + 0.2), -0.02, (Z0 + farZ) / 2); scene.add(g); }
  if (curl) for (const [r, c] of [[2, P.sky], [1.4, P.white], [0.8, P.coral], [0.3, P.white]] as [number, number][]) { const d = cyl(r, r, 0.02, c, 28); d.position.set(0, 0.01 + (2 - r) * 0.004, PZ); d.castShadow = false; scene.add(d); }
  const discs: Disc[] = []; let bl: Disc;
  const mkBall = () => { const o = curl ? (() => { const g = new THREE.Group(), s = cyl(0.36, 0.4, 0.22, P.stone, 14), h = box(0.3, 0.1, 0.1, P.coral, 0.04); s.position.y = 0.11; h.position.y = 0.3; g.add(s, h); return g; })() : ball(0.3, ctx.colors[1], 1); scene.add(o); const d: Disc = { o, x: 0, z: Z0, vx: 0, vz: 0, r: curl ? 0.4 : 0.3, m: 5, pin: false, down: false }; discs.push(d); return d; };
  const mkPin = (x: number, z: number) => { const g = new THREE.Group(), b = cyl(0.1, 0.15, 0.6, P.white, 8), n = cyl(0.11, 0.11, 0.1, P.coral, 8); b.position.y = 0.3; n.position.y = 0.48; g.add(b, n); scene.add(g); discs.push({ o: g, x, z, vx: 0, vz: 0, r: 0.16, m: 1, pin: true, down: false }); };
  const rack = (cx: number, cz: number, ids?: number[]) => { let k = 0; for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) { k++; if (!ids || ids.includes(k)) mkPin(cx + (i - row / 2) * 0.52, cz - row * 0.46); } };
  const clearPins = (all = true) => { for (let i = discs.length - 1; i >= 0; i--) if (discs[i].pin && (all || discs[i].down)) { scene.remove(discs[i].o); discs.splice(i, 1); } };
  const LEAVES = [[7, 10], [4, 6], [2, 4, 5], [3, 10], [1, 2, 4, 7], [6, 7, 10], [5, 7], [2, 8, 10], [4, 7, 9], [1, 3, 5, 8]];
  let frame = 0, roll = 0, over = false, rolling = false, aiming = false, ax = 0, ap = 0, tm = 0, useBot = false, botT = 0.8, settle = 0, standing0 = 10, hits = 0, sweep = false, steer = 0, stones = 8; const rolls: number[] = [];
  const bumpers: Disc[] = []; let gate: Disc | null = null;
  if (obst) { for (const [x, z] of [[-0.3, 2], [0.5, -0.5], [-0.2, -3]]) { const o = cyl(0.3, 0.3, 0.4, P.mint, 10); o.position.set(x, 0.2, z); scene.add(o); const d: Disc = { o, x, z, vx: 0, vz: 0, r: 0.3, m: 1e6, pin: false, down: false, fixed: true }; discs.push(d); bumpers.push(d); } const o = box(1.1, 0.4, 0.3, P.coral, 0.1); scene.add(o); gate = { o, x: 0, z: 4.2, vx: 0, vz: 0, r: 0.45, m: 1e6, pin: false, down: false, fixed: true }; discs.push(gate); }
  const setup = () => { clearPins(); if (giant) { for (let k = 0; k < 6; k++) { const cz = -3 - k * 6.5, cx = (ctx.rand() - 0.5) * 2; rack(cx, cz, k % 2 ? [1, 2, 3, 4, 5, 6] : undefined); } } else if (spare) rack(0, PZ, LEAVES[frame % LEAVES.length]); else if (!curl) rack(0, PZ); standing0 = discs.filter((d) => d.pin).length; };
  const resetBall = () => { if (bl) { scene.remove(bl.o); discs.splice(discs.indexOf(bl), 1); } bl = mkBall(); rolling = false; settle = 0; if (!giant) bl.r = curl ? 0.4 : 0.3; bl.o.scale.setScalar(1); };
  setup(); bl = mkBall();
  const dots = Array.from({ length: 7 }, () => { const d = ball(0.06, mat(P.white, { emissive: 0xffffff }), 0); d.castShadow = false; scene.add(d); return d; });
  const tenTotal = () => { let t = 0, i = 0; for (let f = 0; f < 10 && i < rolls.length; f++) { if (rolls[i] === 10) { t += 10 + (rolls[i + 1] ?? 0) + (rolls[i + 2] ?? 0); i++; } else if ((rolls[i] ?? 0) + (rolls[i + 1] ?? 0) === 10) { t += 10 + (rolls[i + 2] ?? 0); i += 2; } else { t += (rolls[i] ?? 0) + (rolls[i + 1] ?? 0); i += 2; } } return t; };
  const bowl = (dx: number, power: number) => { if (rolling || over) return; rolling = true; settle = 0; const sp = curl ? 3.5 + power * 5.5 : 7 + power * 9; bl.vx = dx * sp; bl.vz = -sp; ctx.sfx('whoosh'); };
  const finishRoll = () => { if (over) return; const downNow = discs.filter((d) => d.pin && d.down).length, left = discs.filter((d) => d.pin && !d.down).length;
    if (curl) { const d = Math.hypot(bl.x, bl.z - PZ), pts = d < 0.35 ? 5 : d < 0.85 ? 3 : d < 1.45 ? 2 : d < 2.05 ? 1 : 0; ctx.addScore(pts); ctx.toast(pts === 5 ? 'On the button!' : pts ? `+${pts}` : 'Outside the house'); ctx.sfx(pts ? 'coin' : 'thud'); stones--; const old = bl; fx.after(0.8, () => { scene.remove(old.o); }); discs.splice(discs.indexOf(bl), 1); bl = mkBall(); rolling = false; if (stones <= 0) { over = true; fx.after(0.8, () => ctx.end({ won: ctx.score >= 16, note: `Eight stones scored ${ctx.score} points.` })); } return; }
    if (ten) { const got = standing0 - left - (roll === 1 ? rolls[rolls.length - 1] ?? 0 : 0), first = roll === 0; rolls.push(first ? standing0 - left : got); ctx.setScore(tenTotal()); const strike = first && left === 0;
      if (strike) { ctx.toast('Strike!'); ctx.sfx('win'); } else if (!first && left === 0) { ctx.toast('Spare'); ctx.sfx('coin'); }
      if (frame === 9) { const n = rolls.length - idx9; if (n === 1 && strike) { setup(); } else if (n === 2 && (rolls[idx9] === 10 || rolls[idx9] + rolls[idx9 + 1] === 10)) { if (left === 0) setup(); else clearPins(false); } else if (n >= 2) { over = true; fx.after(0.8, () => ctx.end({ won: tenTotal() >= 100, note: `Ten frames: ${tenTotal()} points.` })); return; } else clearPins(false); roll = n; }
      else if (strike || !first) { frame++; roll = 0; if (frame === 9) idx9 = rolls.length; setup(); } else { roll = 1; clearPins(false); } }
    else if (spare) { const ok = left === 0; if (ok) { hits++; ctx.addScore(10); ctx.sfx('coin'); ctx.toast('Cleared'); } else ctx.toast(`${left} left standing`); frame++; if (frame >= 10) { over = true; fx.after(0.8, () => ctx.end({ won: hits >= 5, note: `${hits} of 10 leaves cleared.` })); return; } setup(); }
    else { ctx.addScore(downNow - counted); counted = downNow; if (giant || roll === 1 || left === 0) { if (left === 0) { ctx.addScore(giant ? 20 : 5); ctx.toast(giant ? 'Every pin!' : 'All down +5'); ctx.sfx('win'); } frame++; roll = 0; counted = 0; if (frame >= 5) { over = true; fx.after(0.8, () => ctx.end({ note: `Five rounds: ${ctx.score} points.` })); return; } setup(); } else { roll = 1; clearPins(false); counted = 0; } }
    resetBall(); };
  let idx9 = 0, counted = 0;
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input;
      if (gate) { gate.x = Math.sin(tm * 1.4) * 1.1; gate.o.position.set(gate.x, 0.2, gate.z); }
      if (!rolling && !over && !useBot) { const kx = inp.axisX(); if (kx) bl.x = clamp(bl.x + kx * 2 * dt, -W + 0.4, W - 0.4); if (inp.down) { const dx = inp.startX - inp.x, dy = inp.startY - inp.y; if (dy > 0.05) { aiming = true; ax = clamp(dx / Math.max(0.25, dy) * 0.5, -0.35, 0.35); ap = clamp((dy - 0.05) * 1.6, 0, 1); } else aiming = false; } if (inp.justUp && aiming) { bowl(ax, ap); aiming = false; } if (inp.hit('Space')) bowl(0, 0.6); }
      if (rolling && !useBot) { sweep = inp.down || inp.keys.has('Space'); steer = inp.axisX() || (inp.down ? clamp(inp.x * 2, -1, 1) : 0); }
      dots.forEach((d, i) => { d.visible = aiming && !rolling; if (d.visible) d.position.set(bl.x + ax * (i + 1) * 0.9, 0.1, bl.z - (i + 1) * 0.9); });
      if (rolling) { for (let k = 0; k < 3; k++) { const h = dt / 3;
          if (giant) { bl.vx += steer * 9 * h; bl.vx *= 1 - 1.5 * h; bl.r = Math.min(1.1, 0.3 + (Z0 - bl.z) * 0.02); bl.m = 5 + (bl.r - 0.3) * 30; bl.o.scale.setScalar(bl.r / 0.3); bl.vz = Math.min(bl.vz, -7); }
          for (const d of discs) { if (d.fixed) continue; d.x += d.vx * h; d.z += d.vz * h; const f = d.pin ? 2.2 : curl ? (sweep ? 0.55 : 1.05) : 0.12, sp = Math.hypot(d.vx, d.vz); if (sp > 0) { const ns = Math.max(0, sp - f * (d.pin ? sp + 1 : 1) * h); d.vx *= ns / sp; d.vz *= ns / sp; } if (d.pin && Math.abs(d.x) > W + 0.3) d.down = true; if (curl && Math.abs(d.x) > W - d.r) { d.x = Math.sign(d.x) * (W - d.r); d.vx = -d.vx * 0.5; } }
          for (let i = 0; i < discs.length; i++) for (let j = i + 1; j < discs.length; j++) { const a = discs[i], c = discs[j]; if (a.fixed && c.fixed) continue; const dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz), min = a.r + c.r; if (d < min && d > 0) { const nx = dx / d, nz = dz / d, rv = (c.vx - a.vx) * nx + (c.vz - a.vz) * nz; if (rv < 0) { const imp = -(1.6) * rv / (1 / a.m + 1 / c.m); a.vx -= imp / a.m * nx; a.vz -= imp / a.m * nz; c.vx += imp / c.m * nx; c.vz += imp / c.m * nz; if (a.pin && !a.down) { a.down = true; ctx.sfx('thud', 1.2); } if (c.pin && !c.down) { c.down = true; ctx.sfx('thud', 1.2); } if (a.fixed || c.fixed) ctx.sfx('blip'); } const push = (min - d) / 2; if (!a.fixed) { a.x -= nx * push; a.z -= nz * push; } if (!c.fixed) { c.x += nx * push; c.z += nz * push; } } } }
        const gutter = !curl && Math.abs(bl.x) > W + 0.1, gone = bl.z < farZ - 1.5 || gutter && bl.z < farZ + 1 || (curl && bl.z < PZ - 4), still = Math.hypot(bl.vx, bl.vz) < 0.15 && discs.every((d) => !d.pin || Math.hypot(d.vx, d.vz) < 0.2);
        if (gutter && !giant) { bl.vx = 0; bl.x = Math.sign(bl.x) * (W + 0.2); } if (giant && gutter) { bl.x = Math.sign(bl.x) * (W + 0.1); bl.vx = -bl.vx * 0.5; }
        if (gone || still) settle += dt; if (settle > (curl ? 0.5 : 0.9)) finishRoll(); }
      for (const d of discs) { d.o.position.x = d.x; d.o.position.z = d.z; if (d.pin) d.o.rotation.z = d.down ? Math.PI / 2 : 0; if (d === bl && !curl) { d.o.position.y = d.r; d.o.rotation.x += d.vz * dt / d.r; } }
      ctx.info(ten ? `Frame ${Math.min(frame + 1, 10)}  ·  Ball ${roll + 1}` : spare ? `Leave ${Math.min(frame + 1, 10)}/10` : curl ? `Stones ${stones}${rolling ? '  ·  Hold to sweep' : ''}` : `Round ${Math.min(frame + 1, 5)}/5${giant ? '' : `  ·  Ball ${roll + 1}`}`);
      const cz = giant && rolling ? bl.z - 4 : 0.6;
      stage.setView({ target: [0, 0, cz], dir: [0, 1, 0.55], width: W * 2 + 2.6, height: Z0 - PZ + 4.5, fov: 40 }); stage.shadowArea(12, 0, 0, cz);
    },
    bot(dt) {
      useBot = true; if (over) return;
      if (rolling) { if (giant) { const nx = discs.filter((d) => d.pin && !d.down && d.z < bl.z - 0.5).sort((a, b) => b.z - a.z)[0]; steer = nx ? clamp((nx.x - bl.x) * 2, -1, 1) : 0; } if (curl) { const stop = bl.z - (bl.vz * bl.vz) / (2 * 1.05); sweep = stop > PZ + 0.2; } return; }
      botT -= dt; aiming = true; if (botT > 0) return; botT = 0.9; const pins = discs.filter((d) => d.pin && !d.down), err = (ctx.rand() - 0.5) * (ctx.attract ? 0.02 : 0.07);
      if (curl) { const d = Z0 - PZ, v = Math.sqrt(2 * 0.95 * d) + (ctx.rand() - 0.5) * (ctx.attract ? 0.2 : 0.9); bl.x = (ctx.rand() - 0.5) * 0.6; bowl(-bl.x / d + err * 0.3, (v - 3.5) / 5.5); aiming = false; return; }
      const tx = pins.length ? pins.reduce((a, p) => a + p.x, 0) / pins.length + (pins.length > 6 ? 0.14 : 0) : 0, tz = pins.length ? Math.max(...pins.map((p) => p.z)) : PZ; bl.x = clamp(tx * 0.5, -1.2, 1.2); if (obst) { if (gate && gate.x < 0.3) { botT = 0.1; return; } bl.x = -1.25; bowl(0.035 + err * 0.3, 0.7); aiming = false; return; }
      bowl((tx - bl.x) / (Z0 - tz) + err, 0.55 + ctx.rand() * 0.3); aiming = false;
    },
  };
}
