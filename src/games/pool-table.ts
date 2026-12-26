import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp } from '../engine/rng';
import { Fx, label } from '../engine/kit';

// Pool Table. Drag back from anywhere and let go to strike the white ball along the dotted line.
//  eight-ball-lodge  you pot red, the rival pots blue, then the black wins it
//  nine-in-order     always hit the lowest number first
//  trick-pool        eight set-ups: pot the gold ball in one shot
//  snooker-short     red, then a colour, then red again: twelve shots
//  air-hockey        a fast paddle duel, first to five
interface B { o: THREE.Object3D; x: number; z: number; vx: number; vz: number; kind: 'cue' | 'mine' | 'theirs' | 'black' | 'num' | 'gold' | 'block' | 'red' | 'col'; n: number; in: boolean; home?: [number, number] }
const TW = 3, TL = 5.2, R = 0.22, POCKETS: [number, number][] = [[-TW, -TL], [TW, -TL], [-TW, 0], [TW, 0], [-TW, TL], [TW, TL]];
export default function create(ctx: Ctx): Game {
  const V = ctx.variant; if (V === 'air-hockey') return hockey(ctx);
  const { scene, stage } = ctx, eight = V === 'eight-ball-lodge', nine = V === 'nine-in-order', trick = V === 'trick-pool', snook = V === 'snooker-short', fx = new Fx(scene);
  scene.add(slab(TW * 2, TL * 2, snook ? 0x2f8f5a : 0x2f7fb5, 0)); const rim = box(TW * 2 + 0.9, 0.3, TL * 2 + 0.9, P.bark, 0.1); rim.position.y = -0.17; scene.add(rim);
  for (const [x, z] of POCKETS) { const p = cyl(0.42, 0.42, 0.02, P.ink, 14); p.position.set(x * 0.985, 0.012, z * 0.99); p.castShadow = false; scene.add(p); }
  const balls: B[] = [];
  const add = (kind: B['kind'], x: number, z: number, col: number, n = 0): B => { const o = new THREE.Group(), m = ball(R, col, 1); o.add(m); if (n && nine) { const l = label(String(n), 0.3, n === 9 ? '#2b2540' : '#ffffff'); l.position.y = R + 0.01; o.add(l); } o.position.set(x, R, z); scene.add(o); const b: B = { o, x, z, vx: 0, vz: 0, kind, n, in: false, home: [x, z] }; balls.push(b); return b; };
  let cue = add('cue', 0, 3, P.white);
  const SNC: [number, number, number][] = [[0xf7c948, 2, -1.2], [0x3b82f6, 5, 0], [0x2b2540, 7, -4.2]];
  const NUMC = [0xf7c948, 0x3b82f6, 0xe5484d, 0x8b5cf6, 0xf58a1f, 0x3fae5a, 0x9b4a2a, 0x2b2540, 0xfff4dc];
  const TRICKS: [number, number][][] = [[[-1.5, -1.1]], [[1.5, -3.5]], [[1.2, -1], [0.6, 1]], [[-2.4, 0.4]], [[0, -3.2], [0, -1.6]], [[2, -4], [0.4, 0.8]], [[-1, -1.5], [-2, -3.4], [0.8, 0.8]], [[2.2, 2.2], [1.1, 2.6]]];
  let level = 0, tries = 3, turn = 0, shotsLeft = 12, wantRed = true, fouls = 0, over = false, moving = false, aiming = false, ax = 0, az = -1, ap = 0.5, useBot = false, botT = 1, firstHit: B | null = null, potted: B[] = [], tm = 0, wait = 0;
  const rackUp = () => { for (const b of balls.splice(0)) scene.remove(b.o); cue = add('cue', 0, 3, P.white);
    if (eight) { let k = 0; const order = 'mtmtbmtmtmmttmt'; for (let r = 0; r < 5; r++) for (let i = 0; i <= r; i++) { const ch = order[k++], x = (i - r / 2) * (R * 2 + 0.02), z = -2 - r * R * 1.78; add(ch === 'b' ? 'black' : ch === 'm' ? 'mine' : 'theirs', x, z, ch === 'b' ? P.ink : ch === 'm' ? P.coral : P.sky); } }
    if (nine) { const spots: [number, number][] = [[0, -2], [-0.23, -2.4], [0.23, -2.4], [-0.46, -2.8], [0.46, -2.8], [-0.23, -3.2], [0.23, -3.2], [0, -3.6], [0, -2.8]]; spots.forEach(([x, z], i) => add('num', x, z, NUMC[i], i + 1)); }
    if (snook) { for (let r = 0; r < 3; r++) for (let i = 0; i <= r; i++) add('red', (i - r / 2) * 0.46, -2.2 - r * 0.4, 0xe5484d); for (const [c, pts, z] of SNC) add('col', 0, z, c, pts); }
    if (trick) { const t = TRICKS[level % TRICKS.length]; t.forEach(([x, z], i) => add(i === 0 ? 'gold' : 'block', x, z, i === 0 ? P.sun : P.stone)); tries = 3; } };
  rackUp();
  const dots = Array.from({ length: 8 }, () => { const d = ball(0.06, mat(P.white, { emissive: 0xffffff }), 0); d.castShadow = false; scene.add(d); return d; });
  const strike = (dx: number, dz: number, p: number) => { if (moving || over) return; const l = Math.hypot(dx, dz) || 1, sp = 3 + p * 13; cue.vx = dx / l * sp; cue.vz = dz / l * sp; moving = true; firstHit = null; potted = []; ctx.sfx('thud'); if (snook) shotsLeft--; };
  const lowest = () => balls.filter((b) => b.kind === 'num' && !b.in).sort((a, b) => a.n - b.n)[0];
  // Which balls the shooter should go for, used by the rival and by the bot.
  const wanted = (who: number): B[] => { const live = balls.filter((b) => !b.in && b.kind !== 'cue'); if (eight) { const own = live.filter((b) => b.kind === (who ? 'theirs' : 'mine')); return own.length ? own : live.filter((b) => b.kind === 'black'); } if (nine) return [lowest()].filter(Boolean); if (trick) return live.filter((b) => b.kind === 'gold'); const reds = live.filter((b) => b.kind === 'red'); return wantRed && reds.length ? reds : live.filter((b) => b.kind === 'col'); };
  const plan = (who: number, err: number) => { let best: [number, number, number] | null = null, bs = 1e9; for (const t of wanted(who)) for (const [px, pz] of POCKETS) { const tx = px - t.x, tz = pz - t.z, tl = Math.hypot(tx, tz), gx = t.x - tx / tl * R * 2, gz = t.z - tz / tl * R * 2, cx = gx - cue.x, cz = gz - cue.z, cl = Math.hypot(cx, cz), cut = 1 - (cx * tx + cz * tz) / (cl * tl); if (cut > 0.7) continue; const blockd = balls.some((b) => !b.in && b !== t && b !== cue && distSeg(b.x, b.z, cue.x, cue.z, gx, gz) < R * 2); const sc = cut * 4 + tl * 0.1 + cl * 0.05 + (blockd ? 5 : 0); if (sc < bs) { bs = sc; best = [cx / cl, cz / cl, clamp(0.3 + (tl + cl) * 0.05 + cut * 0.4, 0.3, 0.9)]; } }
    if (!best) { const t = wanted(who)[0]; if (!t) return [0, -1, 0.5] as [number, number, number]; const l = Math.hypot(t.x - cue.x, t.z - cue.z); best = [(t.x - cue.x) / l, (t.z - cue.z) / l, 0.6]; } const a = Math.atan2(best[0], best[1]) + (ctx.rand() - 0.5) * err; return [Math.sin(a), Math.cos(a), best[2]] as [number, number, number]; };
  const settle = () => { moving = false; const cueIn = cue.in; if (cueIn) { cue.in = false; cue.x = 0; cue.z = 3; cue.vx = cue.vz = 0; scene.add(cue.o); }
    if (eight) { const me = turn === 0, ownK = me ? 'mine' : 'theirs', ownLeft = balls.some((b) => b.kind === ownK && !b.in), blackIn = potted.some((b) => b.kind === 'black');
      if (blackIn) { const legal = !cueIn && !balls.some((b) => b.kind === ownK && !b.in && !potted.includes(b)) && potted.filter((b) => b.kind === ownK).length === 0 && !ownLeft; const iWin = me ? legal : !legal; over = true; if (iWin) ctx.addScore(50); return fx.after(0.6, () => ctx.end({ won: iWin, note: iWin ? 'You potted the black to win.' : me ? 'The black went down too early.' : 'The rival potted the black.' })); }
      const mineIn = potted.filter((b) => b.kind === 'mine').length; if (mineIn) ctx.addScore(mineIn * 10); const good = !cueIn && potted.some((b) => b.kind === ownK) && firstHit !== null; if (cueIn) ctx.toast('Foul: white potted'); if (!good) { turn = 1 - turn; ctx.toast(turn ? "Rival's turn" : 'Your turn'); } wait = 0.6; botT = 0.8; }
    else if (nine) { const low = potted.length ? null : null; void low; const legal = firstHit !== null && firstHit.n === expect && !cueIn; if (!legal) { fouls++; ctx.sfx('hit'); ctx.toast(cueIn ? 'Foul: white potted' : `Foul: hit the ${expect} first`); for (const b of potted) { b.in = false; b.x = b.home![0]; b.z = b.home![1]; scene.add(b.o); } } else for (const b of potted) ctx.addScore(b.n * 10);
      if (fouls >= 3) { over = true; return ctx.end({ won: false, note: 'Three fouls.' }); } if (!balls.some((b) => b.kind === 'num' && !b.in)) { over = true; ctx.addScore(100); return ctx.end({ won: true, note: 'All nine balls potted in order.' }); } }
    else if (trick) { const ok = potted.some((b) => b.kind === 'gold') && !cueIn; if (ok) { ctx.addScore([30, 20, 10][3 - tries] ?? 10); ctx.sfx('win'); level++; if (level >= TRICKS.length) { over = true; return ctx.end({ won: true, note: 'Every set-up solved.' }); } ctx.toast(`Set-up ${level + 1}`); rackUp(); } else { tries--; if (tries <= 0) { over = true; return ctx.end({ won: level >= 4, note: `Stopped at set-up ${level + 1} of ${TRICKS.length}.` }); } const t = tries; rackUp(); tries = t; ctx.toast(`${tries} ${tries === 1 ? 'try' : 'tries'} left`); } }
    else if (snook) { const need = wantRed && balls.some((b) => b.kind === 'red' && !b.in) ? 'red' : 'col', okHit = firstHit !== null && firstHit.kind === need && !cueIn, good = potted.filter((b) => b.kind === need); if (okHit && good.length) { const pts = good.reduce((a, b) => a + (b.kind === 'red' ? 1 : b.n), 0); ctx.addScore(pts); ctx.toast(`+${pts}`); ctx.sfx('coin'); wantRed = need !== 'red'; } else { if (potted.length || cueIn || (firstHit && firstHit.kind !== need)) ctx.toast('Foul'); wantRed = true; }
      for (const b of potted) if (b.kind === 'col' || !okHit) { if (b.kind === 'col' || !okHit) { b.in = false; b.x = b.home![0]; b.z = b.home![1]; b.vx = b.vz = 0; scene.add(b.o); } }
      if (shotsLeft <= 0) { over = true; return ctx.end({ won: ctx.score >= 12, note: `Twelve shots made ${ctx.score} points.` }); } } };
  let expect = 1;
  return {
    update(dt) {
      fx.update(dt); tm += dt; wait -= dt; const inp = ctx.input, myTurn = !moving && !over && (!eight || turn === 0) && wait <= 0;
      if (myTurn && !useBot) { const kx = inp.axisX(); if (kx) { const a = Math.atan2(ax, az) - kx * dt * 1.2; ax = Math.sin(a); az = Math.cos(a); aiming = true; } if (inp.down) { const dx = inp.startX - inp.x, dy = inp.startY - inp.y, l = Math.hypot(dx, dy); if (l > 0.05) { aiming = true; ax = dx / l; az = -dy / l; ap = clamp(l * 1.5, 0.08, 1); } } if (inp.justUp && aiming && inp.down === false) { strike(ax, az, ap); aiming = false; } if (inp.hit('Space')) { strike(ax, az, 0.6); aiming = false; } }
      dots.forEach((d, i) => { d.visible = myTurn && aiming; if (d.visible) d.position.set(cue.x + ax * (i + 1) * 0.5, R, cue.z + az * (i + 1) * 0.5); });
      if (eight && turn === 1 && !moving && !over && wait <= 0) { const [dx, dz, p] = plan(1, 0.09); strike(dx, dz, p); }
      if (nine && !moving) expect = lowest()?.n ?? 0;
      if (moving) { for (let k = 0; k < 4; k++) { const h = dt / 4; for (const b of balls) { if (b.in) continue; b.x += b.vx * h; b.z += b.vz * h; const sp = Math.hypot(b.vx, b.vz); if (sp > 0) { const ns = Math.max(0, sp - (0.9 + sp * 0.25) * h); b.vx *= ns / sp; b.vz *= ns / sp; }
            if (POCKETS.some(([px, pz]) => Math.hypot(b.x - px * 0.97, b.z - pz * 0.985) < 0.4)) { b.in = true; b.vx = b.vz = 0; scene.remove(b.o); potted.push(b); ctx.sfx('coin', 0.8); continue; }
            if (Math.abs(b.x) > TW - R) { b.x = Math.sign(b.x) * (TW - R); b.vx = -b.vx * 0.82; } if (Math.abs(b.z) > TL - R) { b.z = Math.sign(b.z) * (TL - R); b.vz = -b.vz * 0.82; } }
          for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) { const a = balls[i], c = balls[j]; if (a.in || c.in) continue; const dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz); if (d < R * 2 && d > 0) { const nx = dx / d, nz = dz / d, rv = (c.vx - a.vx) * nx + (c.vz - a.vz) * nz; if (rv < 0) { const imp = -0.97 * rv; a.vx -= imp * nx; a.vz -= imp * nz; c.vx += imp * nx; c.vz += imp * nz; if (!firstHit && (a === cue || c === cue)) firstHit = a === cue ? c : a; if (-rv > 1) ctx.sfx('blip', 1.3); } const push = (R * 2 - d) / 2; a.x -= nx * push; a.z -= nz * push; c.x += nx * push; c.z += nz * push; } } }
        if (balls.every((b) => b.in || Math.hypot(b.vx, b.vz) < 0.04)) { for (const b of balls) b.vx = b.vz = 0; settle(); } }
      for (const b of balls) { b.o.position.x = b.x; b.o.position.z = b.z; }
      ctx.info(eight ? (turn ? "Rival's turn (blue)" : 'Your turn (red)') : nine ? `Hit the ${expect || 9} first  ·  Fouls ${fouls}/3` : trick ? `Set-up ${Math.min(level + 1, TRICKS.length)}/${TRICKS.length}  ·  Tries ${tries}` : `Shots ${shotsLeft}  ·  Next: ${wantRed && balls.some((b) => b.kind === 'red' && !b.in) ? 'red' : 'a colour'}`);
      stage.setView({ target: [0, 0, 0.3], dir: [0, 1, 0.3], width: TW * 2 + 1.6, height: TL * 2 + 4.6 }); stage.shadowArea(8, 0, 0, 0);
    },
    bot(dt) { useBot = true; if (moving || over || wait > 0 || (eight && turn === 1)) return; aiming = true; botT -= dt; if (botT > 0) return; botT = 0.8; const [dx, dz, p] = plan(0, ctx.attract ? 0.02 : 0.07); ax = dx; az = dz; strike(dx, dz, p); aiming = false; },
  };
}
function distSeg(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number { const dx = bx - ax, dz = bz - az, t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(px - ax - dx * t, pz - az - dz * t); }
function hockey(ctx: Ctx): Game {
  const { scene, stage } = ctx, fx = new Fx(scene), GWID = 1.1; scene.add(slab(TW * 2, TL * 2, 0xeaf6ff, 0)); const rim = box(TW * 2 + 0.8, 0.3, TL * 2 + 0.8, P.slate, 0.1); rim.position.y = -0.17; scene.add(rim);
  const mid = slab(TW * 2, 0.06, P.coral, 0.01); scene.add(mid); for (const s of [-1, 1]) { const g = slab(GWID * 2, 0.3, P.ink, 0.012); g.position.z = s * (TL - 0.1); scene.add(g); }
  const mk = (c: number, r: number) => { const g = new THREE.Group(), b = cyl(r, r, 0.16, c, 16), k = cyl(r * 0.4, r * 0.4, 0.3, c, 10); b.position.y = 0.08; k.position.y = 0.25; g.add(b, k); scene.add(g); return g; };
  const meM = mk(ctx.colors[0], 0.45), foeM = mk(P.grape, 0.45), puckM = cyl(0.26, 0.26, 0.1, P.ink, 16); puckM.position.y = 0.05; scene.add(puckM);
  let mx = 0, mz = 4, pmx = 0, pmz = 4, ox = 0, oz = -4, px = 0, pz = 1.5, vx = 0, vz = 0, mine = 0, theirs = 0, over = false, wait = 0.6, useBot = false, tx = 0, tz = 4, tm = 0, stall = 0, clock = 120; const pt = new THREE.Vector3();
  const goal = (me: boolean) => { if (me) { mine++; ctx.addScore(1); ctx.sfx('coin'); ctx.toast('Goal!'); } else { theirs++; ctx.sfx('hit'); ctx.buzz(50); ctx.toast('Rival scores'); } px = 0; pz = me ? -1.5 : 1.5; vx = vz = 0; wait = 0.7; if (mine >= 5 || theirs >= 5) { over = true; fx.after(0.6, () => ctx.end({ won: mine > theirs, note: `Final score ${mine} to ${theirs}.` })); } };
  const hit = (hx: number, hz: number, hvx: number, hvz: number) => { const dx = px - hx, dz = pz - hz, d = Math.hypot(dx, dz); if (d < 0.71 && d > 0) { const nx = dx / d, nz = dz / d, rv = (vx - hvx) * nx + (vz - hvz) * nz; if (rv < 0) { vx -= 1.9 * rv * nx; vz -= 1.9 * rv * nz; ctx.sfx('thud', 1.3); } px = hx + nx * 0.71; pz = hz + nz * 0.71; const sp = Math.hypot(vx, vz); if (sp > 16) { vx *= 16 / sp; vz *= 16 / sp; } } };
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input;
      stage.setView({ target: [0, 0, 0.3], dir: [0, 1, 0.3], width: TW * 2 + 1.4, height: TL * 2 + 4.6 }); stage.shadowArea(8, 0, 0, 0);
      if (over) return; wait -= dt; clock -= dt; stall = Math.hypot(vx, vz) < 1.2 ? stall + dt : 0; if (stall > 2.5) { stall = 0; px = 0; pz = pz > 0 ? 1.5 : -1.5; vx = vz = 0; }
      if (clock <= 0) { over = true; ctx.end({ won: mine > theirs, note: `Time! Final score ${mine} to ${theirs}.` }); return; }
      if (!useBot) { const kx = inp.axisX(), ky = inp.axisY(); if (kx || ky) { tx += kx * 9 * dt; tz -= ky * 9 * dt; } else if (inp.ground(0, pt) && (inp.down || true)) { tx = pt.x; tz = pt.z; } }
      tx = clamp(tx, -TW + 0.45, TW - 0.45); tz = clamp(tz, 0.5, TL - 0.45); pmx = mx; pmz = mz; mx += clamp(tx - mx, -22 * dt, 22 * dt); mz += clamp(tz - mz, -22 * dt, 22 * dt);
      const pox = ox, poz = oz, sp = 5.2 + mine * 0.5, gx = pz < 0 ? px : px * 0.5, gz = pz < -0.2 && vz < 3 ? Math.min(pz - 0.3, -0.6) : -TL + 1.2; ox += clamp(gx - ox, -sp * dt, sp * dt); oz += clamp(gz - oz, -sp * dt, sp * dt); ox = clamp(ox, -TW + 0.45, TW - 0.45); oz = clamp(oz, -TL + 0.45, -0.5);
      if (wait <= 0) { for (let k = 0; k < 3; k++) { const h = dt / 3; px += vx * h; pz += vz * h; if (Math.abs(px) > TW - 0.26) { px = Math.sign(px) * (TW - 0.26); vx = -vx * 0.9; ctx.sfx('blip'); } if (Math.abs(pz) > TL - 0.26) { if (Math.abs(px) < GWID) { goal(pz < 0); break; } pz = Math.sign(pz) * (TL - 0.26); vz = -vz * 0.9; } hit(mx, mz, (mx - pmx) / dt, (mz - pmz) / dt); hit(ox, oz, (ox - pox) / dt, (oz - poz) / dt); } vx *= 1 - 0.25 * dt; vz *= 1 - 0.25 * dt; if (Math.hypot(vx, vz) < 0.3 && Math.abs(pz) < 0.4) vz += (pz >= 0 ? 1 : -1) * 0.5; }
      meM.position.set(mx, 0, mz); foeM.position.set(ox, 0, oz); puckM.position.set(px, 0.05, pz); ctx.info(`You ${mine}  ·  Rival ${theirs}  ·  ${Math.ceil(clock)} s`);
    },
    bot() { useBot = true; const lag = ctx.attract ? 0 : Math.sin(tm * 1.7) * 0.7; if (pz > 0.2 && vz > -4) { tx = px + lag * 0.4; tz = pz + 0.35 > mz ? pz + 0.9 : pz - 0.2; } else { tx = px * 0.6 + lag; tz = TL - 1.2; } },
  };
}
