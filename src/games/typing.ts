import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, banner, setBanner, person, pickOne } from '../engine/kit';
import { Keys, W3, W4, W5 } from '../engine/words';

// Typing. Use a real keyboard or the keys on screen.
//  meteor-typing  type the falling words before they land
//  typing-race    every letter moves your car: beat two rivals
//  typing-chef    type each recipe step before it burns
//  ghost-typing   the word vanishes: type it from memory
//  code-keeper    type the symbols exactly, or start that code again
const tag = (text: string, h: number, x: number, y: number, z: number, parent: THREE.Object3D, color = '#ffffff') => { const b = banner(text, h, color); b.position.set(x, y, z); b.rotation.x = -0.75; parent.add(b); return b; };
const view = (ctx: Ctx) => { ctx.stage.setView({ target: [0, 0, -0.4], dir: [0, 1, 0.55], width: 9.4, height: 14.6 }); ctx.stage.shadowArea(14, 0, 0, 0); };
export default function create(ctx: Ctx): Game { const v = ctx.variant; return v === 'typing-race' ? race(ctx) : v === 'typing-chef' ? chef(ctx) : v === 'ghost-typing' ? ghost(ctx) : v === 'code-keeper' ? code(ctx) : meteor(ctx); }
const typist = (ctx: Ctx, next: () => string | null, key: (ch: string) => void, rate = 0.16) => { let t = 0.8; return (dt: number) => { t -= dt; if (t > 0) return; t = (ctx.attract ? rate : rate * 1.5) * (0.7 + ctx.rand() * 0.6); const ch = next(); if (!ch) return; key(!ctx.attract && ctx.rand() < 0.03 ? (ch === 'Q' ? 'Z' : 'Q') : ch); }; };

function meteor(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x2b2540, -0.05)); const keys = new Keys(scene, 3.5, ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']); for (let i = 0; i < 7; i++) { const b = box(1, 0.5 + (i % 3) * 0.35, 0.7, [P.sky, P.grape, P.rose][i % 3], 0.08); b.position.set((i - 3) * 1.3, 0.3, 2.3); scene.add(b); }
  interface M { w: string; i: number; x: number; z: number; sp: number; b: THREE.Mesh; rock: THREE.Mesh } let ms: M[] = [], act: M | null = null, spawn = 0.5, time = 0, lives = 3, over = false, useBot = false; const GOAL = 60;
  const key = (ch: string) => { if (over) return; if (!act) act = ms.filter((m) => m.w[0] === ch).sort((a, b) => b.z - a.z)[0] ?? null; if (!act || act.w[act.i] !== ch) { ctx.sfx('hit', 0.5); return; } act.i++; ctx.addScore(10); ctx.sfx('tap', 1 + act.i * 0.08); if (act.i >= act.w.length) { fx.burst(act.x, 0.6, act.z, P.sun, 12); ctx.sfx('pop'); scene.remove(act.b, act.rock); ms.splice(ms.indexOf(act), 1); act = null; } };
  const bot = typist(ctx, () => { const m = act ?? ms.slice().sort((a, b) => b.z - a.z)[0]; return m ? m.w[m.i] : null; }, key, 0.14);
  return {
    update(dt) { fx.update(dt); view(ctx); ctx.info(`Cities ${'■'.repeat(Math.max(0, lives))}  ·  ${Math.max(0, Math.ceil(GOAL - time))}s`); if (over) return; time += dt; if (time >= GOAL) { over = true; ctx.addScore(lives * 100); ctx.sfx('win'); ctx.end({ won: true, note: `The town is safe with ${lives} of 3 shields left.` }); return; }
      spawn -= dt; if (spawn <= 0) { spawn = Math.max(1.1, 2.4 - time * 0.02); const w = pickOne(time < 15 ? W3 : time < 35 ? W4 : ctx.rand() < 0.5 ? W4 : W5, ctx.rand); if (!ms.some((m) => m.w[0] === w[0])) { const x = (ctx.rand() - 0.5) * 5, b = tag(w, 1.2, x, 1, -7.6, scene), rock = ball(0.35, 0x8a6a55, 0); rock.position.set(x, 0.4, -8); scene.add(rock); ms.push({ w, i: 0, x, z: -7.6, sp: 0.75 + time * 0.008, b, rock }); } }
      for (const m of ms.slice()) { m.z += m.sp * dt; m.b.position.z = m.z; m.rock.position.z = m.z - 0.5; m.rock.rotation.x += dt * 2; setBanner(m.b, m.w.slice(m.i), m === act ? '#ffe08a' : '#ffffff'); if (m.z > 2) { lives--; ctx.sfx('hit'); ctx.stage.shake(0.3, 0.3); fx.burst(m.x, 0.5, 2.2, P.coral, 14); scene.remove(m.b, m.rock); ms.splice(ms.indexOf(m), 1); if (act === m) act = null; if (lives <= 0) { over = true; ctx.sfx('lose'); ctx.end({ won: ctx.score > 0 ? undefined : false, note: `The town fell after ${Math.floor(time)} seconds.` }); return; } } }
      if (!useBot) { const k = keys.poll(ctx.input); if (k) key(k); } },
    bot(dt) { useBot = true; if (!over) bot(dt); },
  };
}

function race(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x4f8f5f, -0.05)); const keys = new Keys(scene, 3.5, ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']), road = box(8.6, 0.06, 9.6, 0x4a4f5f, 0.05); road.position.set(0, 0, -2.8); const fin = box(8.6, 0.08, 0.4, P.white, 0); fin.position.set(0, 0.02, -7.2); scene.add(road, fin);
  const words = Array.from({ length: 12 }, (_, i) => pickOne(i % 3 === 2 ? W5 : W4, ctx.rand)), total = words.join('').length, cars = [P.grape, P.sun, P.sky].map((c, i) => { const g = new THREE.Group(), b = box(0.9, 0.4, 1.5, c, 0.15), t = box(0.7, 0.3, 0.7, P.white, 0.1); b.position.y = 0.35; t.position.set(0, 0.7, 0.1); g.add(b, t); g.position.set((i - 1) * 2.8, 0, 1.6); scene.add(g); return g; }), prog = [0, 0, 0], RATE = [1.5, 0, 2.1], big = tag('', 1.2, 0, 1.4, -2.6, scene), nextB = tag('', 0.6, 0, 1.2, -4.4, scene, '#d6e6d9');
  let wi = 0, li = 0, started = false, over = false, useBot = false, place = 0; const key = (ch: string) => { if (over || wi >= words.length) return; started = true; if (words[wi][li] !== ch) { ctx.sfx('hit', 0.5); prog[1] = Math.max(0, prog[1] - 0.3); return; } li++; prog[1]++; ctx.addScore(5); ctx.sfx('tap', 1.2); if (li >= words[wi].length) { wi++; li = 0; ctx.sfx('pop'); } };
  const bot = typist(ctx, () => words[wi]?.[li] ?? null, key, 0.2);
  return {
    update(dt) { fx.update(dt); view(ctx); cars.forEach((c, i) => { const z = 1.6 - (prog[i] / total) * 8.6; c.position.z += (z - c.position.z) * Math.min(1, dt * 8); }); setBanner(big, wi < words.length ? words[wi].slice(li) : 'DONE', '#ffe08a'); setBanner(nextB, words[wi + 1] ? `next: ${words[wi + 1]}` : ' ', '#d6e6d9'); ctx.info(`Word ${Math.min(12, wi + 1)}/12`); if (over) return; if (started) [0, 2].forEach((i) => { if (prog[i] < total) { prog[i] = Math.min(total, prog[i] + RATE[i] * dt); if (prog[i] >= total) place++; } });
      if (wi >= words.length) { over = true; prog[1] = total; const pos = place + 1; ctx.addScore([300, 150, 50][place]); ctx.sfx(pos === 1 ? 'win' : 'lose'); fx.burst(0, 0.8, -7, P.sun, 16); ctx.end({ won: pos === 1 ? true : undefined, note: `Finished ${['first', 'second', 'third'][place]}.` }); return; } if (!useBot) { const k = keys.poll(ctx.input); if (k) key(k); } },
    bot(dt) { useBot = true; if (!over) bot(dt); },
  };
}

function chef(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x8f6f5f, -0.05)); const keys = new Keys(scene, 3.5, ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']), counter = box(8, 0.5, 2.4, 0xd9c7a8, 0.1), pot = cyl(1, 0.8, 0.9, 0x6f7384, 12), cook = person(P.white); counter.position.set(0, 0.25, -4.6); pot.position.set(1.6, 0.95, -4.6); cook.position.set(-1.6, 0.5, -4.8); cook.scale.setScalar(1.3); scene.add(counter, pot, cook);
  const STEPS = ['CHOP', 'STIR', 'BAKE', 'BOIL', 'PEEL', 'MIX', 'POUR', 'FRY', 'WHISK', 'SLICE', 'GRATE', 'ROAST', 'SALT', 'TASTE', 'SERVE', 'KNEAD', 'MASH', 'DICE', 'HEAT', 'COOL'], big = tag('', 1.3, 0, 1, -1.4, scene), bg = box(7, 0.1, 0.5, 0x2b2540, 0.05), fg = box(7, 0.16, 0.5, P.sun, 0.05); bg.position.set(0, 0.08, 0.6); fg.position.set(0, 0.1, 0.6); bg.castShadow = fg.castShadow = false; scene.add(bg, fg);
  let n = 0, word = pickOne(STEPS, ctx.rand), li = 0, max = 6, t = 6, burns = 0, over = false, useBot = false; const TOTAL = 10, fresh = () => { let w = word; while (w === word) w = pickOne(STEPS, ctx.rand); word = w; li = 0; max = t = (2 + word.length * 0.85) * (1 - n * 0.035); };
  const key = (ch: string) => { if (over) return; if (word[li] !== ch) { ctx.sfx('hit', 0.5); t -= 0.4; return; } li++; ctx.sfx('tap', 1.2); if (li >= word.length) { n++; ctx.addScore(50 + Math.round((t / max) * 50)); ctx.sfx('pop'); fx.burst(1.6, 1.6, -4.6, [P.coral, P.leaf, P.sun][n % 3], 10); if (n >= TOTAL) { over = true; ctx.addScore((3 - burns) * 50); ctx.sfx('win'); ctx.end({ won: true, note: `Dinner is served with ${burns} burnt ${burns === 1 ? 'step' : 'steps'}.` }); } else fresh(); } };
  const bot = typist(ctx, () => word[li] ?? null, key, 0.2); fresh();
  return {
    update(dt) { fx.update(dt); view(ctx); setBanner(big, word.slice(li) || ' ', '#ffe08a'); const k = Math.max(0.001, t / max); fg.scale.x = k; fg.position.x = -(7 * (1 - k)) / 2; ctx.info(`Step ${Math.min(TOTAL, n + 1)}/${TOTAL}  ·  Burnt ${burns}/3`); if (over) return; t -= dt; if (t <= 0) { burns++; ctx.sfx('hit'); ctx.stage.shake(0.2, 0.2); ctx.toast('Burnt'); fx.burst(1.6, 1.6, -4.6, 0x333333, 10); if (burns >= 3) { over = true; ctx.sfx('lose'); ctx.end({ won: ctx.score > 0 ? undefined : false, note: `Three steps burnt after ${n} done.` }); return; } fresh(); } if (!useBot) { const q = keys.poll(ctx.input); if (q) key(q); } },
    bot(dt) { useBot = true; if (!over) bot(dt); },
  };
}

function ghost(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x2b2540, -0.05)); const keys = new Keys(scene, 3.5, ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']), g = new THREE.Group(), body = ball(1, P.white, 1), e1 = ball(0.14, P.ink, 0), e2 = ball(0.14, P.ink, 0); body.scale.y = 1.2; e1.position.set(-0.35, 0.3, 0.9); e2.position.set(0.35, 0.3, 0.9); g.add(body, e1, e2); g.position.set(0, 1.4, -5); scene.add(g); const big = tag('', 1.3, 0, 1, -1.8, scene), typed = tag('', 1, 0, 1, 0.4, scene, '#9fd9ae');
  let n = 0, word = '', li = 0, show = 0, lives = 3, clock = 0, over = false, useBot = false; const TOTAL = 10, fresh = () => { word = pickOne(n < 3 ? W4 : n < 7 ? W5 : ctx.rand() < 0.5 ? W5 : W4, ctx.rand); li = 0; show = Math.max(0.7, 1.3 - n * 0.05); };
  const key = (ch: string) => { if (over || show > 0) return; if (word[li] !== ch) { lives--; ctx.sfx('hit'); ctx.stage.shake(0.2, 0.2); if (lives <= 0) { over = true; ctx.sfx('lose'); ctx.end({ won: ctx.score > 0 ? undefined : false, note: `The word was ${word}. ${n} remembered.` }); } else show = 0.7; return; } li++; ctx.sfx('tap', 1.2); if (li >= word.length) { n++; ctx.addScore(word.length * 20); ctx.sfx('pop'); fx.burst(0, 1, 0.4, P.mint, 10); if (n >= TOTAL) { over = true; ctx.addScore(lives * 60); ctx.sfx('win'); ctx.end({ won: true, note: `All ten words remembered with ${lives} lives left.` }); } else fresh(); } };
  const bot = typist(ctx, () => (show > 0 ? null : word[li] ?? null), key, 0.2); fresh();
  return {
    update(dt) { fx.update(dt); clock += dt; view(ctx); g.position.y = 1.4 + Math.sin(clock * 2) * 0.2; setBanner(big, show > 0 ? word : '?'.repeat(word.length), show > 0 ? '#ffffff' : '#6b6880'); setBanner(typed, word.slice(0, li) || ' ', '#9fd9ae'); ctx.info(`Word ${Math.min(TOTAL, n + 1)}/${TOTAL}  ·  Lives ${Math.max(0, lives)}`); if (over) return; show -= dt; if (!useBot) { const q = keys.poll(ctx.input); if (q) key(q); } },
    bot(dt) { useBot = true; if (!over) bot(dt); },
  };
}

function code(ctx: Ctx): Game {
  const { scene } = ctx, fx = new Fx(scene); scene.add(slab(60, 60, 0x1f2f3f, -0.05)); const ROWS = ['{}[]()', '%&;:=+', '#!?*/-'], SYM = ROWS.join(''), keys = new Keys(scene, 2.6, ROWS, 8.4), door = box(3, 3.4, 0.4, 0x4f6f7f, 0.1), lamp = ball(0.3, P.coral, 0); door.position.set(0, 1.7, -6); lamp.material = (lamp.material as THREE.Material).clone(); lamp.position.set(0, 3.7, -5.8); scene.add(door, lamp); const big = tag('', 1.1, 0, 1, -2.2, scene), done = tag('', 1.1, 0, 1, -0.4, scene, '#9fd9ae');
  let n = 0, seq = '', li = 0, time = 80, resets = 0, over = false, useBot = false; const TOTAL = 8, fresh = () => { seq = Array.from({ length: 4 + Math.floor(n / 2) }, () => SYM[Math.floor(ctx.rand() * SYM.length)]).join(''); li = 0; };
  const key = (ch: string) => { if (over) return; if (seq[li] !== ch) { li = 0; resets++; ctx.sfx('hit'); ctx.stage.shake(0.15, 0.15); ctx.toast('Wrong symbol: start this code again'); return; } li++; ctx.sfx('tap', 1 + li * 0.08); if (li >= seq.length) { n++; ctx.addScore(seq.length * 20); ctx.sfx('pop'); fx.burst(0, 3.7, -5.8, P.mint, 10); if (n >= TOTAL) { over = true; ctx.addScore(Math.round(time) * 5); ctx.sfx('win'); fx.to(door.position, { y: -1.6 }, 0.6); ctx.end({ won: true, note: `Eight codes entered with ${resets} restarts.` }); } else fresh(); } };
  const bot = typist(ctx, () => seq[li] ?? null, key, 0.28); fresh();
  return {
    update(dt) { fx.update(dt); view(ctx); (lamp.material as THREE.MeshStandardMaterial).color.setHex(over && n >= TOTAL ? P.mint : P.coral); setBanner(big, [...seq].join(' '), '#ffffff'); setBanner(done, [...seq.slice(0, li)].join(' ') || ' ', '#9fd9ae'); ctx.info(`Code ${Math.min(TOTAL, n + 1)}/${TOTAL}  ·  ${Math.max(0, Math.ceil(time))}s`); if (over) return; time -= dt; if (time <= 0) { over = true; ctx.sfx('lose'); ctx.end({ won: ctx.score > 0 ? undefined : false, note: `The vault stayed shut. ${n} of ${TOTAL} codes entered.` }); return; } if (!useBot) { const q = keys.poll(ctx.input); if (q) key(q); } },
    bot(dt) { useBot = true; if (!over) bot(dt); },
  };
}
