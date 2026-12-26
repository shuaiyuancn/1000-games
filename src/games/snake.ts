import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, Grid } from '../engine/kit';

// Snake. "garden-snake": eat and grow. Hitting a wall or yourself ends the run.
const DIRS = { right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] } as const;
export default function create(ctx: Ctx): Game {
  const { scene } = ctx, g = new Grid(11, 15, 1), fx = new Fx(scene);
  scene.add(slab(60, 60, P.moss, -0.3)); g.floor(scene, 0x86cf7c, 0x7cc672);
  const rim = box(g.cols + 0.6, 0.3, g.rows + 0.6, P.bark, 0.1); rim.position.y = -0.22; scene.add(rim);
  let body: [number, number][] = [[5, 9], [5, 10], [5, 11]], dir: [number, number] = [0, -1], queue: [number, number][] = [], t = 0, over = false, food: [number, number] = [5, 4];
  const segs: THREE.Mesh[] = [];
  const apple = ball(0.36, P.coral, 1); const leaf = box(0.2, 0.08, 0.12, P.leaf, 0.03); leaf.position.set(0.1, 0.36, 0); apple.add(leaf); scene.add(apple);
  const head = new THREE.Group(); const hb = box(0.92, 0.6, 0.92, 0x2f9e6a, 0.22); hb.position.y = 0.3; head.add(hb);
  for (const s of [-1, 1]) { const e = ball(0.11, P.white, 0); e.position.set(s * 0.22, 0.55, -0.3); const p = ball(0.06, P.ink, 0); p.position.set(s * 0.22, 0.6, -0.38); head.add(e, p); }
  scene.add(head);
  const free = (c: number, r: number) => g.inside(c, r) && !body.some(([x, y]) => x === c && y === r);
  const placeFood = () => { for (let i = 0; i < 500; i++) { const c = Math.floor(ctx.rand() * g.cols), r = Math.floor(ctx.rand() * g.rows); if (free(c, r)) { food = [c, r]; break; } } apple.position.set(g.x(food[0]), 0.36, g.z(food[1])); apple.scale.setScalar(0.01); fx.to(apple.scale, { x: 1, y: 1, z: 1 }, 0.25); };
  const draw = () => {
    while (segs.length < body.length - 1) { const m = box(0.84, 0.5, 0.84, segs.length % 2 ? P.mint : 0x45c296, 0.2); scene.add(m); segs.push(m); }
    body.forEach(([c, r], i) => { const o = i === 0 ? head : segs[i - 1]; o.position.set(g.x(c), i === 0 ? 0 : 0.25, g.z(r)); });
    head.rotation.y = Math.atan2(-dir[0], -dir[1]);
  };
  placeFood(); draw(); g.view(ctx, 0.45, 1.2, 3.4); ctx.info('Eat the apples');
  const step = () => {
    const q = queue.shift(); if (q && !(q[0] === -dir[0] && q[1] === -dir[1])) dir = q;
    const [hx, hy] = body[0], nx = hx + dir[0], ny = hy + dir[1], eat = nx === food[0] && ny === food[1];
    if (!g.inside(nx, ny) || body.slice(0, eat ? body.length : -1).some(([x, y]) => x === nx && y === ny)) { over = true; ctx.sfx('hit'); ctx.buzz(80); ctx.stage.shake(0.3, 0.3); ctx.end({ note: `Your snake grew to ${body.length} long.` }); return; }
    body.unshift([nx, ny]); if (eat) { ctx.addScore(10); ctx.sfx('coin', 1 + Math.min(body.length, 30) * 0.02); ctx.buzz(10); fx.burst(g.x(nx), 0.4, g.z(ny), P.coral, 6); placeFood(); } else body.pop();
    draw();
  };
  return {
    update(dt) {
      fx.update(dt); if (over) return;
      const s = ctx.input.swipe; if (s && queue.length < 2) queue.push([...DIRS[s]] as [number, number]);
      t += dt; const every = Math.max(0.075, 0.17 - body.length * 0.0022); while (t >= every && !over) { t -= every; step(); }
      apple.rotation.y += dt * 2;
    },
    bot() {
      if (queue.length) return;
      // Breadth-first search to the apple; if there is no route, take any safe step.
      const [hx, hy] = body[0], key = (c: number, r: number) => c + r * g.cols, prev = new Map<number, number>([[key(hx, hy), -1]]), q: [number, number][] = [[hx, hy]];
      let found = false;
      while (q.length && !found) { const [c, r] = q.shift()!; for (const d of Object.values(DIRS)) { const nc = c + d[0], nr = r + d[1]; if (!free(nc, nr) || prev.has(key(nc, nr))) continue; prev.set(key(nc, nr), key(c, r)); if (nc === food[0] && nr === food[1]) { found = true; break; } q.push([nc, nr]); } }
      let next: [number, number] | null = null;
      if (found) { let k = key(food[0], food[1]); while (prev.get(k) !== key(hx, hy)) k = prev.get(k)!; next = [(k % g.cols) - hx, Math.floor(k / g.cols) - hy]; }
      else for (const d of Object.values(DIRS)) if (free(hx + d[0], hy + d[1])) { next = [d[0], d[1]]; break; }
      if (!ctx.attract && ctx.rand() < 0.004) next = [dir[1], dir[0]];
      if (next && (next[0] !== dir[0] || next[1] !== dir[1])) queue.push(next);
    },
  };
}
