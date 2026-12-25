import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, mat } from '../engine/stage';
import { P } from '../engine/palette';
import { clamp, damp } from '../engine/rng';
import { person } from '../engine/kit';

// Platform Quest. Run and jump through hand-made levels to the flag:
//  acorn-quest   plain platforming
//  switch-quest  every jump swaps which of the red and blue blocks are solid
//  ice-quest     the ground is slippery
//  shadow-quest  your past self follows you and must not touch you
//  tiny-quest    shrink to fit tunnels, grow to jump high
// Map key: # ground, a acorn, ^ spike, F flag, S start, R red block, B blue block.
const BASE = [
  ['', '', '....................a.a', '...........a.......####.........a', '..........###...............a..###.....a', '....a.a..............a.....###........###....F', 'S..........^....##..###...^...........#####...', '#########..###..##..#######..####..###########'],
  ['', '.............................a', '......a.....................###......a', '.....###.......a.a.....a..........a.###', '..a.........a..###....###...###..........a...F', 'S....^....###.........................^..###..', '######..####....^..##.....^..##..#####..######'],
  ['', '..........................a.a', '...a......a...............###.........a', '..###....###....a....a..........a....###', '..............####..###....a...###........a..', 'S.......^.................####.........^.###.F', '####..####..##....^...##..........####.#######'],
];
const SWITCH = [
  ['', '', '', '', '........a.........a...a....a.....a', 'S.........................................F', '#####..BBB..###..BBB..RRR..BBB..RRR..######', '#####.......###......................######'],
  ['', '', '', '', '......a...a........a.......a...a...a', 'S..........................................F', '####..BB..RR..####...BB...RRR..BB..RR...####', '####..........####......................####'],
  ['', '', '', '', '.......a....a....a.........a....a', 'S..........................................F', '####...BB...RR...BB...###...BB...RR...#####', '####..................###.............#####'],
];
const TINY = [
  ['', '', '', '........#####.......####.............#####', '........#####.......####.............#####', 'S....a..#####...a...####..a.......a..#####..F', '.........aaa.........aa.....^.........aa.....', '##############################..##############'],
  ['', '......................a', '.....................###.........######', '......####......a................######', '......####.....###.......####....######....F', 'S..a..####..a............####.a..######.....', '.......aa......^...##.....aa......aaa....###', '###################..####################.###'],
  ['', '', '....a.........######.........a......####', '...###........######........###.....####', '..........###.######...####.........####...F', 'S.........###.######.a.####...a..a..####....', '.....^.....a....aa......a.......^.....aa..##', '########..########################..########'],
];
const G = 30;
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, sw = V === 'switch-quest', ice = V === 'ice-quest', shadow = V === 'shadow-quest', tinyV = V === 'tiny-quest';
  const LEVELS = sw ? SWITCH : tinyV ? TINY : BASE, groundCol = ice ? 0xbfe3f5 : shadow ? P.slate : tinyV ? P.wood : P.leaf, underCol = ice ? 0x8fc4e0 : shadow ? P.road : tinyV ? P.bark : P.bark;
  let grid: string[][] = [], W = 0, HH = 0, group = new THREE.Group(), level = 0, lives = 3, over = false, red = true;
  let x = 0, y = 0, vx = 0, vy = 0, grounded = false, tiny = false, sx = 0, sy = 0, tm = 0, useBot = false, mv = 0, wantJump = false, wantSize = false, coy = 0, flagX = 0, flagY = 0;
  const acorns: { o: THREE.Object3D; c: number; r: number }[] = [], rb: { o: THREE.Mesh; red: boolean }[] = [], trail: [number, number, boolean][] = [];
  const me = person(ctx.colors[0]); scene.add(me); const ghost = shadow ? person(P.ink, P.slate) : null; if (ghost) { scene.add(ghost); ghost.visible = false; }
  const at = (c: number, r: number) => (r < 0 || r >= HH || c < 0 || c >= W ? '.' : grid[r][c]);
  const solid = (c: number, r: number) => { const t = at(c, r); return t === '#' || (t === 'R' && red) || (t === 'B' && !red); };
  const solidXY = (px: number, py: number) => solid(Math.floor(px), HH - 1 - Math.floor(py));
  const load = () => { scene.remove(group); group = new THREE.Group(); scene.add(group); acorns.length = 0; rb.length = 0; trail.length = 0; red = true;
    const rows = LEVELS[level % LEVELS.length]; W = Math.max(...rows.map((r) => r.length)) + 2; HH = rows.length; grid = rows.map((r) => r.padEnd(W, '.').split(''));
    if (!tinyV) for (let r = 0; r < HH - 1; r++) for (let c = 0; c < W; c++) if (grid[r][c] === '#' && grid[r + 1][c] !== '#' && grid[r + 1][c] !== '=') { let k = c; while (k < W && grid[r][k] === '#' && grid[r + 1][k] !== '#') grid[r][k++] = '='; }
    for (let r = 0; r < HH; r++) for (let c = 0; c < W; c++) { const t = grid[r][c], px = c + 0.5, py = HH - 1 - r + 0.5;
      if (t === '=') { const b = box(1, 0.4, 2.2, groundCol, 0.1); b.position.set(px, py + 0.3, 0); group.add(b); }
      else if (t === '#') { const top = at(c, r - 1) !== '#', b = box(1, 1, 2.4, top ? groundCol : underCol, 0.06); b.position.set(px, py, 0); group.add(b); if (r === HH - 1) { const u = box(1, 3, 2.4, underCol, 0.06); u.position.set(px, py - 2, 0); group.add(u); } }
      else if (t === 'R' || t === 'B') { const b = box(0.96, 0.96, 2, mat(ctx.colors[t === 'R' ? 0 : 1], {}), 0.1); b.position.set(px, py, 0); group.add(b); rb.push({ o: b, red: t === 'R' }); }
      else if (t === 'a') { const o = new THREE.Group(), n = ball(0.2, P.wood, 0), cap = cyl(0.2, 0.22, 0.12, P.bark, 6); cap.position.y = 0.16; o.add(n, cap); o.position.set(px, py, 0); group.add(o); acorns.push({ o, c, r }); }
      else if (t === '^') { const s = cone(0.4, 0.7, P.coral, 4); s.position.set(px, py - 0.15, 0); group.add(s); }
      else if (t === 'F') { const f = new THREE.Group(), pole = cyl(0.06, 0.06, 2.4, P.ink, 5), fl = box(0.8, 0.5, 0.06, P.sun, 0.03); pole.position.y = 0.7; fl.position.set(0.45, 1.6, 0); f.add(pole, fl); f.position.set(px, py - 0.5, 0); group.add(f); flagX = px; flagY = py; }
      else if (t === 'S') { sx = px; sy = py - 0.5; } }
    paint(); respawn(); ctx.info(`Level ${level + 1}  ·  Lives ${lives}`); };
  const paint = () => { for (const b of rb) { const on = b.red === red; (b.o.material as THREE.MeshStandardMaterial).opacity = on ? 1 : 0.22; (b.o.material as THREE.MeshStandardMaterial).transparent = !on; b.o.castShadow = on; } };
  const respawn = () => { x = sx; y = sy; vx = vy = 0; tiny = false; trail.length = 0; if (sw) { red = true; paint(); } };
  const hgt = () => (tiny ? 0.7 : 1.45);
  const hits = (px: number, py: number, h = hgt()) => { for (const dx of [-0.28, 0.28]) for (const dy of [0.02, h * 0.5, h]) if (solidXY(px + dx, py + dy)) return true; return false; };
  const die = (why: string) => { lives--; ctx.sfx('hit'); ctx.buzz(80); stage.shake(0.4, 0.25); if (lives <= 0) { over = true; ctx.end({ note: why }); } else { ctx.toast(why); respawn(); ctx.info(`Level ${level + 1}  ·  Lives ${lives}`); } };
  if (tinyV && !ctx.attract) ctx.buttons([{ id: 'size', label: 'Shrink / grow', sub: 'Down' }], () => { wantSize = true; });
  load();
  return {
    update(dt) {
      if (over) return; tm += dt; const inp = ctx.input;
      if (!useBot) { mv = inp.axisX() || (inp.down ? (inp.x < -0.12 ? -1 : inp.x > 0.12 ? 1 : 0) : 0); wantJump = inp.hit('Space') || inp.hit('ArrowUp') || inp.hit('KeyW') || inp.swipe === 'up' || inp.tap; if (tinyV && (inp.hit('ArrowDown') || inp.swipe === 'down')) wantSize = true; }
      if (wantSize) { wantSize = false; if (!tiny) { tiny = true; ctx.sfx('blip', 1.5); } else if (!hits(x, y, 1.45)) { tiny = false; ctx.sfx('blip', 0.8); } else ctx.toast('No room to grow here'); }
      const top = tiny ? 3.4 : 5; vx = ice ? damp(vx, mv * top * 1.15, grounded ? 1.6 : 1, dt) : damp(vx, mv * top, grounded ? 18 : 9, dt);
      coy = grounded ? 0.1 : coy - dt;
      if (wantJump && coy > 0) { vy = tiny ? 8.6 : 11.8; coy = 0; grounded = false; ctx.sfx('blip'); if (sw) { red = !red; paint(); if (hits(x, y)) { red = !red; paint(); } } }
      wantJump = false; vy = Math.max(vy - G * dt, -20);
      let nx = x + vx * dt; if (hits(nx, y)) { nx = x; vx = 0; } x = clamp(nx, 0.3, W - 0.3);
      let ny = y + vy * dt; grounded = false;
      if (vy <= 0 && Math.floor(ny) < Math.floor(y + 0.0001) || (vy <= 0 && y - Math.floor(y) < 0.03)) { const fy = vy <= 0 && y - Math.floor(y) < 0.03 ? Math.floor(y) : Math.floor(y + 0.0001), rr = HH - 1 - (fy - 1); if ([-0.28, 0.28].some((d) => at(Math.floor(x + d), rr) === '=') && ny <= fy) { ny = fy; vy = 0; grounded = true; } }
      if (!grounded && hits(x, ny)) { if (vy < 0) { ny = Math.floor(y + 0.001); grounded = true; if (hits(x, ny)) ny = y; } else ny = y; vy = 0; } y = ny;
      if (y < -3) return die('You fell');
      const c = Math.floor(x), r = HH - 1 - Math.floor(y + 0.2); if (at(c, r) === '^') return die('Spikes!');
      for (let i = acorns.length - 1; i >= 0; i--) { const a = acorns[i]; a.o.rotation.y += dt * 3; if (Math.abs(a.c + 0.5 - x) < 0.6 && Math.abs(HH - 1 - a.r + 0.5 - (y + hgt() / 2)) < 0.5 + hgt() / 2) { group.remove(a.o); grid[a.r][a.c] = '.'; acorns.splice(i, 1); ctx.addScore(10); ctx.sfx('coin'); } }
      if (ghost) { trail.push([x, y, tiny]); const lag = Math.round(2.2 / Math.max(dt, 1 / 120)); if (trail.length > lag) { const [gx, gy] = trail.shift()!; ghost.visible = true; ghost.position.set(gx, gy, 0.3); ghost.step(tm * 10); if (Math.hypot(gx - x, gy - y) < 0.55) return die('Your shadow caught you'); } else ghost.visible = false; }
      if (Math.abs(x - flagX) < 0.7 && Math.abs(y - flagY) < 2) { level++; ctx.addScore(100); ctx.sfx('win'); if (level >= LEVELS.length) { over = true; ctx.addScore(lives * 50); ctx.end({ won: true, note: `All ${LEVELS.length} levels cleared with ${lives} ${lives === 1 ? 'life' : 'lives'} left.` }); return; } ctx.toast(`Level ${level + 1}`); load(); }
      me.position.set(x, y, 0); me.scale.setScalar(tiny ? 0.5 : 1); if (Math.abs(vx) > 0.3) me.rotation.y = vx > 0 ? -Math.PI / 2 : Math.PI / 2; me.step(grounded ? x * 4 : 1);
      const cx = clamp(x + 1.5, 4.5, W - 4.5);
      stage.setView({ target: [cx, HH / 2 - 0.6, 0], dir: [0, 0.14, 1], width: 10, height: HH + 3 }); stage.shadowArea(12, cx, 0, 0);
    },
    bot() {
      useBot = true; mv = 1; if (!ctx.attract && ctx.rand() < 0.003) { wantJump = true; return; }
      const fy = y + 0.3, ahead = solidXY(x + 0.75, fy) || solidXY(x + 0.75, fy + (tiny ? 0 : 0.9)), floorT = (px: number, py: number) => solidXY(px, py) || at(Math.floor(px), HH - 1 - Math.floor(py)) === '=', noFloor = !floorT(x + 0.55, y - 0.5) && !floorT(x + 0.55, y - 1.5), spike = [0.6, 1.1].some((d) => at(Math.floor(x + d), HH - 1 - Math.floor(y + 0.2)) === '^');
      if (tinyV) { const low = !solidXY(x + 0.9, y + 0.3) && solidXY(x + 0.9, y + 1.2), under = solidXY(x, y + 1.2) || solidXY(x - 0.4, y + 1.2); if (!tiny && low) { wantSize = true; return; } if (tiny && !low && !under && !hits(x, y, 1.45)) { wantSize = true; return; } if (tiny && low) return; }
      if (grounded && (ahead || noFloor || spike)) wantJump = true;
    },
  };
}
