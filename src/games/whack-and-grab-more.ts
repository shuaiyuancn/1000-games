import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { banner, Fx, Grid, label, setBanner, setLabel, shuffle } from '../engine/kit';

// Whack and Grab, four more ways.
//  pie-thief     slap the hands before they reach the pie
//  colour-whack  hit only the colour that is called
//  chain-whack   hit the numbered moles in order
//  tough-moles   helmets take up to three hits
const NAMES = ['RED', 'YELLOW', 'BLUE', 'GREEN'], HEX = ['#ff6b6b', '#ffd166', '#6ec6ff', '#7be0a0'];
export default function create(ctx: Ctx): Game {
  const { scene } = ctx, V = ctx.variant, pie = V === 'pie-thief', colV = V === 'colour-whack', chain = V === 'chain-whack', tough = V === 'tough-moles', fx = new Fx(scene), G = new Grid(3, 3, 2.3), TINT = [P.coral, P.sun, P.sky, P.mint]; scene.add(slab(60, 60, pie ? 0x8a5a3c : 0x5a8f4e, -0.1));
  let clock = chain ? 60 : 45, lives = 3, over = false, useBot = false, spawnT = 0.6, botT = 0.5, called = 0, callT = 0, round = 0, next = 1, need = 0, slices = 8, gap = 0.5;
  interface M { g: THREE.Group; body: THREE.Mesh; lab: THREE.Mesh; hats: THREE.Mesh[]; up: number; on: boolean; t: number; kind: number; hp: number; max: number } const moles: M[] = [];
  if (!pie) for (let i = 0; i < 9; i++) { const x = G.x(i % 3), z = G.z(Math.floor(i / 3)), hole = cyl(0.9, 0.9, 0.06, 0x3a2a1e, 20); hole.position.set(x, 0.03, z); hole.castShadow = false; scene.add(hole); const g = new THREE.Group(), body = cyl(0.55, 0.68, 1.1, 0x9b6b4a, 14), nose = ball(0.14, P.coral, 0), lab = label('', 0.9, '#ffffff'); body.position.y = 0.55; body.material = (body.material as THREE.Material).clone(); nose.position.set(0, 0.75, 0.6); lab.position.y = 1.12; lab.visible = chain; g.add(body, nose, lab); const hats = [0, 1].map((k) => { const h = cyl(0.5 - k * 0.1, 0.6 - k * 0.1, 0.22, k ? P.sun : 0x9aa3b5, 12); h.position.y = 1.22 + k * 0.22; h.visible = false; g.add(h); return h; }); g.position.set(x, -1.3, z); scene.add(g); moles.push({ g, body, lab, hats, up: 0, on: false, t: 0, kind: 0, hp: 1, max: 1 }); }
  const call = banner(' ', 1, '#ffffff'); call.position.set(0, 0.6, G.z(0) - 2.2); call.rotation.x = -0.7; call.visible = colV; scene.add(call); const pieM = cyl(1.2, 1.3, 0.45, P.sun, 16); pieM.position.y = 0.22; pieM.visible = pie; scene.add(pieM); interface Hd { m: THREE.Mesh; a: number; r: number; sp: number } let hands: Hd[] = [];
  const end = (won: boolean, note: string) => { over = true; ctx.sfx(won ? 'win' : 'lose'); ctx.end({ won: won ? true : ctx.score > 0 ? undefined : false, note }); };
  const pop = (i: number, kind: number, hp = 1, stay = 1.3) => { const m = moles[i]; m.on = true; m.t = stay; m.kind = kind; m.hp = m.max = hp; (m.body.material as THREE.MeshStandardMaterial).color.setHex(colV ? TINT[kind] : 0x9b6b4a); if (chain) setLabel(m.lab, String(kind), '#ffffff'); };
  const startRound = () => { need = Math.min(3 + Math.floor(round / 2), 7); next = 1; const order = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8], ctx.rand); for (let k = 0; k < need; k++) pop(order[k], k + 1, 1, 99); };
  const bad = (why: string) => { lives--; ctx.sfx('hit'); ctx.buzz(60); ctx.stage.shake(0.2, 0.2); if (lives <= 0) end(false, why); };
  const hit = (i: number) => { const m = moles[i]; if (over || !m || !m.on || m.up < 0.4) return; const x = m.g.position.x, z = m.g.position.z;
    if (colV) { if (m.kind !== called) { bad('Three wrong colours.'); m.on = false; return; } ctx.addScore(10); ctx.sfx('pop'); fx.burst(x, 1, z, TINT[m.kind], 8); m.on = false; }
    else if (chain) { if (m.kind !== next) { bad('Three out of order.'); return; } ctx.addScore(10); ctx.sfx('pop', 0.9 + next * 0.08); fx.burst(x, 1, z, P.sun, 8); m.on = false; next++; if (next > need) { round++; ctx.addScore(30); ctx.sfx('coin'); if (round >= 8) { ctx.addScore(Math.ceil(clock) * 3); end(true, `Eight chains with ${Math.ceil(clock)} seconds left.`); } else fx.after(0.5, () => { if (!over) startRound(); }); } }
    else { m.hp--; ctx.sfx(m.hp ? 'thud' : 'pop'); fx.burst(x, 1.2, z, m.hp ? 0x9aa3b5 : P.sun, 6); ctx.addScore(5); m.up = 0.75; if (m.hp <= 0) { ctx.addScore(10 * m.max); m.on = false; } } };
  if (chain) startRound(); if (colV) { called = Math.floor(ctx.rand() * 4); callT = 5; }
  return {
    update(dt) { fx.update(dt); if (pie) { ctx.stage.setView({ target: [0, 0, 0], dir: [0, 1, 0.5], width: 11, height: 13 }); ctx.stage.shadowArea(9); } else G.view(ctx, 0.6, 1, 3.4);
      for (const m of moles) { m.up += ((m.on ? 1 : 0) - m.up) * Math.min(1, dt * 12); m.g.position.y = -1.3 + m.up * 1.3; m.hats[0].visible = tough && m.on && m.hp >= 2; m.hats[1].visible = tough && m.on && m.hp >= 3; }
      if (colV) setBanner(call, `HIT ${NAMES[called]}`, HEX[called]); pieM.scale.set(0.35 + slices * 0.08, 1, 0.35 + slices * 0.08);
      ctx.info(pie ? `Slices ${slices}/8  ·  ${Math.ceil(clock)}s` : chain ? `Chain ${Math.min(8, round + 1)}/8  ·  Next ${Math.min(next, need)}  ·  Lives ${Math.max(0, lives)}  ·  ${Math.ceil(clock)}s` : colV ? `Lives ${Math.max(0, lives)}  ·  ${Math.ceil(clock)}s` : `${Math.ceil(clock)}s`); if (over) return;
      clock -= dt; if (clock <= 0) { if (pie) { ctx.addScore(slices * 25); end(true, `${slices} slices saved.`); } else if (chain) end(false, `Time ran out on chain ${round + 1}.`); else { const goal = colV ? 200 : 800; end(ctx.score >= goal, ctx.score >= goal ? `Beat the ${goal} target.` : `${goal} needed.`); } return; }
      if (!useBot && ctx.input.justDown) { if (pie) { const p = ctx.input.ground(0.2); if (p) { const h = hands.filter((q) => Math.hypot(Math.cos(q.a) * q.r - p.x, Math.sin(q.a) * q.r - p.z) < 1.1).sort((a, b) => a.r - b.r)[0]; if (h) { h.r = -1; ctx.addScore(10); ctx.sfx('pop'); fx.burst(p.x, 0.4, p.z, P.coral, 8); } } } else { const p = G.pick(ctx.input, 0.6); if (p) hit(p.c + p.r * 3); } }
      if (pie) { spawnT -= dt; if (spawnT <= 0) { spawnT = Math.max(0.4, 1.15 - (45 - clock) * 0.017); const m = box(0.8, 0.3, 1.4, 0xf2c9a0, 0.12), a = ctx.rand() * Math.PI * 2; scene.add(m); hands.push({ m, a, r: 5.6, sp: 1.7 + (45 - clock) * 0.035 }); } for (const h of hands) { if (h.r < 0) continue; h.r -= h.sp * dt; h.m.position.set(Math.cos(h.a) * h.r, 0.3, Math.sin(h.a) * h.r); h.m.rotation.y = -h.a + Math.PI / 2; if (h.r < 1.25) { h.r = -1; slices--; ctx.sfx('hit'); ctx.stage.shake(0.2, 0.2); if (slices <= 0) { end(false, 'The whole pie is gone.'); return; } } } hands = hands.filter((h) => h.r >= 0 || (scene.remove(h.m), false)); return; }
      for (const m of moles) if (m.on && !chain) { m.t -= dt; if (m.t <= 0) m.on = false; }
      if (colV) { callT -= dt; if (callT <= 0) { callT = 5; called = (called + 1 + Math.floor(ctx.rand() * 3)) % 4; ctx.sfx('blip'); } }
      if (!chain) { spawnT -= dt; if (spawnT <= 0) { gap = Math.max(0.3, 0.62 - (45 - clock) * 0.006); spawnT = gap; const free = moles.map((m, i) => (m.on || m.up > 0.1 ? -1 : i)).filter((i) => i >= 0); if (free.length) { const i = free[Math.floor(ctx.rand() * free.length)]; if (colV) pop(i, ctx.rand() < 0.45 ? called : Math.floor(ctx.rand() * 4), 1, 1.35); else pop(i, 0, 1 + Math.floor(ctx.rand() * 3), 2.3); } } } },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = tough ? 0.2 + ctx.rand() * 0.15 : ctx.attract ? 0.24 : 0.3 + ctx.rand() * 0.3; if (pie) { const h = hands.filter((q) => q.r > 0 && q.r < 4.6).sort((a, b) => a.r - b.r)[0]; if (h) { fx.burst(Math.cos(h.a) * h.r, 0.4, Math.sin(h.a) * h.r, P.coral, 8); h.r = -1; ctx.addScore(10); ctx.sfx('pop'); } return; }
      const slip = !ctx.attract && ctx.rand() < 0.06, i = moles.findIndex((m) => m.on && m.up > 0.5 && (slip || (colV ? m.kind === called : chain ? m.kind === next : true))); if (i >= 0) hit(i); },
  };
}
