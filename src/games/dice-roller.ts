import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, banner, label, setBanner, setLabel } from '../engine/kit';

// Dice Roller. Roll, keep what helps, and roll again.
//  five-dice-lodge  three rolls a turn to fill a seven-line score sheet
//  pig-pen          keep rolling to grow the pot, but a one loses it
//  dice-farm        breed and trade animals up to a cow before the rolls run out
//  dice-knights     swords, shields and hearts against four knights
//  dice-builder     spend what you roll on better faces
export default function create(ctx: Ctx): Game { const V = ctx.variant; return V === 'pig-pen' ? pig(ctx) : V === 'dice-farm' ? farm(ctx) : V === 'dice-knights' ? knights(ctx) : V === 'dice-builder' ? builder(ctx) : lodge(ctx); }
interface Die { g: THREE.Group; l: THREE.Mesh; b: THREE.Mesh; v: number; held: boolean; spin: number }
const mkDie = (scene: THREE.Scene, c: number = P.cream, s = 1.1): Die => { const g = new THREE.Group(), b = box(s, s, s, mat(c), 0.16), l = label('', s * 0.8, '#2b2540'); b.material = (b.material as THREE.Material).clone(); b.position.y = s / 2; l.position.y = s + 0.01; g.add(b, l); scene.add(g); return { g, l, b, v: 1, held: false, spin: 0 }; };
const face = (d: Die, t: string, col = '#2b2540') => setLabel(d.l, t, col), tint = (d: Die, c: number) => (d.b.material as THREE.MeshStandardMaterial).color.set(c);
const spinDice = (ds: Die[], dt: number) => { for (const d of ds) { d.spin = Math.max(0, d.spin - dt); d.g.rotation.y = d.spin * 14; d.g.position.y = Math.sin(Math.min(1, d.spin / 0.35) * Math.PI) * 0.6 + (d.held ? 0.25 : 0); } };
const d6 = (ctx: Ctx) => 1 + Math.floor(ctx.rand() * 6), view = (ctx: Ctx, dz = 0.4) => { ctx.stage.setView({ target: [0, 0, dz], dir: [0, 1, 0.42], width: 9, height: 14.5 }); ctx.stage.shadowArea(13, 0, 0, dz); };
function lodge(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x6b4a2f, -0.03)); const dice = Array.from({ length: 5 }, () => mkDie(scene)), CAT = ['Low (1, 2, 3)', 'High (4, 5, 6)', 'Three alike', 'Full house', 'Straight', 'Five alike', 'Chance'];
  const cnt = (v: number[]) => { const c = Array(7).fill(0); v.forEach((x) => c[x]++); return c; }, sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
  const pts = (k: number, v: number[]) => { const c = cnt(v), mx = Math.max(...c), s = [...new Set(v)].sort().join(''); return k === 0 ? sum(v.filter((x) => x <= 3)) : k === 1 ? sum(v.filter((x) => x >= 4)) : k === 2 ? (mx >= 3 ? sum(v) : 0) : k === 3 ? (c.includes(3) && c.includes(2) ? 25 : 0) : k === 4 ? (s === '12345' || s === '23456' ? 30 : 0) : k === 5 ? (mx === 5 ? 50 : 0) : sum(v); };
  const used: (number | null)[] = Array(7).fill(null), rows = CAT.map((n, k) => { const t = box(7.6, 0.1, 0.78, mat(0xd9c8a8), 0.06); t.material = (t.material as THREE.Material).clone(); t.position.set(0, 0, -5 + k * 0.86); t.castShadow = false; scene.add(t); const b = label('', 0.7, '#2b2540'), nm = wide(n); nm.position.set(-3.5 + nm.scale.x / 2, 0.07, -5 + k * 0.86); b.position.set(3.1, 0.07, -5 + k * 0.86); scene.add(nm, b); return { t, b }; });
  let rolls = 0, over = false, useBot = false, botT = 0.7, turn = 0; const vals = () => dice.map((d) => d.v);
  const roll = () => { if (over || rolls >= 3) return; for (const d of dice) if (!d.held || rolls === 0) { d.v = d6(ctx); d.spin = 0.35 + ctx.rand() * 0.15; d.held = false; face(d, String(d.v)); } rolls++; ctx.sfx('thud', 1.2); };
  const take = (k: number) => { if (over || rolls === 0 || used[k] !== null) { ctx.sfx('hit', 0.6); return; } const p = pts(k, vals()); used[k] = p; ctx.addScore(p); ctx.sfx(p ? 'coin' : 'blip'); if (p >= 25) fx.burst(0, 0.5, 2, P.sun, 14); rolls = 0; turn++; dice.forEach((d) => { d.held = false; face(d, ''); }); if (turn >= 7) { over = true; const won = ctx.score >= 110; if (won) ctx.sfx('win'); ctx.end({ won, note: `Sheet filled for ${ctx.score}. 110 wins.` }); } };
  const btn = ctx.buttons([{ id: 'roll', label: 'Roll' }], () => { if (!useBot) roll(); });
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; view(ctx, 0.2); dice.forEach((d, i) => { d.g.position.x = (i - 2) * 1.5; d.g.position.z = 3.4; tint(d, d.held ? P.sun : P.cream); }); spinDice(dice, dt);
      rows.forEach((r, k) => { setLabel(r.b, used[k] !== null ? String(used[k]) : rolls ? String(pts(k, vals())) : '', used[k] !== null ? '#2b2540' : '#2f8fd8'); (r.t.material as THREE.MeshStandardMaterial).color.set(used[k] !== null ? 0x9a8a72 : 0xd9c8a8); }); btn.set('roll', { label: rolls >= 3 ? 'Pick a line' : `Roll (${3 - rolls})`, disabled: rolls >= 3 });
      if (over) return; if (!useBot && inp.tap) { const p = inp.ground(0.1); if (p) { if (p.z > 2.4 && rolls > 0) { const i = Math.round(p.x / 1.5 + 2); if (i >= 0 && i < 5) { dice[i].held = !dice[i].held; ctx.sfx('tap'); } } else { const k = Math.round((p.z + 5) / 0.86); if (k >= 0 && k < 7 && Math.abs(p.x) < 3.9) take(k); } } }
      ctx.info(`Turn ${Math.min(7, turn + 1)}/7  ·  Target 110`); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0 || dice.some((d) => d.spin > 0)) return; botT = 0.5; if (rolls === 0) { roll(); return; } const c = cnt(vals()), top = c.indexOf(Math.max(...c)); if (rolls < 3 && Math.max(...c) < 5) { dice.forEach((d) => (d.held = d.v === top)); roll(); return; } let bk = -1, bs = -1; for (let k = 0; k < 7; k++) if (used[k] === null) { const s = pts(k, vals()) - (k === 6 ? 8 : 0) + ctx.rand(); if (s > bs) { bs = s; bk = k; } } take(bk); },
  };
}
const wide = (text: string) => banner(text, 0.5, '#2b2540');
function pig(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene), GOAL = 60; scene.add(slab(60, 60, 0x8a5a6a, -0.03)); const die = mkDie(scene, P.cream, 1.8), bars = [0, 1].map((p) => { const bk = box(1, 0.2, 8.2, 0x2b2540, 0.1), f = box(0.8, 0.3, 1, p ? P.coral : P.sky, 0.1); bk.position.set(p ? 3.4 : -3.4, 0, -0.5); f.position.set(p ? 3.4 : -3.4, 0.1, 0); bk.castShadow = false; scene.add(bk, f); return f; });
  const tot = [0, 0]; let pot = 0, turn = 0, over = false, useBot = false, botT = 0.7, aiT = 0.9;
  const bank = () => { if (over || !pot) return; tot[turn] += pot; if (turn === 0) ctx.addScore(pot * 5); pot = 0; ctx.sfx('coin'); if (tot[turn] >= GOAL) { over = true; const won = turn === 0; if (won) { ctx.addScore(300); ctx.sfx('win'); } ctx.end({ won, note: won ? `First to ${GOAL}.` : `The rival reached ${GOAL}. You had ${tot[0]}.` }); return; } turn = 1 - turn; aiT = 0.9; };
  const roll = () => { if (over || die.spin > 0) return; die.v = d6(ctx); die.spin = 0.4; face(die, String(die.v), die.v === 1 ? '#d83a3f' : '#2b2540'); ctx.sfx('thud', 1.2); if (die.v === 1) { pot = 0; ctx.sfx('hit'); ctx.toast(turn === 0 ? 'A one! Pot lost' : 'Rival rolls a one'); turn = 1 - turn; aiT = 1.1; } else pot += die.v; };
  const btn = ctx.buttons([{ id: 'roll', label: 'Roll' }, { id: 'bank', label: 'Bank' }], (id) => { if (useBot || turn !== 0) return; if (id === 'roll') roll(); else bank(); });
  return {
    update(dt) { fx.update(dt); view(ctx, 0); die.g.position.set(0, 0, 0); spinDice([die], dt); bars.forEach((f, p) => { const h = Math.min(1, tot[p] / GOAL) * 8; f.scale.z = Math.max(0.05, h); f.position.z = 3.6 - h / 2; }); btn.set('roll', { disabled: turn !== 0 }); btn.set('bank', { label: `Bank ${pot}`, disabled: turn !== 0 || !pot });
      if (over) return; if (turn === 1) { aiT -= dt; if (aiT <= 0 && die.spin <= 0) { aiT = 0.7; if (pot >= 14 || tot[1] + pot >= GOAL) bank(); else roll(); } }
      ctx.info(`You ${tot[0]}  ·  Rival ${tot[1]}  ·  Pot ${pot}`); },
    bot(dt) { useBot = true; if (over || turn !== 0) return; botT -= dt; if (botT > 0 || die.spin > 0) return; botT = 0.5; if (pot >= (ctx.attract ? 16 : 10 + Math.floor(ctx.rand() * 14)) || tot[0] + pot >= GOAL) bank(); else roll(); },
  };
}
function farm(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x4a7a4a, -0.03)); const A = ['Rabbit', 'Sheep', 'Pig', 'Cow'], AC = [P.cream, P.white, P.rose, 0x8a6f58], F1 = [0, 0, 0, 1, 2, 4], F2 = [0, 0, 0, 1, 1, 5], FN = ['Rabbit', 'Sheep', 'Pig', 'Cow', 'Fox', 'Wolf'], dice = [mkDie(scene, P.sun, 1.5), mkDie(scene, P.sky, 1.5)];
  const own = [1, 0, 0, 0], pens = A.map((n, k) => { const t = box(1.9, 0.12, 2.6, mat(0x6b9a5a), 0.1); t.position.set((k - 1.5) * 2.05, 0, -3.2); t.castShadow = false; scene.add(t); const nm = banner(n, 0.42); nm.position.set((k - 1.5) * 2.05, 0.08, -1.6); scene.add(nm); const c = label('1', 0.9, '#ffffff'); c.position.set((k - 1.5) * 2.05, 0.08, -4.9); scene.add(c); const a = ball(0.5 + k * 0.08, AC[k], 1); a.position.set((k - 1.5) * 2.05, 0.6, -3.2); scene.add(a); return { c, a }; });
  let rolls = 28, over = false, useBot = false, botT = 0.7; const RATE = [6, 2, 3];
  const trade = () => { if (over) return; for (let k = 2; k >= 0; k--) if (own[k] >= RATE[k] + (k === 0 ? 1 : own[k + 1] ? 0 : 0) && (own[k] - RATE[k] >= 1 || own[k + 1] > 0 || k > 0)) { own[k] -= RATE[k]; own[k + 1]++; ctx.sfx('coin'); ctx.addScore(20 * (k + 1)); ctx.toast(`${RATE[k]} ${['rabbits', 'sheep', 'pigs'][k]} for a ${A[k + 1].toLowerCase()}`); check(); return; } ctx.sfx('hit', 0.6); };
  const canTrade = () => [2, 1, 0].some((k) => own[k] >= RATE[k]);
  const check = () => { if (own.every((n) => n > 0)) { over = true; ctx.addScore(300 + rolls * 10); ctx.sfx('win'); ctx.end({ won: true, note: `One of each with ${rolls} rolls to spare.` }); } else if (rolls <= 0 && !canTrade()) { over = true; ctx.end({ won: false, note: `Out of rolls. Missing: ${A.filter((_, k) => !own[k]).join(', ').toLowerCase()}.` }); } };
  const roll = () => { if (over || rolls <= 0 || dice[0].spin > 0) return; rolls--; const a = F1[Math.floor(ctx.rand() * 6)], b = F2[Math.floor(ctx.rand() * 6)]; [a, b].forEach((f, i) => { dice[i].spin = 0.4; face(dice[i], FN[f][0], f >= 4 ? '#d83a3f' : '#2b2540'); }); ctx.sfx('thud', 1.2); const got = [0, 0, 0, 0]; for (const f of [a, b]) if (f < 4) got[f]++; for (let k = 0; k < 4; k++) if (got[k]) { const add = Math.floor((own[k] + got[k]) / 2); own[k] += add; if (add) ctx.addScore(add * (k + 1) * 3); } if (a === 4) { if (own[0] > 1) { own[0] = 1; ctx.toast('Fox! Only one rabbit left'); ctx.sfx('hit'); } } if (b === 5) { if (own[1] + own[2] > 0) { own[1] = 0; own[2] = 0; ctx.toast('Wolf! Sheep and pigs gone'); ctx.sfx('hit'); } } check(); };
  const btn = ctx.buttons([{ id: 'roll', label: 'Roll' }, { id: 'trade', label: 'Trade up' }], (id) => { if (useBot) return; if (id === 'roll') roll(); else trade(); });
  return {
    update(dt) { fx.update(dt); view(ctx, 0); dice.forEach((d, i) => { d.g.position.x = (i - 0.5) * 2.4; d.g.position.z = 2.6; }); spinDice(dice, dt); pens.forEach((p, k) => { setLabel(p.c, String(own[k]), '#ffffff'); p.a.visible = own[k] > 0; }); btn.set('roll', { label: `Roll (${rolls})`, disabled: rolls <= 0 }); btn.set('trade', { disabled: !canTrade() });
      if (over) return; ctx.info('Own one of each animal'); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0 || dice[0].spin > 0) return; botT = 0.4; const want = (own[2] >= 3 && !own[3]) || (own[1] >= 3) || (own[1] >= 2 && !own[2] && own[1] > 2) || own[0] >= 9 || (rolls <= 0 && canTrade()) || (own[0] >= 7 && !own[1]) || (own[1] === 2 && !own[2] && own[3] > 0) || (own[2] >= 4); if (want && canTrade()) trade(); else if (rolls > 0) roll(); else trade(); },
  };
}
function knights(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x3b3350, -0.03)); const dice = Array.from({ length: 5 }, () => mkDie(scene)), SYM = ['', '⚔', '⚔', '⚔', '⛨', '⛨', '♥'], FOE = [{ n: 'Squire', hp: 10, at: 3 }, { n: 'Knight', hp: 14, at: 4 }, { n: 'Captain', hp: 18, at: 5 }, { n: 'Champion', hp: 24, at: 6 }];
  const foe = new THREE.Group(), fb = box(1.4, 1.8, 1, 0x8a8a96, 0.2), fh = ball(0.55, 0x8a8a96, 1), pl = box(0.3, 0.6, 0.3, P.coral, 0.05); fb.position.y = 0.9; fh.position.y = 2.2; pl.position.y = 2.9; foe.add(fb, fh, pl); foe.position.set(0, 0, -3.6); scene.add(foe);
  let hp = 24, k = 0, fhp = FOE[0].hp, rolls = 0, over = false, useBot = false, botT = 0.7, wait = 0;
  const roll = () => { if (over || rolls >= 2 || wait > 0) return; for (const d of dice) if (!d.held || rolls === 0) { d.v = d6(ctx); d.spin = 0.35 + ctx.rand() * 0.15; d.held = false; face(d, SYM[d.v], d.v === 6 ? '#d83a3f' : d.v >= 4 ? '#2f8fd8' : '#2b2540'); } rolls++; ctx.sfx('thud', 1.2); };
  const fight = () => { if (over || rolls === 0 || wait > 0) return; const sw = dice.filter((d) => d.v <= 3).length, sh = dice.filter((d) => d.v === 4 || d.v === 5).length, he = dice.filter((d) => d.v === 6).length, dmg = sw >= 3 ? sw * 2 : sw, f = FOE[k]; fhp -= dmg; hp = Math.min(24, hp + he * 2); ctx.addScore(dmg * 10); if (dmg) { fx.burst(0, 1.5, -3.4, P.sun, 6 + dmg * 2); ctx.sfx('shoot'); } foe.scale.setScalar(1.15);
    if (fhp <= 0) { ctx.addScore(100); ctx.toast(`The ${f.n} yields`); k++; if (k >= 4) { over = true; ctx.addScore(hp * 10); ctx.sfx('win'); ctx.end({ won: true, note: `All four beaten with ${hp} health left.` }); return; } fhp = FOE[k].hp; } else { const back = Math.max(0, f.at - sh * 2); hp -= back; if (back) { ctx.sfx('hit'); ctx.stage.shake(0.15, 0.15); } ctx.toast(`You deal ${dmg}, take ${back}`); if (hp <= 0) { over = true; ctx.end({ won: false, note: `Beaten by the ${f.n}.` }); return; } } rolls = 0; wait = 0.7; dice.forEach((d) => { d.held = false; }); };
  const btn = ctx.buttons([{ id: 'roll', label: 'Roll' }, { id: 'fight', label: 'Fight' }], (id) => { if (useBot) return; if (id === 'roll') roll(); else fight(); });
  return {
    update(dt) { fx.update(dt); const inp = ctx.input; view(ctx, 0); wait -= dt; dice.forEach((d, i) => { d.g.position.x = (i - 2) * 1.5; d.g.position.z = 3; tint(d, d.held ? P.sun : P.cream); if (rolls === 0) face(d, ''); }); spinDice(dice, dt); foe.scale.lerp(new THREE.Vector3(1, 1, 1).multiplyScalar(0.8 + k * 0.12), Math.min(1, dt * 6)); btn.set('roll', { label: rolls === 0 ? 'Roll' : 'Roll again', disabled: rolls >= 2 }); btn.set('fight', { disabled: rolls === 0 });
      if (over) return; if (!useBot && inp.tap && rolls > 0) { const p = inp.ground(0.1); if (p && p.z > 2) { const i = Math.round(p.x / 1.5 + 2); if (i >= 0 && i < 5) { dice[i].held = !dice[i].held; ctx.sfx('tap'); } } }
      ctx.info(`You ${hp}  ·  ${FOE[Math.min(3, k)].n} ${Math.max(0, fhp)} (hits ${FOE[Math.min(3, k)].at})`); },
    bot(dt) { useBot = true; if (over || wait > 0) return; botT -= dt; if (botT > 0 || dice.some((d) => d.spin > 0)) return; botT = 0.45; if (rolls === 0) roll(); else if (rolls === 1 && (ctx.attract || ctx.rand() < 0.7)) { dice.forEach((d) => (d.held = d.v <= 3 || (d.v === 6 && hp < 14))); if (dice.every((d) => d.held)) fight(); else roll(); } else fight(); },
  };
}
function builder(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene), ROUNDS = 12, TARGET = 105; scene.add(slab(60, 60, 0x2f5a6b, -0.03)); const dice = Array.from({ length: 3 }, (_, i) => mkDie(scene, [P.coral, P.sun, P.sky][i], 1.5)), faces = dice.map(() => [1, 1, 2, 2, 3, 3]), strips = dice.map((_, i) => { const l = banner('1 1 2 2 3 3', 0.46); l.position.set((i - 1) * 2.7, 0.05, -1.2); scene.add(l); return l; });
  let coins = 0, round = 0, rolled = false, over = false, useBot = false, botT = 0.7; const cost = (i: number) => Math.min(...faces[i]) * 2 + 2;
  const roll = () => { if (over || rolled || dice[0].spin > 0) return; let s = 0; dice.forEach((d, i) => { d.v = faces[i][Math.floor(ctx.rand() * 6)]; d.spin = 0.4; face(d, String(d.v)); s += d.v; }); coins += s; ctx.addScore(s); rolled = true; ctx.sfx('thud', 1.2); };
  const next = () => { if (over || !rolled) return; rolled = false; round++; if (round >= ROUNDS) { over = true; const won = ctx.score >= TARGET; if (won) ctx.sfx('win'); ctx.end({ won, note: `${ctx.score} points in ${ROUNDS} rounds. ${TARGET} wins.` }); } else roll(); };
  const buy = (i: number) => { if (over || coins < cost(i)) { ctx.sfx('hit', 0.6); return; } coins -= cost(i); const f = faces[i], k = f.indexOf(Math.min(...f)); f[k] += 2; f.sort((a, b) => a - b); ctx.sfx('coin'); fx.burst((i - 1) * 2.7, 0.8, 1, P.sun, 8); };
  const btn = ctx.buttons([{ id: 'b0', label: '' }, { id: 'b1', label: '' }, { id: 'b2', label: '' }, { id: 'next', label: 'Next' }], (id) => { if (useBot) return; if (id === 'next') next(); else buy(Number(id[1])); });
  roll();
  return {
    update(dt) { fx.update(dt); view(ctx, 0); dice.forEach((d, i) => { d.g.position.x = (i - 1) * 2.7; d.g.position.z = 1; setBanner(strips[i], faces[i].join(' ')); btn.set('b' + i, { label: `+2 for ${cost(i)}`, disabled: coins < cost(i) }); }); spinDice(dice, dt); btn.set('next', { label: round >= ROUNDS - 1 ? 'Finish' : 'Next roll', disabled: !rolled });
      if (over) return; ctx.info(`Round ${Math.min(ROUNDS, round + 1)}/${ROUNDS}  ·  Coins ${coins}  ·  Target ${TARGET}`); },
    bot(dt) { useBot = true; if (over) return; botT -= dt; if (botT > 0 || dice[0].spin > 0) return; botT = 0.35; if (!rolled) { roll(); return; } const can = [0, 1, 2].filter((i) => coins >= cost(i)).sort((a, b) => cost(a) - cost(b)); if (can.length && round < ROUNDS - 2 && (ctx.attract || ctx.rand() < 0.85)) buy(can[0]); else next(); },
  };
}
