import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx } from '../engine/kit';

// Paint Blaster. Hold or tap on the floor to splash paint there.
//  mural-blast    fill the outlined shape with limited paint and little spill
//  turf-blast     own more of the floor than two rival painters after a minute
//  mix-blast      give each zone the colour on its sign by mixing red, yellow and blue
//  clean-up-crew  wash away slime before it covers the floor
//  stencil-blast  paint everything except the taped-off shapes
const GW = 14, GH = 20, CS = 0.55;
const BASE = 0xf4efe6, SLIME = 0x7bd13c, MUD = 0x7a5a3c, MIX: Record<string, number> = { '': BASE, r: 0xe5484d, y: 0xf7c948, b: 0x3b82f6, ry: 0xf58a1f, by: 0x3fae5a, br: 0x8b5cf6, bry: MUD };
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, mural = V === 'mural-blast', turf = V === 'turf-blast', mix = V === 'mix-blast', clean = V === 'clean-up-crew', stencil = V === 'stencil-blast';
  const fx = new Fx(scene), n = GW * GH, own = new Int8Array(n), mask = new Uint8Array(n), zone = new Int8Array(n);
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(CS * 0.96, 0.1, CS * 0.96), new THREE.MeshStandardMaterial({ roughness: 0.8 }), n); inst.receiveShadow = true; scene.add(inst);
  const cx = (c: number) => (c - (GW - 1) / 2) * CS, cz = (r: number) => (r - (GH - 1) / 2) * CS, M = new THREE.Matrix4(), col = new THREE.Color();
  for (let i = 0; i < n; i++) { M.setPosition(cx(i % GW), 0, cz(Math.floor(i / GW))); inst.setMatrixAt(i, M); }
  const frame = box(GW * CS + 0.5, 0.2, GH * CS + 0.5, P.wood, 0.08); frame.position.y = -0.12; scene.add(frame);
  const TEAM = [BASE, ctx.colors[1], ctx.colors[0], ctx.colors[3]];
  let level = 0, ammo = 0, tm = 0, over = false, timeLeft = turf ? 60 : clean ? 75 : stencil ? 50 : mix ? 70 : 0, useBot = false, cool = 0, botT = 0.5, brush = 'r', lives = 3, score0 = 0, big = true, spill = 0, slimeT = 1, cleaned = 0;
  const mixSet: string[] = []; const want: string[] = []; const signs: THREE.Mesh[] = [];
  const paint = () => { for (let i = 0; i < n; i++) { let hex = BASE; if (mix) hex = MIX[mixSet[zone[i]] ?? '']; else if (clean) hex = own[i] === 1 ? SLIME : 0xcfe8f5; else if (turf) hex = TEAM[own[i]]; else if (stencil) hex = mask[i] ? 0x3a3f55 : own[i] ? ctx.colors[1] : BASE; else hex = own[i] === 1 ? ctx.colors[0] : own[i] === 2 ? 0xc9c2b8 : mask[i] ? 0xffe2df : BASE; col.setHex(hex); if (mix && (i % GW + Math.floor(i / GW)) % 2) col.multiplyScalar(0.96); inst.setColorAt(i, col); } inst.instanceColor!.needsUpdate = true; };
  const SHAPES = [(x: number, y: number) => x * x + y * y < 0.62, (x: number, y: number) => Math.abs(x) + Math.abs(y) < 0.85, (x: number, y: number) => { const a = x * x + (y * 1.1 + 0.25 - Math.sqrt(Math.abs(x)) * 0.75) ** 2; return a < 0.5; }, (x: number, y: number) => (Math.abs(x) < 0.55 && y > -0.1 && y < 0.8) || (y <= -0.1 && y > -0.85 && Math.abs(x) < (y + 0.85) * 0.95)];
  const setup = () => { own.fill(0); mask.fill(0);
    if (mural) { const f = SHAPES[level % SHAPES.length]; let m = 0; for (let i = 0; i < n; i++) { const x = cx(i % GW) / (GW * CS / 2), y = cz(Math.floor(i / GW)) / (GW * CS / 2); if (f(x, y)) { mask[i] = 1; m++; } } ammo = Math.ceil(m / 5.2) + 4 - Math.min(3, level); spill = 0; }
    if (stencil) for (let k = 0; k < 3 + level; k++) { const mx = (ctx.rand() - 0.5) * GW * CS * 0.7, mz = (ctx.rand() - 0.5) * GH * CS * 0.75, r = 0.7 + ctx.rand() * 0.6, sq = ctx.rand() < 0.5; for (let i = 0; i < n; i++) { const dx = cx(i % GW) - mx, dz = cz(Math.floor(i / GW)) - mz; if (sq ? Math.max(Math.abs(dx), Math.abs(dz)) < r : Math.hypot(dx, dz) < r) mask[i] = 1; } }
    if (mix) { const zc = 2, zr = Math.min(2 + level, 4), opts = ['r', 'y', 'b', 'ry', 'by', 'br']; for (const s of signs.splice(0)) scene.remove(s); mixSet.length = 0; want.length = 0; for (let i = 0; i < n; i++) zone[i] = Math.min(zr - 1, Math.floor(Math.floor(i / GW) / (GH / zr))) * zc + Math.floor((i % GW) / (GW / zc));
      for (let z = 0; z < zc * zr; z++) { mixSet.push(''); want.push(opts[Math.floor(ctx.rand() * (level ? 6 : 6))]); const s = box(0.9, 0.12, 0.9, MIX[want[z]], 0.2); s.position.set((z % zc - 0.5) * GW * CS / 2, 0.16, (Math.floor(z / zc) + 0.5) * (GH * CS / zr) - GH * CS / 2); scene.add(s); signs.push(s); } }
    if (clean) for (let k = 0; k < 4; k++) own[Math.floor(ctx.rand() * n)] = 1;
    paint(); };
  const rivals = turf ? [2, 3].map((t) => { const m = ball(0.4, TEAM[t], 1); m.position.y = 0.45; scene.add(m); return { m, t, x: (t === 2 ? -1 : 1) * 2, z: -3, tx: 0, tz: 0 }; }) : [];
  const btns = !ctx.attract && mix ? ctx.buttons([{ id: 'r', label: 'Red' }, { id: 'y', label: 'Yellow' }, { id: 'b', label: 'Blue' }, { id: 'w', label: 'Wash' }], (id) => { brush = id; for (const k of ['r', 'y', 'b', 'w']) btns!.set(k, { active: k === id }); }) : !ctx.attract && stencil ? ctx.buttons([{ id: 'big', label: 'Wide brush' }, { id: 'small', label: 'Fine brush' }], (id) => { big = id === 'big'; btns!.set('big', { active: big }); btns!.set('small', { active: !big }); }) : null;
  if (btns) btns.set(mix ? 'r' : 'big', { active: true });
  setup();
  const each = (x: number, z: number, r: number, f: (i: number) => void) => { for (let i = 0; i < n; i++) if (Math.hypot(cx(i % GW) - x, cz(Math.floor(i / GW)) - z) < r) f(i); };
  const inside = (x: number, z: number) => Math.abs(x) < GW * CS / 2 && Math.abs(z) < GH * CS / 2;
  const splat = (x: number, z: number) => { if (over || cool > 0 || !inside(x, z)) return; const r = mural ? 0.78 : turf ? 1.05 : clean ? 0.8 : stencil ? (big ? 1.05 : 0.5) : 0;
    cool = turf ? 0.3 : clean ? 0.16 : mural ? 0.22 : 0.14; ctx.sfx('pop', 0.8 + Math.random() * 0.4); fx.burst(x, 0.2, z, mix ? MIX[brush] ?? 0xbfe3f5 : clean ? 0xbfe3f5 : mural ? ctx.colors[0] : ctx.colors[1], 4, 2);
    if (mural) { if (ammo <= 0) return; ammo--; each(x, z, r, (i) => { if (!own[i]) { own[i] = mask[i] ? 1 : 2; if (!mask[i]) spill++; } }); const m = mask.reduce((a, b) => a + b, 0), got = own.reduce((a, b, i) => a + (b === 1 && mask[i] ? 1 : 0), 0), pct = got / m;
      if (pct >= 0.93 || ammo <= 0) { const pts = Math.max(0, Math.round(pct * 100 - spill * 1.5)); ctx.addScore(pts); ctx.toast(`${Math.round(pct * 100)}% filled, ${spill} spilt`); level++; if (level >= 4 || pct < 0.6) { over = true; fx.after(0.9, () => ctx.end({ won: level >= 4 && pct >= 0.6, note: level >= 4 ? 'All four murals painted.' : 'Too little of the shape was filled.' })); } else fx.after(1, setup); } }
    else if (turf) each(x, z, r, (i) => { own[i] = 1; });
    else if (clean) each(x, z, r, (i) => { if (own[i] === 1) { own[i] = 0; cleaned++; } });
    else if (stencil) { let bad = 0; each(x, z, r, (i) => { if (mask[i]) bad++; else own[i] = 1; }); if (bad) { lives--; ctx.sfx('hit'); ctx.buzz(50); ctx.toast('You painted over the tape'); if (lives <= 0) { over = true; ctx.end({ note: 'Three splashes on the tape.' }); } } }
    else if (mix) { const c = Math.floor((x + GW * CS / 2) / CS), rr = Math.floor((z + GH * CS / 2) / CS), zi = zone[rr * GW + c]; if (zi === undefined) return; const s = mixSet[zi]; mixSet[zi] = brush === 'w' ? '' : s.includes(brush) ? s : [...s, brush].sort().join(''); if (mixSet.every((q, i) => q === want[i])) { ctx.addScore(100 + Math.ceil(timeLeft)); ctx.sfx('win'); level++; timeLeft += Math.max(3, 12 - level * 2); ctx.toast('All zones match'); fx.after(0.7, setup); } }
    paint(); };
  const pt = new THREE.Vector3();
  return {
    update(dt) {
      fx.update(dt); tm += dt; cool -= dt; const inp = ctx.input;
      stage.setView({ target: [0, 0, 0.4], dir: [0, 1, 0.3], width: GW * CS + 1, height: GH * CS + 4.6 }); stage.shadowArea(8, 0, 0, 0);
      if (over) return;
      if (!useBot && inp.down && inp.ground(0.05, pt) && (mix || mural ? inp.justDown : true)) splat(pt.x, pt.z);
      if (turf) { for (const r of rivals) { if (Math.hypot(r.tx - r.x, r.tz - r.z) < 0.4) { r.tx = (ctx.rand() - 0.5) * GW * CS * 0.9; r.tz = (ctx.rand() - 0.5) * GH * CS * 0.9; } const d = Math.hypot(r.tx - r.x, r.tz - r.z) || 1; r.x += ((r.tx - r.x) / d) * 3.4 * dt; r.z += ((r.tz - r.z) / d) * 3.4 * dt; r.m.position.set(r.x, 0.45, r.z); each(r.x, r.z, 0.85, (i) => { own[i] = r.t; }); } paint();
        const mineN = own.reduce((a, b) => a + (b === 1 ? 1 : 0), 0), r2 = own.reduce((a, b) => a + (b === 2 ? 1 : 0), 0), r3 = own.reduce((a, b) => a + (b === 3 ? 1 : 0), 0); ctx.setScore(Math.round(mineN / n * 100)); timeLeft -= dt; ctx.info(`${Math.max(0, Math.ceil(timeLeft))} s  ·  Rivals ${Math.round(r2 / n * 100)}% and ${Math.round(r3 / n * 100)}%`);
        if (timeLeft <= 0) { over = true; const won = mineN > r2 && mineN > r3; ctx.end({ won, note: won ? 'You own the most floor.' : 'A rival owns more floor than you.' }); } }
      if (clean) { slimeT -= dt; if (slimeT <= 0) { slimeT = Math.max(0.05, 0.28 - tm * 0.003); const src: number[] = []; for (let i = 0; i < n; i++) if (own[i] === 1) src.push(i); if (!src.length || ctx.rand() < 0.2) own[Math.floor(ctx.rand() * n)] = 1; for (let k = 0; k < 1 + Math.floor(src.length / 7); k++) { const i = src[Math.floor(ctx.rand() * src.length)]; if (i === undefined) break; const c = i % GW, r = Math.floor(i / GW), [dc, dr] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(ctx.rand() * 4)], c2 = c + dc, r2 = r + dr; if (c2 >= 0 && c2 < GW && r2 >= 0 && r2 < GH) own[r2 * GW + c2] = 1; } paint(); }
        const sl = own.reduce((a, b) => a + (b === 1 ? 1 : 0), 0) / n; ctx.setScore(cleaned); timeLeft -= dt; ctx.info(`Slime ${Math.round(sl * 100)}%  ·  ${Math.max(0, Math.ceil(timeLeft))} s`);
        if (sl > 0.5) { over = true; ctx.sfx('lose'); ctx.end({ won: false, note: 'Slime covered half the floor.' }); } else if (timeLeft <= 0) { over = true; ctx.addScore(100); ctx.end({ won: true, note: 'The floor made it through the shift.' }); } }
      if (stencil) { const free = mask.reduce((a, b) => a + (b ? 0 : 1), 0), done = own.reduce((a, b) => a + b, 0), pct = done / free; ctx.setScore(score0 + Math.round(pct * 100)); timeLeft -= dt; ctx.info(`${Math.max(0, Math.ceil(timeLeft))} s  ·  Slips left ${lives}`);
        if (pct >= 0.97) { score0 += 100 + Math.ceil(timeLeft); level++; timeLeft += 25; ctx.sfx('win'); ctx.toast('Clean edges!'); setup(); } else if (timeLeft <= 0) { over = true; ctx.end({ note: `Time ran out on wall ${level + 1}.` }); } }
      if (mix) { timeLeft -= dt; ctx.info(`${Math.max(0, Math.ceil(timeLeft))} s  ·  Round ${level + 1}`); if (timeLeft <= 0) { over = true; ctx.end({ won: level > 0, note: `You matched ${level} ${level === 1 ? 'round' : 'rounds'} of zones.` }); } }
      if (mural) ctx.info(`Mural ${Math.min(level + 1, 4)}/4  ·  Paint ${ammo}`);
    },
    bot(dt) {
      useBot = true; botT -= dt; if (botT > 0 || over) return; botT = mix ? 0.4 : mural ? 0.35 : 0.2; const pickI = (ok: (i: number) => boolean) => { const c: number[] = []; for (let i = 0; i < n; i++) if (ok(i)) c.push(i); return c.length ? c[Math.floor(ctx.rand() * c.length)] : -1; }, at = (i: number) => splat(cx(i % GW), cz(Math.floor(i / GW))), slip = !ctx.attract && ctx.rand() < 0.1;
      if (mural) { const i = pickI((k) => !!mask[k] && !own[k] && (slip || [-2, 2, -2 * GW, 2 * GW].every((d) => mask[k + d]))); at(i >= 0 ? i : pickI((k) => !!mask[k] && !own[k])); }
      else if (turf) { const i = pickI((k) => own[k] !== 1); if (i >= 0) at(i); }
      else if (clean) { const i = pickI((k) => own[k] === 1); if (i >= 0 && !(slip && ctx.rand() < 0.6)) at(i); }
      else if (stencil) { big = false; const i = pickI((k) => !mask[k] && !own[k] && (slip && ctx.rand() < 0.2 || [-1, 1, -GW, GW, -GW - 1, -GW + 1, GW - 1, GW + 1].every((d) => !mask[k + d]))); if (i >= 0) at(i); else { const j = pickI((k) => !mask[k] && !own[k]); if (j >= 0) { own[j] = 1; paint(); } } }
      else { const z = mixSet.findIndex((q, i) => q !== want[i]); if (z < 0) return; const s = mixSet[z], w = want[z], extra = [...s].some((ch) => !w.includes(ch)); brush = extra ? 'w' : [...w].find((ch) => !s.includes(ch))!; if (slip) brush = 'rby'[Math.floor(ctx.rand() * 3)]; const i = pickI((k) => zone[k] === z); cool = 0; at(i); }
    },
  };
}
