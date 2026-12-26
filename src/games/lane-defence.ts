import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx } from '../engine/kit';

// Lane Defence. Five lanes run up the screen; raiders walk down them towards your home row.
//  garden-lanes    plants against bugs: sunflowers earn, pea plants shoot, hedges block
//  snow-lanes      ice walls are cheap and thick but melt away
//  pirate-lanes    cannons on water rows, plus barrels that blow up on touch
//  conveyor-lanes  no energy: a belt hands you random units to place
//  reverse-lanes   you send the raiders up the lanes past the defenders
type Kind = 'shoot' | 'wall' | 'gen' | 'mine';
interface Def { k: Kind; l: number; r: number; hp: number; cd: number; m: THREE.Object3D }
interface Mov { l: number; z: number; hp: number; sp: number; bite: number; cd: number; m: THREE.Object3D; big: boolean }
const L = 5, R = 7, gx = (l: number) => (l - 2) * 1.6, gz = (r: number) => (r - 3) * 1.4 - 0.4;
export default function create(ctx: Ctx): Game {
  const { scene } = ctx, V = ctx.variant, snow = V === 'snow-lanes', pirate = V === 'pirate-lanes', belt = V === 'conveyor-lanes', rev = V === 'reverse-lanes', fx = new Fx(scene);
  const S = rev ? -1 : 1, ground = snow ? 0xdfeaf2 : pirate ? 0x3f8fc4 : belt ? 0x8a8f9c : 0x7cc46a, alt = snow ? 0xcfdde8 : pirate ? 0x3784b8 : belt ? 0x7d828f : 0x70b860;
  scene.add(slab(60, 60, snow ? 0x7f9fb8 : pirate ? 0x2f78a8 : belt ? 0x5a5f6c : 0x5fa653, -0.06));
  for (let l = 0; l < L; l++) for (let r = 0; r < R; r++) { const t = box(1.5, 0.1, 1.3, (l + r) % 2 ? ground : alt, 0.05); t.position.set(gx(l), -0.05, gz(r)); t.castShadow = false; scene.add(t); }
  const home = box(8.2, 0.3, 0.5, rev ? P.coral : P.sun, 0.1); home.position.set(0, 0.1, rev ? gz(0) - 1 : gz(R - 1) + 1); scene.add(home);
  const COST: Record<Kind, number> = { shoot: 4, wall: snow ? 1 : 2, gen: 3, mine: 2 }, HP: Record<Kind, number> = { shoot: 6, wall: snow ? 30 : 18, gen: 5, mine: 1 };
  const NAME: Record<Kind, string> = { shoot: snow ? 'Thrower' : pirate ? 'Cannon' : belt ? 'Turret' : 'Pea plant', wall: snow ? 'Ice wall' : pirate ? 'Raft' : belt ? 'Crate' : 'Hedge', gen: snow ? 'Campfire' : 'Sunflower', mine: pirate ? 'Barrel' : 'Zapper' };
  const defs: Def[] = [], movs: Mov[] = [], shots: { l: number; z: number; m: THREE.Mesh }[] = [];
  let energy = rev ? 6 : 7, eT = 0, tm = 0, spawned = 0, spT = 2, over = false, useBot = false, botT = 0.5, through = 0, lives = 3; const TOTAL = 34, NEED = 8, LIMIT = 80;
  const kinds: Kind[] = belt ? ['shoot', 'wall', 'mine'] : pirate ? ['shoot', 'wall', 'mine'] : ['shoot', 'wall', 'gen']; let sel = 0; const queue: Kind[] = []; let qT = 0;
  const mkDef = (k: Kind): THREE.Object3D => { const g = new THREE.Group();
    if (k === 'shoot') { const b = cyl(0.3, 0.38, 0.5, snow ? P.sky : pirate ? 0x6b4a2f : belt ? 0x5a5f6c : P.leaf, 8); b.position.y = 0.25; const h = ball(0.3, snow ? P.white : pirate ? P.ink : belt ? P.coral : P.mint, 1); h.position.y = 0.7; const n = cyl(0.1, 0.1, 0.45, pirate || belt ? P.ink : P.leaf, 6); n.rotation.x = Math.PI / 2; n.position.set(0, 0.7, -S * 0.3); g.add(b, h, n); }
    else if (k === 'wall') { const b = box(1.2, snow ? 0.9 : 0.7, 0.5, snow ? mat(0xa8dcf2, { opacity: 0.85 }) : pirate ? 0xb98a56 : belt ? P.sand : 0x3f8a3f, 0.12); b.position.y = 0.4; g.add(b); }
    else if (k === 'gen') { const s = cyl(0.06, 0.06, 0.6, P.leaf, 5); s.position.y = 0.3; const h = snow ? cone(0.3, 0.6, P.coral, 6) : cyl(0.34, 0.34, 0.1, P.sun, 10); h.position.y = snow ? 0.4 : 0.7; if (!snow) h.rotation.x = -0.6; g.add(snow ? box(0.7, 0.15, 0.7, 0x6b4a2f, 0.05) : s, h); }
    else { const b = pirate ? cyl(0.3, 0.3, 0.55, 0x6b4a2f, 8) : ball(0.32, P.grape, 1); b.position.y = 0.3; const t = ball(0.1, P.coral, 0); t.position.y = 0.65; g.add(b, t); }
    return g; };
  const mkMov = (big: boolean, fast: boolean): THREE.Object3D => { const g = new THREE.Group(), c = rev ? (big ? P.grape : P.sky) : pirate ? (big ? 0x4a3524 : 0x8a5a36) : snow ? (big ? P.sky : P.white) : big ? P.grape : fast ? P.sun : P.coral, r = big ? 0.48 : 0.34;
    const b = pirate && !rev ? box(r * 1.6, r, r * 2.4, c, 0.15) : ball(r, c, 1); b.position.y = r; const e1 = ball(0.08, P.ink, 0), e2 = ball(0.08, P.ink, 0); e1.position.set(-0.13, r * 1.3, S * r * 0.8); e2.position.set(0.13, r * 1.3, S * r * 0.8); g.add(b, e1, e2); if (pirate && !rev) { const s = box(0.06, 0.9, 0.06, P.ink, 0.02), f = box(0.5, 0.4, 0.04, P.cream, 0.02); s.position.y = 0.8; f.position.y = 0.95; g.add(s, f); } return g; };
  const at = (l: number, r: number) => defs.find((d) => d.l === l && d.r === r);
  const place = (k: Kind, l: number, r: number, free = false): boolean => { if (over || at(l, r) || r < 0 || r >= R || l < 0 || l >= L) return false; if (!free && !belt) { if (energy < COST[k]) { ctx.sfx('hit', 0.6); return false; } energy -= COST[k]; } const m = mkDef(k); m.position.set(gx(l), 0, gz(r)); scene.add(m); defs.push({ k, l, r, hp: HP[k], cd: 0.5, m }); ctx.sfx('pop'); ctx.addScore(1); return true; };
  const send = (l: number, big: boolean): boolean => { const cost = big ? 5 : 2; if (over || energy < cost) { ctx.sfx('hit', 0.6); return false; } energy -= cost; spawn(l, big, !big); ctx.sfx('whoosh'); ctx.addScore(1); return true; };
  function spawn(l: number, big: boolean, fast: boolean) { const wave = Math.floor(spawned / 7), m = mkMov(big, fast), z = rev ? gz(R - 1) + 0.9 : gz(0) - 1.2; m.position.set(gx(l), 0, z); scene.add(m); movs.push({ l, z, hp: rev ? (big ? 22 : 6) : (big ? 14 : fast ? 3 : 5) + wave * 1.5, sp: rev ? (big ? 0.55 : 1.15) : big ? 0.3 : fast ? 0.75 : 0.42, bite: big ? 2 : 1, cd: 0, m, big }); }
  const kill = (d: Def) => { scene.remove(d.m); defs.splice(defs.indexOf(d), 1); if (rev) ctx.addScore(10); };
  const hurt = (m: Mov, n: number) => { m.hp -= n; m.m.scale.setScalar(0.85); if (m.hp <= 0 && movs.includes(m)) { scene.remove(m.m); movs.splice(movs.indexOf(m), 1); fx.burst(gx(m.l), 0.4, m.z, rev ? P.sky : P.coral, 6); ctx.sfx('pop', 0.8); if (!rev) ctx.addScore(m.big ? 25 : 10); } };
  if (rev) { const cells = []; for (let l = 0; l < L; l++) for (let r = 0; r < 5; r++) cells.push([l, r]); for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(ctx.rand() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; } cells.slice(0, 9).forEach(([l, r], i) => place(i < 6 ? 'shoot' : 'wall', l, r, true)); ctx.setScore(0); }
  const btn = ctx.buttons([{ id: 'a', label: '' }, { id: 'b', label: '' }, { id: 'c', label: '' }], (id) => { if (useBot) return; sel = 'abc'.indexOf(id); ctx.sfx('tap'); });
  const finish = (won: boolean, note: string) => { if (over) return; over = true; if (won) { ctx.sfx('win'); ctx.addScore(rev ? Math.round((LIMIT - tm) * 3) : lives * 50); } else ctx.sfx('lose'); ctx.end({ won, note }); };
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; ctx.stage.setView({ target: [0, 0, 0.3], dir: [0, 1, 0.55], width: 8.6, height: 13.6 }); ctx.stage.shadowArea(11, 0, 0, 0);
      if (rev) { btn.set('a', { label: 'Runner', sub: '2', active: sel === 0 }); btn.set('b', { label: 'Brute', sub: '5', active: sel === 1 }); btn.set('c', { label: `Energy ${Math.floor(energy)}`, disabled: true }); }
      else if (belt) 'abc'.split('').forEach((id, i) => btn.set(id, { label: queue[i] ? NAME[queue[i]] : '...', active: sel === i && !!queue[i], disabled: !queue[i] }));
      else kinds.forEach((k, i) => btn.set('abc'[i], { label: NAME[k], sub: String(COST[k]), active: sel === i, disabled: energy < COST[k] }));
      if (over) return; tm += dt; eT += dt; const rate = rev ? 1.1 : pirate ? 1.3 : 2.2; if (eT > rate) { eT -= rate; if (!belt) energy = Math.min(rev ? 12 : 99, energy + 1); }
      if (belt) { qT += dt; if (qT > 2.6 && queue.length < 3) { qT = 0; queue.push(ctx.rand() < 0.6 ? 'shoot' : ctx.rand() < 0.6 ? 'wall' : 'mine'); if (!queue[sel]) sel = 0; } }
      if (!rev) { spT -= dt; if (spT <= 0 && spawned < TOTAL) { const w = Math.floor(spawned / 7); spawn(Math.floor(ctx.rand() * L), ctx.rand() < 0.1 + w * 0.05, ctx.rand() < 0.2); spawned++; spT = Math.max(0.9, 3.2 - w * 0.5) * (spawned % 7 === 0 ? 2.2 : 1); if (spawned % 7 === 1 && spawned > 1) ctx.toast(`Wave ${w + 1}`); } }
      // defenders act
      for (const d of defs.slice()) { d.cd -= dt; if (d.k === 'wall' && snow) { d.hp -= dt * 1.4; d.m.scale.y = Math.max(0.15, d.hp / 30); if (d.hp <= 0) { kill(d); continue; } }
        if (d.k === 'gen' && d.cd <= 0) { d.cd = 5; energy++; fx.burst(gx(d.l), 0.9, gz(d.r), P.sun, 3, 2); }
        if (d.k === 'shoot' && d.cd <= 0 && movs.some((m) => m.l === d.l && (gz(d.r) - m.z) * S > 0)) { d.cd = rev ? 1.5 : 1.25; const m = ball(0.13, snow ? P.white : pirate || belt ? P.ink : P.mint, 0); m.position.set(gx(d.l), 0.7, gz(d.r)); scene.add(m); shots.push({ l: d.l, z: gz(d.r), m }); ctx.sfx('shoot', 0.5); }
        if (d.k === 'mine') { const hit = movs.filter((m) => m.l === d.l && Math.abs(m.z - gz(d.r)) < 0.7); if (hit.length) { fx.burst(gx(d.l), 0.5, gz(d.r), P.sun, 14, 6); ctx.sfx('thud'); ctx.stage.shake(0.2, 0.2); movs.filter((m) => Math.abs(m.l - d.l) <= 1 && Math.abs(m.z - gz(d.r)) < 1.6).forEach((m) => hurt(m, 12)); kill(d); } } }
      for (const s of shots.slice()) { s.z -= S * dt * 7; s.m.position.z = s.z; const m = movs.find((q) => q.l === s.l && Math.abs(q.z - s.z) < 0.4); if (m || Math.abs(s.z) > 7) { if (m) hurt(m, 1); scene.remove(s.m); shots.splice(shots.indexOf(s), 1); } }
      for (const m of movs.slice()) { m.m.scale.lerp(new THREE.Vector3(1, 1, 1), Math.min(1, dt * 8)); const blk = defs.find((d) => d.k !== 'mine' && d.l === m.l && Math.abs(gz(d.r) - m.z) < 0.75 && (gz(d.r) - m.z) * S > -0.2);
        if (blk) { m.cd -= dt; if (m.cd <= 0) { m.cd = 0.6; blk.hp -= m.bite; ctx.sfx('blip', 0.6); if (blk.hp <= 0) kill(blk); } } else { m.z += S * m.sp * dt; m.m.position.y = Math.abs(Math.sin(tm * 8 + m.l)) * 0.08; } m.m.position.z = m.z;
        if ((m.z - home.position.z) * S > -0.3) { scene.remove(m.m); movs.splice(movs.indexOf(m), 1); if (rev) { through++; ctx.addScore(50); ctx.sfx('coin'); fx.burst(gx(m.l), 0.5, m.z, P.sun, 10); if (through >= NEED) finish(true, `Eight raiders through with ${Math.ceil(LIMIT - tm)} seconds to spare.`); } else { lives--; ctx.sfx('hit'); ctx.stage.shake(0.25, 0.25); if (lives <= 0) finish(false, `The ${pirate ? 'pirates' : snow ? 'snow beasts' : belt ? 'robots' : 'bugs'} got through.`); } } }
      if (!rev && spawned >= TOTAL && !movs.length) finish(true, `All five waves beaten with ${lives} lives left.`); if (rev && tm > LIMIT) finish(false, `Time ran out with ${through} of ${NEED} through.`);
      if (!useBot && inp.tap) { const p = inp.ground(0); if (p) { const l = Math.round(p.x / 1.6 + 2), r = Math.round((p.z + 0.4) / 1.4 + 3); if (l >= 0 && l < L) { if (rev) send(l, sel === 1); else if (belt) { if (queue[sel] && place(queue[sel], l, r)) { queue.splice(sel, 1); sel = 0; } } else place(kinds[sel], l, r); } } }
      ctx.info(rev ? `Through ${through}/${NEED}  ·  Time ${Math.max(0, Math.ceil(LIMIT - tm))}` : belt ? `Lives ${lives}  ·  Left ${TOTAL - spawned + movs.length}` : `Energy ${Math.floor(energy)}  ·  Lives ${lives}  ·  Left ${TOTAL - spawned + movs.length}`); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.4 : 0.7;
      if (rev) { const n = (l: number) => defs.filter((d) => d.l === l).reduce((s, d) => s + (d.k === 'shoot' ? 2 : 1), 0); const ls = [0, 1, 2, 3, 4].sort((a, b) => n(a) - n(b)); const l = ctx.rand() < 0.75 ? ls[0] : ls[1]; if (energy >= 5 && n(l) > 0) send(l, true); else if (energy >= (n(l) ? 7 : 2)) send(l, false); return; }
      const threat = [0, 1, 2, 3, 4].map((l) => movs.filter((m) => m.l === l).reduce((s, m) => s + m.hp, 0) - defs.filter((d) => d.l === l && d.k === 'shoot').length * 5 + ctx.rand() * (ctx.attract ? 1 : 4)); const l = threat.indexOf(Math.max(...threat)); const freeR = (from: number, to: number) => { for (let r = from; r >= to; r--) if (!at(l, r)) return r; return -1; };
      if (belt) { if (!queue.length) return; const k = queue[0]; const r = k === 'shoot' ? freeR(6, 3) : freeR(2, 1); if (r >= 0 && place(k, l, r)) queue.shift(); else { const l2 = Math.floor(ctx.rand() * L); for (let rr = 6; rr >= 0; rr--) if (!at(l2, rr)) { if (place(k, l2, rr)) queue.shift(); break; } } return; }
      const gens = defs.filter((d) => d.k === 'gen').length; if (kinds.includes('gen') && gens < 3 && tm < 25 && energy >= 3 && threat[l] < 6) { const gl = [0, 1, 2, 3, 4].find((q) => !at(q, 6)); if (gl !== undefined) { place('gen', gl, 6); return; } }
      if (energy >= 4) { const r = freeR(5, 3); if (r >= 0) { place('shoot', l, r); return; } } if (energy >= 6 && movs.some((m) => m.l === l && m.big)) { const r = freeR(2, 1); if (r >= 0) place(kinds.includes('mine') ? 'mine' : 'wall', l, r); } },
  };
}
