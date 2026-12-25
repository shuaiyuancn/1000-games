import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, mat } from '../engine/stage';
import { P } from '../engine/palette';
import { damp } from '../engine/rng';
import { label, person } from '../engine/kit';

// Lane Runner. Five versions share one three-lane track that scrolls toward the camera:
//  rooftop-run   jump low walls, slide under bars, dodge blocks
//  crowd-run     gates add to or multiply your group, walls cost people
//  colour-run    collect only orbs of your colour; gates change it
//  backpack-run  collect planks and spend them on gaps in the road
//  mirror-run    two runners move as mirror images on two tracks
type Kind = 'low' | 'high' | 'block' | 'coin' | 'gate' | 'wall' | 'orb' | 'paint' | 'plank' | 'gap';
interface Thing { o: THREE.Object3D; z: number; lane: number; kind: Kind; v?: number; op?: '+' | 'x' | '-'; done?: boolean; side?: number }
const LW = 1.7;
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, mirror = V === 'mirror-run', crowdV = V === 'crowd-run', colourV = V === 'colour-run', packV = V === 'backpack-run';
  const lanes = mirror ? 2 : 3, laneX = (l: number, side = 0) => mirror ? side * (1.3 + l * LW) : (l - 1) * LW;
  const roadW = mirror ? 8.6 : 5.6, roads: THREE.Mesh[] = [];
  for (let i = 0; i < 14; i++) { const r = box(roadW, 0.4, 5.9, i % 2 ? 0x646a86 : 0x5a6078, 0.05); r.position.set(0, -0.2, -i * 6); r.castShadow = false; scene.add(r); roads.push(r); }
  if (mirror) { const div = box(0.5, 0.5, 90, P.sun, 0.1); div.position.set(0, 0.1, -40); scene.add(div); }
  const sides: THREE.Mesh[] = []; for (let i = 0; i < 16; i++) for (const s of [-1, 1]) { const h = 2 + ctx.rand() * 7, b = box(3, h, 4, [P.sky, P.grape, P.mint, P.rose][i % 4], 0.2); b.position.set(s * (roadW / 2 + 3 + ctx.rand() * 2), h / 2 - 6, -i * 6); scene.add(b); sides.push(b); }
  const things: Thing[] = []; let nextZ = -26, row = 0, dist = 0, speed = 9, over = false, lives = 3, useBot = false;
  // Runners
  const mk = (c: number) => { const p = person(c); scene.add(p); return p; };
  const me = mk(ctx.colors[0]), twin = mirror ? mk(ctx.colors[1]) : null;
  let lane = mirror ? 0 : 1, y = 0, vy = 0, slide = 0, t = 0;
  let crowd = 1, colour = 0, planks = 0, wallN = 0; const followers: THREE.Object3D[] = [], stack: THREE.Mesh[] = [];
  const addT = (o: THREE.Object3D, kind: Kind, l: number, z: number, extra: Partial<Thing> = {}) => { o.position.x = laneX(l, extra.side ?? 0); o.position.z = z; scene.add(o); things.push({ o, kind, lane: l, z, ...extra }); };
  const gateMesh = (text: string, good: boolean, w = LW - 0.1) => { const g = new THREE.Group(), pane = box(w, 1.7, 0.12, mat(good ? P.mint : P.coral, { opacity: 0.55 }), 0.05); pane.position.y = 0.95; pane.castShadow = false; const l = label(text, 1.1, '#ffffff', true); l.position.set(0, 1, 0.08); g.add(pane, l); return g; };
  const spawnRow = () => {
    const z = nextZ, d = Math.min(1, row / 60); row++; nextZ -= crowdV ? 13 : Math.max(7.5, 12 - d * 4);
    if (crowdV) {
      if (row % 5 === 0) { wallN++; const need = 5 + 3 * wallN * wallN; const g = new THREE.Group(), w = box(5.4, 1.4, 0.6, P.coral, 0.15); w.position.y = 0.7; const l = label(String(need), 1.3, '#ffffff', true); l.position.set(0, 0.75, 0.32); g.add(w, l); addT(g, 'wall', 1, z, { v: need }); return; }
      const opts: [string, '+' | 'x' | '-', number][] = [[`+${3 + wallN * 2}`, '+', 3 + wallN * 2], ['x2', 'x', 2], [`+${8 + wallN * 3}`, '+', 8 + wallN * 3], [`-${4 + wallN * 2}`, '-', 4 + wallN * 2], ['x3', 'x', 3]];
      const pick = () => { const r = ctx.rand(); return opts[r < 0.36 ? 0 : r < 0.5 ? 1 : r < 0.74 ? 2 : 3]; }, a = pick(), b = pick(), ls = ctx.rand() < 0.5 ? [0, 2] : [2, 0];
      addT(gateMesh(a[0], a[1] !== '-'), 'gate', ls[0], z, { op: a[1], v: a[2] }); addT(gateMesh(b[0], b[1] !== '-'), 'gate', ls[1], z, { op: b[1], v: b[2] }); return;
    }
    if (colourV) {
      if (row % 7 === 0) { const c = (colour + 1 + Math.floor(ctx.rand() * 2)) % 3, g = box(5.4, 2.2, 0.1, mat(ctx.colors[c], { opacity: 0.5 }), 0.05); g.position.y = 1.1; g.castShadow = false; addT(g, 'paint', 1, z, { v: c }); nextPaint = c; return; }
      const perm = [0, 1, 2].sort(() => ctx.rand() - 0.5); const want = nextPaint;
      for (let l = 0; l < 3; l++) { if (ctx.rand() < 0.2 && perm[l] !== want) continue; const o = new THREE.Group(), b = ball(0.36, mat(ctx.colors[perm[l]], { emissive: ctx.colors[perm[l]] }), 1); b.position.y = 0.7; o.add(b); if (ctx.colorBlind) { const m = label(['●', '■', '▲'][perm[l]], 0.5, '#ffffff', true); m.position.set(0, 0.7, 0.4); o.add(m); } addT(o, 'orb', l, z, { v: perm[l] }); }
      return;
    }
    if (mirror) {
      // Both runners share one choice (inner or outer), so each row blocks one of the two on at least one track.
      const safe = ctx.rand() < 0.5 ? 0 : 1, both = ctx.rand() < 0.4 + d * 0.4;
      for (const side of [-1, 1]) { if (!both && side === (row % 2 ? 1 : -1)) { if (ctx.rand() < 0.6) { const c = coin(); addT(c, 'coin', safe, z, { side }); } continue; } const b = box(1.3, 1.1, 1, P.coral, 0.15); b.position.y = 0.55; addT(b, 'block', 1 - safe, z, { side }); }
      return;
    }
    if (packV && row % 6 === 0) { const need = Math.min(2 + Math.floor(row / 12), 6), g = new THREE.Group(), hole = box(roadW + 0.2, 0.5, need * 1.1, 0x26b3d9, 0.02); hole.position.y = -0.12; hole.castShadow = false; const l = label(String(need), 1.2, '#ffffff'); l.position.set(0, 0.16, need * 0.55 + 0.9); g.add(hole, l); addT(g, 'gap', 1, z, { v: need }); return; }
    const free = Math.floor(ctx.rand() * 3);
    for (let l = 0; l < 3; l++) {
      if (l === free) { if (packV) { const p = box(1.1, 0.14, 0.4, P.wood, 0.04); p.position.y = 0.5; addT(p, 'plank', l, z); if (ctx.rand() < 0.7) { const q = box(1.1, 0.14, 0.4, P.wood, 0.04); q.position.y = 0.5; addT(q, 'plank', l, z - 2.2); } } else if (ctx.rand() < 0.7) addT(coin(), 'coin', l, z); continue; }
      const r = ctx.rand(); if (r < 0.25 - d * 0.1) continue;
      if (packV || r > 0.72) { const b = box(1.4, 1.5, 1, P.coral, 0.18); b.position.y = 0.75; addT(b, 'block', l, z); }
      else if (r > 0.48) { const g = new THREE.Group(), bar = box(1.5, 0.3, 0.3, P.sun, 0.08); bar.position.y = 1.15; for (const s of [-1, 1]) { const post = box(0.12, 1.2, 0.12, P.ink, 0.03); post.position.set(s * 0.7, 0.6, 0); g.add(post); } g.add(bar); addT(g, 'high', l, z); }
      else { const b = box(1.5, 0.5, 0.4, P.grape, 0.1); b.position.y = 0.25; addT(b, 'low', l, z); }
    }
  };
  let nextPaint = 0;
  const coin = () => { const c = cyl(0.3, 0.3, 0.08, mat(P.sun, { emissive: 0x9a6a00 }), 10); c.rotation.x = Math.PI / 2; c.position.y = 0.7; return c; };
  const hurt = (why: string) => { if (over) return; lives--; ctx.sfx('hit'); ctx.buzz(60); stage.shake(0.35, 0.25); if (lives <= 0) { over = true; ctx.end({ note: why }); } else ctx.toast(`${lives} ${lives === 1 ? 'life' : 'lives'} left`); };
  const die = (why: string) => { if (over) return; over = true; ctx.sfx('lose'); ctx.buzz(100); stage.shake(0.5, 0.3); ctx.end({ note: why }); };
  const setCrowd = (n: number) => { crowd = Math.max(0, Math.round(n)); const show = Math.min(crowd - 1, 30);
    while (followers.length < show) { const f = person(ctx.colors[0]); f.scale.setScalar(0.8); scene.add(f); followers.push(f); } while (followers.length > Math.max(0, show)) scene.remove(followers.pop()!); };
  const setPlanks = (n: number) => { planks = n; while (stack.length < Math.min(n, 12)) { const p = box(0.5, 0.1, 0.3, P.wood, 0.03); me.add(p); p.position.set(0, 0.55 + stack.length * 0.11, 0.3); stack.push(p); } while (stack.length > Math.min(n, 12)) me.remove(stack.pop()!); };
  const paintMe = () => { (me.children[4] as THREE.Mesh).material = mat(ctx.colors[colour]); };
  if (colourV) paintMe();
  const move = (d: number) => { const n = lane + d; if (n < 0 || n >= lanes) return; lane = n; ctx.sfx('whoosh'); };
  const jump = () => { if (y <= 0.01 && !crowdV && !colourV && !mirror) { vy = 8.6; slide = 0; ctx.sfx('blip'); } };
  const duck = () => { if (!crowdV && !colourV && !mirror) { slide = 0.65; if (y > 0) vy = -12; } };
  let botT = 0, metres = 0, walls = 0;
  return {
    update(dt) {
      while (nextZ > -dist - 80) spawnRow();
      if (over) return; const inp = ctx.input;
      if (!useBot) { const s = inp.swipe; if (s === 'left') move(mirror ? 1 : -1); else if (s === 'right') move(mirror ? -1 : 1); else if (s === 'up') jump(); else if (s === 'down') duck(); else if (inp.tap) { if (mirror) lane = 1 - lane; else if (inp.x < -0.33) move(-1); else if (inp.x > 0.33) move(1); else jump(); } }
      speed = Math.min((crowdV ? 8 : 9) + dist * 0.012, 19); dist += speed * dt; t += dt * speed * 1.3;
      vy -= 24 * dt; y = Math.max(0, y + vy * dt); if (y === 0) vy = 0; slide = Math.max(0, slide - dt);
      const pz = -dist, xs = mirror ? [laneX(lane, -1), laneX(lane, 1)] : [laneX(lane)];
      me.position.set(damp(me.position.x, xs[0], 16, dt), y, pz); me.scale.y = slide > 0 ? 0.5 : 1; me.step(t);
      if (twin) { twin.position.set(damp(twin.position.x, xs[1], 16, dt), 0, pz); twin.step(t + 1); }
      followers.forEach((f, i) => { const r = 0.55 + Math.floor(i / 6) * 0.5, a = i * 2.4; f.position.set(damp(f.position.x, me.position.x + Math.cos(a) * r, 8, dt), 0, pz + 0.6 + Math.abs(Math.sin(a)) * r); (f as ReturnType<typeof person>).step(t + i); });
      for (let i = things.length - 1; i >= 0; i--) { const o = things[i];
        if (o.kind === 'coin' || o.kind === 'orb') o.o.rotation.y += dt * 4;
        const same = o.lane === lane || o.kind === 'wall' || o.kind === 'paint' || o.kind === 'gap';
        if (!o.done && Math.abs(o.z - pz) < 0.55 && same) {
          const gone = () => { o.done = true; scene.remove(o.o); };
          if (o.kind === 'coin') { gone(); ctx.addScore(mirror ? 5 : 10); ctx.sfx('coin'); }
          else if (o.kind === 'plank') { gone(); setPlanks(planks + 1); ctx.sfx('pop'); }
          else if (o.kind === 'low') { if (y < 0.4) { o.done = true; hurt('You tripped on a low wall. Swipe up to jump.'); } }
          else if (o.kind === 'high') { if (slide <= 0) { o.done = true; hurt('You ran into a bar. Swipe down to slide.'); } }
          else if (o.kind === 'block') { o.done = true; if (mirror) die('One of the runners hit a block.'); else hurt('You ran into a block.'); }
          else if (o.kind === 'gate') { gone(); const before = crowd; setCrowd(o.op === '+' ? crowd + o.v! : o.op === 'x' ? crowd * o.v! : crowd - o.v!); ctx.sfx(crowd > before ? 'coin' : 'hit'); for (const g of things) if (g.kind === 'gate' && g.z === o.z) g.done = true; if (crowd <= 0) { over = true; ctx.setScore(0); ctx.sfx('lose'); ctx.end({ won: false, note: 'Your group ran out of people.' }); } }
          else if (o.kind === 'wall') { o.done = true; if (crowd > o.v!) { setCrowd(crowd - o.v!); ctx.sfx('win'); scene.remove(o.o); walls++; if (walls >= 8) { over = true; ctx.setScore(crowd); ctx.end({ won: true, note: `You broke all 8 walls with ${crowd} people left.` }); } else ctx.toast(`Wall ${walls} of 8 broken`); } else { setCrowd(0); ctx.setScore(0); over = true; ctx.sfx('lose'); ctx.end({ won: false, note: `Wall ${walls + 1} needed more than ${o.v} people.` }); } }
          else if (o.kind === 'paint') { o.done = true; colour = o.v!; paintMe(); ctx.sfx('whoosh'); }
          else if (o.kind === 'orb') { gone(); if (o.v === colour) { ctx.addScore(1); ctx.sfx('coin', 1 + (ctx.score % 8) * 0.04); } else hurt('That orb was the wrong colour.'); }
        }
        if (o.kind === 'gap' && !o.done && pz < o.z + o.v! * 0.55) { o.done = true; if (planks >= o.v!) { setPlanks(planks - o.v!); const br = box(1.2, 0.12, o.v! * 1.1 + 0.4, P.wood, 0.04); br.position.set(me.position.x, 0.02, o.z); scene.add(br); things.push({ o: br, z: o.z, lane: -1, kind: 'coin', done: true }); ctx.sfx('thud'); ctx.addScore(50); } else { die(`You needed ${o.v} planks to cross and had ${planks}.`); me.position.y = -1.5; } }
        if (o.z > pz + 8) { scene.remove(o.o); things.splice(i, 1); } }
      if (over) return;
      if (crowdV) { ctx.setScore(crowd); ctx.info(`Wall ${walls + 1} of 8`); } else if (colourV) ctx.info(`Lives ${lives}`); else if (packV) { ctx.info(`Planks ${planks}`); } else if (!mirror) ctx.info(`Lives ${lives}`);
      if (V === 'rooftop-run' || mirror || packV) { metres += speed * dt; if (metres >= 1) { const k = Math.floor(metres); metres -= k; ctx.addScore(k); } }
      for (const r of roads) if (r.position.z > pz + 9) r.position.z -= 14 * 6; for (const b of sides) if (b.position.z > pz + 9) b.position.z -= 16 * 6;
      stage.setView({ target: [0, 1.2, pz - 6], dir: [0, 0.55, 1], width: roadW + 0.6, height: 13 }); stage.shadowArea(14, 0, 0, pz - 6);
    },
    bot(dt) {
      useBot = true; botT -= dt; const pz = -dist, ahead = things.filter((o) => !o.done && o.z < pz - 0.4 && o.z > pz - (crowdV || colourV ? 9 : 5 + speed * 0.35)).sort((a, b) => b.z - a.z); if (!ahead.length) return;
      const z0 = ahead[0].z, rowT = ahead.filter((o) => Math.abs(o.z - z0) < 0.1), slip = !ctx.attract && ctx.rand() < 0.012;
      const go = (l: number) => { if (botT <= 0 && l !== lane && !slip) { move(Math.sign(l - lane)); botT = 0.09; } };
      if (crowdV) { const g = rowT.filter((o) => o.kind === 'gate'); if (g.length) { const val = (o: Thing) => o.op === '+' ? crowd + o.v! : o.op === 'x' ? crowd * o.v! : crowd - o.v!; const bestG = g.sort((a, b) => val(b) - val(a))[!ctx.attract && ctx.rand() < 0.02 ? g.length - 1 : 0]; go(bestG.lane); } return; }
      if (colourV) { const mine = rowT.find((o) => o.kind === 'orb' && o.v === colour); if (mine) go(mine.lane); else { const used = rowT.filter((o) => o.kind === 'orb').map((o) => o.lane); const fr = [0, 1, 2].find((l) => !used.includes(l)); if (fr !== undefined) go(fr); } return; }
      if (mirror) { const b = rowT.find((o) => o.kind === 'block'); if (b && b.lane === lane && !slip) lane = 1 - lane; return; }
      const mineT = rowT.find((o) => o.lane === lane && (o.kind === 'low' || o.kind === 'high' || o.kind === 'block'));
      const want = rowT.find((o) => o.kind === 'plank' || o.kind === 'coin');
      if (want && Math.abs(want.lane - lane) <= 1) go(want.lane);
      else if (mineT && mineT.kind === 'block') { const fr = [0, 1, 2].filter((l) => !rowT.some((o) => o.lane === l && o.kind === 'block')).sort((a, b) => Math.abs(a - lane) - Math.abs(b - lane))[0]; if (fr !== undefined) go(fr); }
      const now = rowT.find((o) => o.lane === lane); if (now && !slip && z0 > pz - (1.2 + speed * 0.16)) { if (now.kind === 'low') jump(); else if (now.kind === 'high' && slide <= 0.2) duck(); }
    },
  };
}
