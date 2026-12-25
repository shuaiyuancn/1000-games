import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { bounce, type Seg } from '../engine/phys2d';
import { clamp, damp } from '../engine/rng';

// Marble Run. Version "tilt-maze": tip the board to roll the marble to the flag, and keep it out of the holes.
const CELL = 1.5, R = 0.3, HOLE_R = 0.4;

export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx;
  scene.add(slab(80, 80, 0xe9cfa6, -1.2));
  const board = new THREE.Group(); scene.add(board);
  const marble = ball(R, mat(P.sky, { rough: 0.35 }), 2); board.add(marble);
  let N = 5, level = 0, time = 45, over = false, fall = 0, winT = 0;
  let walls: Seg[] = [], holes: [number, number][] = [], open: boolean[][][] = [];
  let goal: [number, number] = [0, 0], start: [number, number] = [0, 0];
  const b = { x: 0, z: 0, vx: 0, vz: 0 };
  let tx = 0, tz = 0, wantX = 0, wantZ = 0, useBot = false;
  const cx = (c: number) => (c - (N - 1) / 2) * CELL;
  const cellOf = (v: number) => clamp(Math.round(v / CELL + (N - 1) / 2), 0, N - 1);
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  /** Shortest route between two cells, avoiding holes. */
  const route = (fx: number, fz: number, gx: number, gz: number): [number, number][] => {
    const prev = new Map<number, number>(), q = [fx + fz * N]; prev.set(q[0], -1);
    while (q.length) {
      const c = q.shift()!, x = c % N, z = Math.floor(c / N);
      if (x === gx && z === gz) { const out: [number, number][] = []; let k = c; while (k !== -1) { out.unshift([k % N, Math.floor(k / N)]); k = prev.get(k)!; } return out; }
      DIRS.forEach(([dx, dz], d) => { const nx = x + dx, nz = z + dz, k = nx + nz * N;
        if (nx < 0 || nz < 0 || nx >= N || nz >= N || !open[x][z][d] || prev.has(k) || holes.some((h) => h[0] === nx && h[1] === nz)) return; prev.set(k, c); q.push(k); });
    }
    return [];
  };
  const build = () => {
    level++; N = Math.min(4 + Math.ceil(level / 2), 8);
    for (const c of [...board.children]) if (c !== marble) board.remove(c);
    walls = []; holes = [];
    // Maze by depth-first carving, then a few extra openings so there is more than one way round.
    open = Array.from({ length: N }, () => Array.from({ length: N }, () => [false, false, false, false]));
    const seen = new Set<number>([0]), stack: [number, number][] = [[0, 0]];
    while (stack.length) {
      const [x, z] = stack[stack.length - 1];
      const opts = DIRS.map((d, i) => [x + d[0], z + d[1], i]).filter(([nx, nz]) => nx >= 0 && nz >= 0 && nx < N && nz < N && !seen.has(nx + nz * N));
      if (!opts.length) { stack.pop(); continue; }
      const [nx, nz, d] = opts[Math.floor(ctx.rand() * opts.length)];
      open[x][z][d] = true; open[nx][nz][(d + 2) % 4] = true; seen.add(nx + nz * N); stack.push([nx, nz]);
    }
    for (let i = 0; i < N * N * 0.14; i++) { const x = Math.floor(ctx.rand() * (N - 1)), z = Math.floor(ctx.rand() * (N - 1)), d = ctx.rand() < 0.5 ? 0 : 1; open[x][z][d] = true; open[x + DIRS[d][0]][z + DIRS[d][1]][(d + 2) % 4] = true; }
    start = [0, N - 1]; goal = [N - 1, 0];
    const safe = new Set(route(start[0], start[1], goal[0], goal[1]).map(([x, z]) => x + z * N));
    const want = Math.min(1 + level, Math.floor(N * N * 0.22));
    for (let tries = 0; holes.length < want && tries < 200; tries++) { const x = Math.floor(ctx.rand() * N), z = Math.floor(ctx.rand() * N); if (!safe.has(x + z * N) && !holes.some((h) => h[0] === x && h[1] === z)) holes.push([x, z]); }

    const size = N * CELL, tray = box(size + 0.7, 0.5, size + 0.7, P.wood, 0.15); tray.position.y = -0.27; board.add(tray);
    const felt = slab(size, size, 0xf7e3bd, 0.001); board.add(felt);
    const wall = (x1: number, z1: number, x2: number, z2: number) => {
      walls.push([x1, z1, x2, z2]); const len = Math.hypot(x2 - x1, z2 - z1) + 0.2;
      const m = box(x1 === x2 ? 0.2 : len, 0.55, x1 === x2 ? len : 0.2, P.coral, 0.07); m.position.set((x1 + x2) / 2, 0.27, (z1 + z2) / 2); board.add(m);
    };
    const h = size / 2;
    wall(-h, -h, h, -h); wall(h, -h, h, h); wall(h, h, -h, h); wall(-h, h, -h, -h);
    for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) {
      if (x < N - 1 && !open[x][z][0]) wall(cx(x) + CELL / 2, cx(z) - CELL / 2, cx(x) + CELL / 2, cx(z) + CELL / 2);
      if (z < N - 1 && !open[x][z][1]) wall(cx(x) - CELL / 2, cx(z) + CELL / 2, cx(x) + CELL / 2, cx(z) + CELL / 2);
    }
    for (const [x, z] of holes) { const m = cyl(HOLE_R, HOLE_R, 0.02, P.ink, 14); m.position.set(cx(x), 0.012, cx(z)); m.castShadow = false; board.add(m); }
    const pad = cyl(0.5, 0.5, 0.03, P.mint, 16); pad.position.set(cx(goal[0]), 0.016, cx(goal[1])); pad.castShadow = false; board.add(pad);
    const pole = cyl(0.04, 0.04, 1.3, P.ink, 5); pole.position.set(cx(goal[0]) + 0.3, 0.65, cx(goal[1]) - 0.3); board.add(pole);
    const flag = box(0.5, 0.32, 0.04, P.mint, 0.02); flag.position.set(cx(goal[0]) + 0.56, 1.12, cx(goal[1]) - 0.3); board.add(flag);
    reset(); time = Math.min(time + Math.max(6, 27 - level * 2.5), 60); winT = 0;
    stage.setView({ target: [0, 0, -0.4], dir: [0, 1, 0.55], width: size + 1.6, height: size + 3.4 });
    stage.shadowArea(size * 0.8, 0, 0, 0);
  };
  const reset = () => { b.x = cx(start[0]); b.z = cx(start[1]); b.vx = b.vz = 0; fall = 0; marble.scale.setScalar(1); marble.position.y = R; };
  time = 22; build();
  const hud = () => ctx.info(`Level ${level} · ${Math.ceil(time)} s`);

  return {
    update(dt) {
      if (over) return;
      const inp = ctx.input;
      if (!useBot) {
        const ax = inp.axisX(), ay = inp.axisY();
        if (ax || ay) { wantX = ax; wantZ = -ay; }
        else if (inp.down) { wantX = clamp((inp.x - inp.startX) * 2.6 * Math.max(1, stage.aspect), -1, 1); wantZ = clamp(-(inp.y - inp.startY) * 2.6, -1, 1); }
        else { wantX = 0; wantZ = 0; }
      }
      tx = damp(tx, wantX, 9, dt); tz = damp(tz, wantZ, 9, dt);
      if (!ctx.reducedMotion) { board.rotation.z = -tx * 0.16; board.rotation.x = tz * 0.16; }
      time -= dt; hud();
      if (time <= 0) { over = true; ctx.sfx('lose'); ctx.end({ note: `Time ran out on level ${level}.` }); return; }
      if (winT > 0) { winT -= dt; marble.position.y = R + Math.abs(Math.sin(winT * 12)) * 0.5; if (winT <= 0) build(); return; }
      if (fall > 0) { fall -= dt; marble.scale.setScalar(Math.max(0.05, fall / 0.45)); marble.position.y = R - (0.45 - fall) * 1.6; if (fall <= 0) { reset(); } return; }
      const steps = 4, h = dt / steps;
      for (let i = 0; i < steps; i++) {
        b.vx += tx * 13 * h; b.vz += tz * 13 * h;
        const k = Math.exp(-0.9 * h); b.vx *= k; b.vz *= k;
        b.x += b.vx * h; b.z += b.vz * h;
        const hit = bounce(b, R + 0.1, walls, 0.35);
        if (hit > 2.2) { ctx.sfx('tap', 0.5 + Math.min(hit / 8, 1)); ctx.buzz(8); }
      }
      marble.position.set(b.x, R, b.z); marble.rotation.x += b.vz * dt / R; marble.rotation.z -= b.vx * dt / R;
      for (const [hx, hz] of holes) if (Math.hypot(b.x - cx(hx), b.z - cx(hz)) < HOLE_R - 0.06) { fall = 0.45; time = Math.max(0.5, time - 4); ctx.sfx('hit'); ctx.buzz(50); ctx.toast('Down the hole: 4 seconds lost'); b.x = cx(hx); b.z = cx(hz); marble.position.set(b.x, R, b.z); }
      if (Math.hypot(b.x - cx(goal[0]), b.z - cx(goal[1])) < 0.42) { winT = 0.7; ctx.addScore(100 + Math.ceil(time)); ctx.sfx('win'); ctx.toast(`Level ${level} clear`); b.vx = b.vz = 0; }
    },
    bot() {
      useBot = true;
      if (fall > 0 || winT > 0) { wantX = wantZ = 0; return; }
      const path = route(cellOf(b.x), cellOf(b.z), goal[0], goal[1]);
      // Head for the next cell, but only once the marble is close to the middle of this one.
      const here = path[0] ?? [cellOf(b.x), cellOf(b.z)], next = path[1] ?? here;
      const offHere = Math.hypot(b.x - cx(here[0]), b.z - cx(here[1]));
      const along = next[0] !== here[0] ? Math.abs(b.z - cx(here[1])) : Math.abs(b.x - cx(here[0]));
      const tgt = along < 0.22 || offHere > CELL * 0.6 ? next : here;
      const speed = ctx.attract ? 2.6 : 3.4;
      const dx = cx(tgt[0]) - b.x, dz = cx(tgt[1]) - b.z, d = Math.hypot(dx, dz) || 1;
      const vx = (dx / d) * Math.min(speed, d * 3.5), vz = (dz / d) * Math.min(speed, d * 3.5);
      wantX = clamp((vx - b.vx) * 0.9, -1, 1); wantZ = clamp((vz - b.vz) * 0.9, -1, 1);
    },
  };
}
