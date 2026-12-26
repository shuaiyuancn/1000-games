import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, cyl, fit, loadModels, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { damp } from '../engine/rng';
import { DX, DY, parse, solve, solved, type Dir, type Level } from './box-pusher-solver';
import { LEVELS } from './box-pusher-levels';

// Box Pusher. Version "warehouse-push": classic crates. Push every crate onto a mark; crates cannot be pulled.
export default async function create(ctx: Ctx): Promise<Game> {
  const { scene, stage } = ctx;
  const models = await loadModels(['timber-crate-ba0739', 'autonomous-mobile-robot-0d4a64'] as const);
  scene.add(slab(80, 80, 0xe7d3b0, -0.05));
  const room = new THREE.Group(); scene.add(room);
  const robot = new THREE.Group();
  { const src = models['autonomous-mobile-robot-0d4a64'];
    if (src) robot.add(fit(src, 0.78)); else { const b = box(0.7, 0.4, 0.7, P.sky, 0.15); b.position.y = 0.2; robot.add(b); }
    const eye = box(0.3, 0.12, 0.06, mat(P.mint, { emissive: P.mint }), 0.02); eye.position.set(0, 0.26, 0.36); robot.add(eye); }
  scene.add(robot);

  let li = ctx.attract ? 2 : Math.min(ctx.load('level', 0), LEVELS.length - 1);
  let L: Level, boxes: number[] = [], player = 0, moves = 0, face = 0, winT = 0, over = false;
  let crates: THREE.Object3D[] = [];
  const history: { boxes: number[]; player: number }[] = [];
  let plan: Dir[] | null = null, botT = 0.6;
  const wx = (i: number) => (i % L.w) - (L.w - 1) / 2, wz = (i: number) => Math.floor(i / L.w) - (L.h - 1) / 2;
  const btns = ctx.buttons([{ id: 'undo', label: 'Undo', sub: 'Z' }, { id: 'reset', label: 'Restart', sub: 'R' }], (id) => (id === 'undo' ? undo() : load()));

  function load(): void {
    L = parse(LEVELS[li].rows); boxes = [...L.boxes]; player = L.player; moves = 0; history.length = 0; plan = null; winT = 0;
    room.clear(); crates = [];
    for (let i = 0; i < L.w * L.h; i++) {
      if (L.walls[i]) {
        // Only draw walls that touch the floor, so the room has a clean outline.
        const near = [1, -1, L.w, -L.w, L.w + 1, L.w - 1, -L.w + 1, -L.w - 1].some((d) => { const j = i + d; return j >= 0 && j < L.w * L.h && Math.abs((j % L.w) - (i % L.w)) <= 1 && !L.walls[j]; });
        if (!near) continue;
        const w = box(1, 0.8, 1, P.slate, 0.1); w.position.set(wx(i), 0.4, wz(i)); room.add(w);
      } else {
        const t = box(0.96, 0.1, 0.96, (i + Math.floor(i / L.w)) % 2 ? 0xf6ead2 : 0xefe0c2, 0.04); t.position.set(wx(i), -0.05, wz(i)); t.castShadow = false; room.add(t);
      }
    }
    for (const g of L.goals) { const m = cyl(0.3, 0.3, 0.03, P.mint, 12); m.position.set(wx(g), 0.02, wz(g)); m.castShadow = false; room.add(m); }
    boxes.forEach((b, k) => {
      const src = models['timber-crate-ba0739'];
      const c: THREE.Object3D = src ? fit(src.clone(true), 0.82) : box(0.8, 0.8, 0.8, P.wood, 0.1);
      if (!src) c.position.y = 0.4;
      const glow = box(0.9, 0.06, 0.9, mat(P.mint, { emissive: P.mint }), 0.02); glow.position.y = 0.03 - (src ? 0 : 0.4); glow.name = 'glow'; glow.castShadow = false; c.add(glow);
      c.position.x = wx(b); c.position.z = wz(b); c.userData.k = k; room.add(c); crates.push(c);
    });
    robot.position.set(wx(player), 0, wz(player));
    stage.setView({ target: [0, 0, 0.2], dir: [0, 1, 0.62], width: L.w + 0.6, height: L.h + 3.4 });
    stage.shadowArea(Math.max(L.w, L.h) * 0.8, 0, 0, 0);
    hud();
  }
  const hud = () => { ctx.info(`Level ${li + 1} of ${LEVELS.length} · ${moves} moves`); btns.set('undo', { disabled: history.length === 0 }); };
  function move(d: Dir): boolean {
    if (winT > 0 || over) return false;
    const st = DX[d] + DY[d] * L.w, np = player + st; face = d;
    if (L.walls[np]) return false;
    const bi = boxes.indexOf(np);
    if (bi >= 0) { const nb = np + st; if (L.walls[nb] || boxes.includes(nb)) { ctx.sfx('tap', 0.6); return false; } history.push({ boxes: [...boxes], player }); boxes[bi] = nb; ctx.sfx(L.goals.includes(nb) ? 'coin' : 'thud'); ctx.buzz(10); }
    else { history.push({ boxes: [...boxes], player }); ctx.sfx('blip', 0.8); }
    player = np; moves++; hud();
    if (solved(L, boxes)) {
      winT = 1.1; ctx.setScore(li + 1); ctx.sfx('win'); ctx.toast(moves <= LEVELS[li].moves ? 'Perfect route!' : 'Warehouse tidy');
      ctx.save('level', Math.min(li + 1, LEVELS.length - 1));
    }
    return true;
  }
  function undo(): void { const h = history.pop(); if (!h || winT > 0) return; boxes = h.boxes; player = h.player; moves = Math.max(0, moves - 1); plan = null; hud(); ctx.sfx('whoosh'); }
  load(); ctx.setScore(li);

  return {
    update(dt) {
      if (over) return;
      const inp = ctx.input;
      if (inp.swipe) move(({ right: 0, down: 1, left: 2, up: 3 } as const)[inp.swipe]);
      if (inp.hit('KeyZ') || inp.hit('Backspace')) undo();
      if (inp.hit('KeyR')) load();
      robot.position.x = damp(robot.position.x, wx(player), 18, dt); robot.position.z = damp(robot.position.z, wz(player), 18, dt);
      let want = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][face], diff = want - robot.rotation.y; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
      robot.rotation.y += diff * Math.min(1, dt * 16);
      crates.forEach((c, k) => { c.position.x = damp(c.position.x, wx(boxes[k]), 18, dt); c.position.z = damp(c.position.z, wz(boxes[k]), 18, dt); c.getObjectByName('glow')!.visible = L.goals.includes(boxes[k]); });
      if (winT > 0 && (winT -= dt) <= 0) {
        if (li + 1 >= LEVELS.length) { over = true; ctx.end({ won: true, note: 'Every warehouse is tidy.' }); }
        else { li++; load(); }
      }
    },
    bot(dt) {
      if (winT > 0 || over || (botT -= dt) > 0) return;
      plan ??= solve(L, boxes, player);
      const d = plan?.shift();
      if (d === undefined) { if (!ctx.attract) { over = true; ctx.end({ note: 'The bot found no route.' }); } else load(); return; }
      move(d); botT = ctx.attract ? 0.28 : 0.14;
    },
  };
}
