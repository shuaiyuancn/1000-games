import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, person, shuffle } from '../engine/kit';

// Lane Push. Your castle is at the bottom, the rival's at the top. Send units up the lane to break it.
//  castle-push    earn gold and send swords, archers and knights
//  card-push      units come from a hand of three cards, plus a fireball
//  age-push       pay to advance through three ages; every later unit is stronger
//  two-lane-push  two lanes: tap the lane you want the unit to take
//  robot-push     set armour, weapon and legs, then build that robot
interface Spec { n: string; cost: number; hp: number; dmg: number; range: number; sp: number; c: number; s: number; spell?: boolean; n3?: boolean }
interface Unit { side: number; lane: number; z: number; hp: number; spec: Spec; mul: number; cd: number; m: THREE.Group & { step(t: number): void } }
const SW: Spec = { n: 'Sword', cost: 3, hp: 10, dmg: 2, range: 0.75, sp: 1, c: P.sky, s: 0.75 }, AR: Spec = { n: 'Archer', cost: 5, hp: 6, dmg: 2, range: 2.7, sp: 0.9, c: P.mint, s: 0.7 }, KN: Spec = { n: 'Knight', cost: 8, hp: 28, dmg: 4, range: 0.85, sp: 0.7, c: P.grape, s: 1 };
const FIRE: Spec = { n: 'Fireball', cost: 4, hp: 0, dmg: 8, range: 0, sp: 0, c: P.coral, s: 0, spell: true }, SWARM: Spec = { ...SW, n: 'Trio', cost: 4, hp: 5, s: 0.55, n3: true };
export default function create(ctx: Ctx): Game {
  const { scene } = ctx, V = ctx.variant, cards = V === 'card-push', ages = V === 'age-push', two = V === 'two-lane-push', robo = V === 'robot-push', fx = new Fx(scene);
  scene.add(slab(60, 60, robo ? 0x5a5f6c : 0x79b868, -0.06)); const laneX = two ? [-2, 2] : [0]; for (const x of laneX) { const p = box(two ? 2.6 : 3.4, 0.1, 12.5, robo ? 0x7d828f : P.sand, 0.1); p.position.set(x, -0.04, 0); p.castShadow = false; scene.add(p); }
  const mkBase = (z: number, c: number) => { const g = new THREE.Group(), b = box(7, 1.2, 1.3, robo ? 0x8a8f9c : P.cream, 0.15); b.position.y = 0.6; g.add(b); for (const x of [-3, 0, 3]) { const t = cyl(0.6, 0.65, 1.8, robo ? 0x8a8f9c : P.cream, 8), r = cone(0.75, 0.8, c, 8); t.position.set(x, 0.9, 0); r.position.set(x, 2.2, 0); g.add(t, r); } g.position.z = z; scene.add(g); const bar = box(6, 0.18, 0.3, c, 0.05); bar.position.set(0, 0.2, z + (z > 0 ? -1.1 : 1.1)); scene.add(bar); return { g, bar }; };
  const BZ = 6.2, mine = mkBase(BZ, P.sky), theirs = mkBase(-BZ, P.coral); const baseHp = [70, 70]; // [mine, theirs]
  const units: Unit[] = []; let gold = 6, eGold = 4, tm = 0, over = false, useBot = false, botT = 0.6, lane = 0, age = 0, eAge = 0, eT = 2.5; const AGE_COST = [14, 26], MUL = [1, 1.6, 2.5], AGE_N = ['Stone', 'Iron', 'Star'];
  const parts = [1, 1, 1]; const roboSpec = (p: number[]): Spec => ({ n: 'Robot', cost: p[0] + p[1] + p[2], hp: [7, 16, 30][p[0] - 1], dmg: [1.5, 3, 4.5][p[1] - 1], range: p[1] === 3 ? 2.4 : 0.8, sp: 0.45 + p[2] * 0.3, c: [P.sand, P.sky, P.grape][p[0] - 1], s: 0.6 + p[0] * 0.15 });
  let deck: Spec[] = [], hand: Spec[] = []; const draw = () => { if (!deck.length) deck = shuffle([SW, SW, AR, AR, KN, KN, FIRE, SWARM, SWARM], ctx.rand); return deck.pop()!; }; if (cards) hand = [draw(), draw(), draw()];
  const add = (side: number, spec: Spec, ln: number, mul: number, dz = 0) => { const m = person(side > 0 ? spec.c : P.coral); m.scale.setScalar(spec.s * (1 + (mul - 1) * 0.15)); if (robo) { const h = box(0.5, 0.35, 0.5, side > 0 ? P.cream : P.ink, 0.05); h.position.y = 1.25; m.add(h); } else if (spec.range > 1.5) { const b = cyl(0.03, 0.03, 0.9, P.ink, 4); b.position.set(0.3, 0.7, -0.2); m.add(b); } else if (spec.hp > 20) { const sh = box(0.5, 0.6, 0.1, side > 0 ? P.sun : P.ink, 0.05); sh.position.set(0, 0.7, -0.3); m.add(sh); } if (mul > 2) { const st = ball(0.14, P.sun, 0); st.position.y = 1.7; m.add(st); }
    const z = side * (BZ - 1.2) + dz; m.position.set(laneX[ln] + (ctx.rand() - 0.5) * (two ? 1.4 : 2.2), 0, z); m.rotation.y = side > 0 ? Math.PI : 0; scene.add(m); units.push({ side, lane: ln, z, hp: spec.hp * mul, spec, mul, cd: 0, m }); };
  const cast = (side: number, spec: Spec, ln: number, mul: number) => { if (spec.spell) { const foes = units.filter((u) => u.side !== side); foes.forEach((u) => { u.hp -= spec.dmg; fx.burst(u.m.position.x, 0.6, u.z, P.coral, 6); }); ctx.sfx('thud'); ctx.stage.shake(0.2, 0.2); } else if (spec.n3) for (let i = 0; i < 3; i++) add(side, spec, ln, mul, side * i * 0.4); else add(side, spec, ln, mul); };
  const buy = (spec: Spec, ln = lane): boolean => { if (over || gold < spec.cost) { ctx.sfx('hit', 0.6); return false; } gold -= spec.cost; cast(1, spec, ln, MUL[age]); ctx.sfx('pop'); return true; };
  const press = (id: string) => { const i = 'abcd'.indexOf(id); if (over) return;
    if (cards) { if (hand[i] && buy(hand[i])) hand[i] = draw(); }
    else if (ages) { if (i === 2) { if (age < 2 && gold >= AGE_COST[age]) { gold -= AGE_COST[age]; age++; ctx.sfx('win'); ctx.toast(`${AGE_N[age]} age`); fx.burst(0, 1.5, BZ, P.sun, 16); } else ctx.sfx('hit', 0.6); } else buy(i ? KN : SW); }
    else if (robo) { if (i < 3) { parts[i] = parts[i] % 3 + 1; ctx.sfx('tap'); } else buy(roboSpec(parts)); }
    else if (two) { sel = i; ctx.sfx('tap'); } else buy([SW, AR, KN][i]); };
  let sel = 0; const btn = ctx.buttons(robo ? [{ id: 'a', label: '' }, { id: 'b', label: '' }, { id: 'c', label: '' }, { id: 'd', label: '' }] : [{ id: 'a', label: '' }, { id: 'b', label: '' }, { id: 'c', label: '' }], (id) => { if (!useBot) press(id); });
  const finish = (won: boolean) => { if (over) return; over = true; if (won) { ctx.sfx('win'); ctx.addScore(200 + Math.round(baseHp[0]) * 3); fx.burst(0, 1.5, -BZ, P.sun, 30, 7); } else ctx.sfx('lose'); ctx.end({ won, note: won ? `Rival castle broken in ${Math.round(tm)} seconds.` : 'Your castle fell.' }); };
  const enemyTurn = () => { const opts = robo ? [roboSpec([1 + Math.floor(ctx.rand() * 3), 1 + Math.floor(ctx.rand() * 3), 1 + Math.floor(ctx.rand() * 3)])] : cards ? [SW, AR, KN, SWARM] : ages ? [SW, KN] : [SW, AR, KN]; const s = opts[Math.floor(ctx.rand() * opts.length)]; if (eGold >= s.cost) { eGold -= s.cost; const ln = two ? (units.filter((u) => u.side < 0 && u.lane === 0).length <= units.filter((u) => u.side < 0 && u.lane === 1).length ? 0 : 1) : 0; cast(-1, s, two && ctx.rand() < 0.3 ? 1 - ln : ln, MUL[eAge]); } };
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; ctx.stage.setView({ target: [0, 0, 0.4], dir: [0, 1, 0.6], width: 8.6, height: 15.5 }); ctx.stage.shadowArea(12, 0, 0, 0);
      mine.bar.scale.x = Math.max(0.01, baseHp[0] / 70); theirs.bar.scale.x = Math.max(0.01, baseHp[1] / 70);
      if (cards) hand.forEach((h, i) => btn.set('abc'[i], { label: h.n, sub: String(h.cost), disabled: gold < h.cost }));
      else if (ages) { btn.set('a', { label: 'Fighter', sub: '3', disabled: gold < 3 }); btn.set('b', { label: 'Champion', sub: '8', disabled: gold < 8 }); btn.set('c', { label: age < 2 ? `${AGE_N[age + 1]} age` : 'Top age', sub: age < 2 ? String(AGE_COST[age]) : '', disabled: age >= 2 || gold < AGE_COST[age] }); }
      else if (robo) { ['Armour', 'Weapon', 'Legs'].forEach((n, i) => btn.set('abc'[i], { label: n, sub: '●'.repeat(parts[i]) })); const c = roboSpec(parts).cost; btn.set('d', { label: 'Build', sub: String(c), disabled: gold < c }); }
      else [SW, AR, KN].forEach((s, i) => btn.set('abc'[i], { label: s.n, sub: String(s.cost), disabled: gold < s.cost, active: two && sel === i }));
      if (over) return; tm += dt; const inc = dt * (0.95 + Math.min(0.6, tm / 120)); gold = Math.min(30, gold + inc); eGold += inc * (ctx.attract ? 0.8 : 1);
      if (ages && ((eAge === 0 && tm > 40) || (eAge === 1 && tm > 85))) { eAge++; ctx.toast(`Rival reaches the ${AGE_N[eAge].toLowerCase()} age`); }
      eT -= dt; if (eT <= 0) { eT = 0.8 + ctx.rand() * 1.4; enemyTurn(); }
      for (const u of units) { u.cd -= dt; const foes = units.filter((o) => o.side !== u.side && o.lane === u.lane && o.hp > 0); let tgt: Unit | null = null, bd = 1e9; for (const o of foes) { const d = Math.abs(o.z - u.z); if (d < bd) { bd = d; tgt = o; } } const baseZ = -u.side * (BZ - 0.9), bdist = Math.abs(baseZ - u.z);
        if (tgt && bd <= u.spec.range) { if (u.cd <= 0) { u.cd = 0.7; tgt.hp -= u.spec.dmg * u.mul; ctx.sfx(u.spec.range > 1.5 ? 'shoot' : 'blip', 0.4); if (u.spec.range > 1.5) fx.burst(tgt.m.position.x, 0.6, tgt.z, P.cream, 2, 2); } }
        else if (bdist <= Math.max(0.5, u.spec.range)) { if (u.cd <= 0) { u.cd = 0.7; const d = u.spec.dmg * u.mul; baseHp[u.side > 0 ? 1 : 0] -= d; if (u.side > 0) ctx.addScore(Math.round(d * 5)); ctx.sfx('thud', 0.7); fx.burst(u.m.position.x, 0.8, baseZ - u.side * 0.4, P.cream, 3); } }
        else { u.z -= u.side * u.spec.sp * dt; u.m.step(tm * 9 * u.spec.sp + u.m.position.x); } u.m.position.z = u.z; }
      for (const u of units.slice()) if (u.hp <= 0) { scene.remove(u.m); units.splice(units.indexOf(u), 1); fx.burst(u.m.position.x, 0.5, u.z, u.side > 0 ? P.sky : P.coral, 6); if (u.side < 0) { ctx.addScore(10); gold = Math.min(30, gold + 1); } else eGold += 0.5; }
      if (baseHp[1] <= 0) finish(true); else if (baseHp[0] <= 0) finish(false);
      if (!useBot && two && inp.tap) { const p = inp.ground(0); if (p && Math.abs(p.z) < BZ) { lane = p.x < 0 ? 0 : 1; buy([SW, AR, KN][sel]); } }
      ctx.info(`Gold ${Math.floor(gold)}  ·  You ${Math.max(0, Math.ceil(baseHp[0]))}  ·  Rival ${Math.max(0, Math.ceil(baseHp[1]))}`); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0) return; botT = ctx.attract ? 0.5 : 0.9; const mineN = units.filter((u) => u.side > 0).length, foeN = units.filter((u) => u.side < 0).length;
      if (cards) { const i = hand.findIndex((h) => gold >= h.cost && (!h.spell || foeN >= 2)); if (i >= 0) press('abc'[i]); return; }
      if (ages) { if (age < 2 && gold >= AGE_COST[age] && mineN >= foeN) press('c'); else if (gold >= 8 && (age < 2 ? gold >= AGE_COST[age] * 0.5 + 8 || foeN > mineN : true)) press('b'); else if (foeN > mineN + 1 && gold >= 3) press('a'); return; }
      if (robo) { if (ctx.rand() < 0.3) press('abc'[Math.floor(ctx.rand() * 3)]); else if (gold >= roboSpec(parts).cost) press('d'); return; }
      const want = ctx.rand() < 0.4 ? KN : ctx.rand() < 0.5 ? AR : SW; if (gold < want.cost) return; if (two) { const f = [0, 1].map((l) => units.filter((u) => u.side < 0 && u.lane === l).length - units.filter((u) => u.side > 0 && u.lane === l).length); lane = f[0] === f[1] ? Math.floor(ctx.rand() * 2) : f[0] > f[1] ? 0 : 1; buy(want, lane); } else buy(want); },
  };
}
