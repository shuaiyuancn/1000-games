import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, cone, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { bounce, clearLine, type Seg } from '../engine/phys2d';
import { clamp } from '../engine/rng';

// Mini Golf. Version "windmill-golf": six holes with windmill gates and spinners that you have to time.
interface Hole {
  par: number; tee: [number, number]; cup: [number, number];
  /** Outline of the green, clockwise, as x,z pairs. */
  green: number[];
  blocks?: [number, number, number, number][];          // x, z, width, depth
  mills?: { x: number; z: number; gap: number; wall: [number, number]; speed: number }[]; // a wall across x range with a gated gap
  spinners?: { x: number; z: number; len: number; speed: number }[];
  /** Points the automatic player aims for, in order. */
  path: [number, number][];
}
const HOLES: Hole[] = [
  { par: 2, tee: [0, 6], cup: [0, -6], green: [-2.2, -7.5, 2.2, -7.5, 2.2, 7.5, -2.2, 7.5], path: [[0, -6]] },
  { par: 3, tee: [-2.6, 6], cup: [3, -5.6], green: [-4.4, -7.4, 4.6, -7.4, 4.6, -3.6, -0.8, -3.6, -0.8, 7.5, -4.4, 7.5], path: [[-2.6, -5.2], [3, -5.6]] },
  { par: 3, tee: [0, 6.2], cup: [0, -6], green: [-3, -7.5, 3, -7.5, 3, 7.5, -3, 7.5], mills: [{ x: 0, z: 0, gap: 1.5, wall: [-3, 3], speed: 1.5 }], path: [[0, 1.6], [0, -6]] },
  { par: 3, tee: [-2.4, 6.2], cup: [2.4, -6.2], green: [-4, -7.5, 4, -7.5, 4, 7.5, -4, 7.5], blocks: [[-1.6, 2.2, 4.8, 0.9], [1.6, -2.2, 4.8, 0.9]], path: [[2.9, 4.2], [2.9, 0], [-2.9, 0], [-2.9, -4.4], [2.4, -6.2]] },
  { par: 3, tee: [0, 6.2], cup: [0, -6.2], green: [-3.6, -7.5, 3.6, -7.5, 3.6, 7.5, -3.6, 7.5], spinners: [{ x: 0, z: 0, len: 2.5, speed: 1.3 }], blocks: [[-2.7, -3.4, 1.8, 0.8], [2.7, -3.4, 1.8, 0.8]], path: [[0, 3.3], [0, -6.2]] },
  { par: 4, tee: [-3, 6.4], cup: [3.2, 5.6], green: [-4.6, -7.5, 4.6, -7.5, 4.6, 7.5, 1.4, 7.5, 1.4, -2.6, -1.4, -2.6, -1.4, 7.5, -4.6, 7.5], mills: [{ x: -3, z: 1.2, gap: 1.5, wall: [-4.6, -1.4], speed: 1.8 }], spinners: [{ x: 3, z: 0.5, len: 1.3, speed: -1.6 }], path: [[-3, 2.6], [-3, -5], [3, -5], [3.2, 5.6]] },
];
const R = 0.24, CUP_R = 0.42, MAX_POWER = 21, STROKE_LIMIT = 8;

export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx;
  scene.add(slab(120, 120, P.leaf, -0.3));
  const course = new THREE.Group(); scene.add(course);
  // Trees and bushes around the course.
  for (let i = 0; i < 40; i++) {
    const side = i % 2 ? 1 : -1, x = side * (6.2 + ctx.rand() * 9), z = -14 + ctx.rand() * 26, h = 1.2 + ctx.rand() * 1.8;
    if (i % 3 === 0) { const bush = ball(0.5 + ctx.rand() * 0.5, P.moss, 0); bush.position.set(x, 0, z); bush.scale.y = 0.7; scene.add(bush); continue; }
    const trunk = cyl(0.12, 0.16, 0.6, P.bark, 5); trunk.position.set(x, 0, z); const top = cone(0.7 + ctx.rand() * 0.3, h, P.moss, 6); top.position.set(x, 0.3 + h / 2, z); scene.add(trunk, top);
  }
  const bal = ball(R, P.white, 2); scene.add(bal);
  const dots: THREE.Mesh[] = []; for (let i = 0; i < 9; i++) { const d = ball(0.09, mat(P.cream, { emissive: P.cream }), 0); d.castShadow = false; d.visible = false; scene.add(d); dots.push(d); }

  let hi = 0, hole = HOLES[0], walls: Seg[] = [], strokes = 0, total = 0, done = false, sinkT = 0, rollT = 0;
  const b = { x: 0, z: 0, vx: 0, vz: 0 }; let last = { x: 0, z: 0 };
  let mills: { def: NonNullable<Hole['mills']>[number]; rotor: THREE.Group; a: number; seg: Seg }[] = [];
  let spinners: { def: NonNullable<Hole['spinners']>[number]; bar: THREE.Object3D; a: number }[] = [];
  let kAng = -Math.PI / 2, kPow = 0.5, kShow = false, botWait = 0.8;

  const wallBox = (x1: number, z1: number, x2: number, z2: number, color: number = P.cream) => {
    const len = Math.hypot(x2 - x1, z2 - z1), w = box(len + 0.3, 0.5, 0.3, color, 0.1);
    w.position.set((x1 + x2) / 2, 0.25, (z1 + z2) / 2); w.rotation.y = -Math.atan2(z2 - z1, x2 - x1); course.add(w);
  };
  const build = () => {
    hole = HOLES[hi]; course.clear(); walls = []; mills = []; spinners = [];
    const g = hole.green, shape = new THREE.Shape();
    for (let i = 0; i < g.length; i += 2) { if (i === 0) shape.moveTo(g[i], -g[i + 1]); else shape.lineTo(g[i], -g[i + 1]); }
    const turf = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(0x74c47a)); turf.rotation.x = -Math.PI / 2; turf.receiveShadow = true; course.add(turf);
    for (let i = 0; i < g.length; i += 2) { const j = (i + 2) % g.length; walls.push([g[i], g[i + 1], g[j], g[j + 1]]); wallBox(g[i], g[i + 1], g[j], g[j + 1]); }
    for (const [x, z, w, d] of hole.blocks ?? []) {
      const m = box(w, 0.6, d, P.wood, 0.12); m.position.set(x, 0.3, z); course.add(m);
      walls.push([x - w / 2, z - d / 2, x + w / 2, z - d / 2], [x + w / 2, z - d / 2, x + w / 2, z + d / 2], [x + w / 2, z + d / 2, x - w / 2, z + d / 2], [x - w / 2, z + d / 2, x - w / 2, z - d / 2]);
    }
    for (const def of hole.mills ?? []) {
      const [wa, wb] = def.wall;
      if (wa < def.x - def.gap / 2) { walls.push([wa, def.z, def.x - def.gap / 2, def.z]); wallBox(wa, def.z, def.x - def.gap / 2, def.z, P.wood); }
      if (wb > def.x + def.gap / 2) { walls.push([def.x + def.gap / 2, def.z, wb, def.z]); wallBox(def.x + def.gap / 2, def.z, wb, def.z, P.wood); }
      // The mill stands over the gap: two legs, a cap, and four sails that sweep through the opening.
      const mill = new THREE.Group(); mill.position.set(def.x, 0, def.z);
      for (const s of [-1, 1]) { const leg = box(0.34, 2.6, 0.5, P.cream, 0.08); leg.position.set(s * (def.gap / 2 + 0.17), 1.3, 0); mill.add(leg); }
      const top = box(def.gap + 0.9, 1.5, 0.7, P.cream, 0.12); top.position.y = 3.1; mill.add(top);
      const roof = cone(1.15, 1.1, P.coral, 4); roof.position.y = 4.4; roof.rotation.y = Math.PI / 4; mill.add(roof);
      const rotor = new THREE.Group(); rotor.position.set(0, 2.5, 0.55);
      for (let k = 0; k < 4; k++) { const arm = new THREE.Group(); const sail = box(0.5, 2.3, 0.08, P.sun, 0.03); sail.position.y = 1.3; arm.add(sail); arm.rotation.z = (k * Math.PI) / 2; rotor.add(arm); }
      const hub = cyl(0.2, 0.2, 0.3, P.ink, 8); hub.rotation.x = Math.PI / 2; rotor.add(hub);
      mill.add(rotor); course.add(mill);
      mills.push({ def, rotor, a: 0.6, seg: [def.x - def.gap / 2, def.z, def.x + def.gap / 2, def.z] });
    }
    for (const def of hole.spinners ?? []) {
      const bar = new THREE.Group(); const m = box(def.len * 2, 0.45, 0.3, P.coral, 0.1); m.position.y = 0.25; const hub = cyl(0.28, 0.28, 0.6, P.ink, 8); hub.position.y = 0.3;
      bar.add(m, hub); bar.position.set(def.x, 0, def.z); course.add(bar); spinners.push({ def, bar, a: 0 });
    }
    const cup = cyl(CUP_R, CUP_R, 0.04, P.ink, 14); cup.position.set(hole.cup[0], 0.02, hole.cup[1]); cup.castShadow = false; course.add(cup);
    const pole = cyl(0.04, 0.04, 2, P.cream, 6); pole.position.set(hole.cup[0], 1, hole.cup[1]); course.add(pole);
    const flag = cone(0.35, 0.7, P.coral, 3); flag.rotation.z = -Math.PI / 2; flag.position.set(hole.cup[0] + 0.36, 1.75, hole.cup[1]); course.add(flag);
    const tee = cyl(0.5, 0.5, 0.03, P.sky, 14); tee.position.set(hole.tee[0], 0.015, hole.tee[1]); tee.castShadow = false; course.add(tee);
    b.x = hole.tee[0]; b.z = hole.tee[1]; b.vx = b.vz = 0; last = { x: b.x, z: b.z }; strokes = 0; done = false; sinkT = 0; bal.visible = true; bal.scale.setScalar(1);
    kAng = Math.atan2(hole.path[0][1] - b.z, hole.path[0][0] - b.x); botWait = 0.9;
    ctx.info(`Hole ${hi + 1} of ${HOLES.length} · Par ${hole.par}`);
    stage.setView({ target: [0, 0, -0.7], dir: [0, 1, 0.5], width: 10.4, height: 17 });
    stage.shadowArea(11, 0, 0, 0);
  };
  const moving = () => Math.hypot(b.vx, b.vz) > 0.01;
  const millOpen = (m: (typeof mills)[number]) => Math.abs(Math.sin(m.a * 2)) > 0.5; // a sail is in the gap when it points down
  const shoot = (ang: number, power: number) => {
    if (moving() || done) return;
    last = { x: b.x, z: b.z };
    b.vx = Math.cos(ang) * power; b.vz = Math.sin(ang) * power; strokes++; total++; ctx.setScore(total); rollT = 0;
    ctx.sfx('thud', 0.8 + power / MAX_POWER); ctx.buzz(15); kShow = false;
  };
  const aimLine = (ang: number, power: number) => {
    dots.forEach((d, i) => { d.visible = true; const t = (i + 1) * 0.42 * (0.35 + power / MAX_POWER); d.position.set(b.x + Math.cos(ang) * t, 0.15, b.z + Math.sin(ang) * t); d.scale.setScalar(1.25 - i * 0.07); });
  };
  const finishHole = (msg: string) => {
    done = true; ctx.toast(msg);
    sinkT = 1.5;
  };
  build();
  const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(); let dragging = false;

  return {
    update(dt) {
      for (const m of mills) { m.a += m.def.speed * dt; m.rotor.rotation.z = m.a; }
      for (const s of spinners) { s.a += s.def.speed * dt; s.bar.rotation.y = -s.a; }
      if (done) {
        sinkT -= dt; if (bal.visible && !moving()) bal.scale.setScalar(Math.max(0.01, bal.scale.x - dt * 3));
        if (sinkT <= 0) {
          if (hi + 1 >= HOLES.length) { const par = HOLES.reduce((s, h) => s + h.par, 0), d = total - par; done = false; sinkT = 9e9; ctx.end({ won: d <= 0, note: `Par for the course is ${par}. You were ${d === 0 ? 'level' : d < 0 ? `${-d} under` : `${d} over`}.` }); done = true; }
          else { hi++; build(); }
        }
        return;
      }
      if (moving()) {
        dots.forEach((d) => (d.visible = false)); rollT += dt;
        const steps = 6, h = dt / steps;
        for (let i = 0; i < steps; i++) {
          b.x += b.vx * h; b.z += b.vz * h;
          const segs = [...walls];
          for (const m of mills) if (!millOpen(m)) segs.push(m.seg);
          for (const s of spinners) segs.push([s.def.x - Math.cos(s.a) * s.def.len, s.def.z - Math.sin(s.a) * s.def.len, s.def.x + Math.cos(s.a) * s.def.len, s.def.z + Math.sin(s.a) * s.def.len]);
          const hit = bounce(b, R + 0.14, segs, 0.72);
          if (hit > 1.5) ctx.sfx('tap', 0.6 + Math.min(hit / 15, 1));
          const sp = Math.hypot(b.vx, b.vz), dc = Math.hypot(b.x - hole.cup[0], b.z - hole.cup[1]);
          if (dc < CUP_R - 0.06 && sp < 11) {
            b.vx = b.vz = 0; b.x = hole.cup[0]; b.z = hole.cup[1]; ctx.sfx('coin'); ctx.buzz(30);
            const d = strokes - hole.par;
            finishHole(strokes === 1 ? 'Hole in one!' : d <= -2 ? 'Eagle!' : d === -1 ? 'Birdie!' : d === 0 ? 'Par' : d === 1 ? 'Bogey' : `${strokes} strokes`);
            break;
          }
        }
        const sp = Math.hypot(b.vx, b.vz);
        if (sp > 0) { const ns = Math.max(0, sp - (2.6 + sp * 0.55) * dt); b.vx *= ns / sp; b.vz *= ns / sp; if (ns < 0.25 || rollT > 12) b.vx = b.vz = 0; }
        if (Math.abs(b.x) > 6 || Math.abs(b.z) > 9) { b.x = last.x; b.z = last.z; b.vx = b.vz = 0; ctx.toast('Out of bounds'); }
        if (!moving() && !done && strokes >= STROKE_LIMIT) { total++; ctx.setScore(total); finishHole('Stroke limit, moving on'); }
        bal.rotation.x += b.vz * dt * 3; bal.rotation.z -= b.vx * dt * 3;
      } else {
        const inp = ctx.input;
        if (inp.justDown && inp.ground(0, p0)) dragging = true;
        if (dragging && inp.ground(0, p1)) {
          const dx = p0.x - p1.x, dz = p0.z - p1.z, pull = Math.hypot(dx, dz), power = clamp(pull * 5.2, 0, MAX_POWER);
          if (inp.down) { if (pull > 0.25) aimLine(Math.atan2(dz, dx), power); else dots.forEach((d) => (d.visible = false)); }
          else { dragging = false; dots.forEach((d) => (d.visible = false)); if (pull > 0.25) shoot(Math.atan2(dz, dx), power); }
        } else if (!inp.down) dragging = false;
        const ax = inp.axisX(), ay = inp.axisY();
        if (ax || ay) { kAng += ax * dt * 1.8; kPow = clamp(kPow + ay * dt * 0.7, 0.08, 1); kShow = true; }
        if (kShow && !dragging) aimLine(kAng, kPow * MAX_POWER);
        if (inp.hit('Space') || inp.hit('Enter')) shoot(kAng, kPow * MAX_POWER);
      }
      bal.position.set(b.x, R, b.z);
    },
    bot(dt) {
      if (done || moving()) return;
      if ((botWait -= dt) > 0) return;
      // Aim for the furthest path point that can be seen from the ball.
      let tgt = hole.path[0];
      for (const p of hole.path) if (clearLine(b.x, b.z, p[0], p[1], walls, R + 0.2)) tgt = p;
      const dx = tgt[0] - b.x, dz = tgt[1] - b.z, d = Math.hypot(dx, dz);
      const isCup = tgt === hole.path[hole.path.length - 1];
      for (const m of mills) {
        const crosses = (b.z - m.def.z) * (tgt[1] - m.def.z) < 0;
        if (crosses) { // wait for the sails to clear by the time the ball arrives
          const eta = Math.abs(b.z - m.def.z) / 9, a = m.a + m.def.speed * eta;
          if (Math.abs(Math.sin(a * 2)) < 0.8) return;
        }
      }
      const noise = (ctx.rand() - 0.5) * (ctx.attract ? 0.05 : 0.11);
      // Speed that rolls out a little past the target, from the friction model above.
      const power = clamp(Math.sqrt(2 * 2.6 * d) + 0.72 * d + (isCup ? 1.2 : 0.4), 3, isCup ? 13 : MAX_POWER);
      shoot(Math.atan2(dz, dx) + noise, power * (1 + (ctx.rand() - 0.5) * 0.12));
      botWait = 0.7;
    },
  };
}
