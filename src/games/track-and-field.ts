import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { box, cyl, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx, person } from '../engine/kit';

// Track and Field. Tap quickly to run; press and hold at the right moment for jumps and throws.
//  hundred-metres  tap fast, but not frantically, to out-sprint three rivals
//  hurdle-rhythm   the run is automatic: tap to clear each hurdle
//  long-jump-lab   sprint, then hold at the board to set the angle and let go
//  javelin-arc     sprint, then hold and release for the best arc
//  decathlon-dash  all four events in a row on one tank of stamina
type Ev = 'sprint' | 'hurdles' | 'jump' | 'javelin';
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, deca = V === 'decathlon-dash', fx = new Fx(scene);
  const order: Ev[] = deca ? ['sprint', 'jump', 'javelin', 'hurdles'] : [V === 'hundred-metres' ? 'sprint' : V === 'hurdle-rhythm' ? 'hurdles' : V === 'long-jump-lab' ? 'jump' : 'javelin'];
  scene.add(slab(400, 40, 0x58b368, -0.02)); const track = slab(400, 6, 0xd9724a, 0); scene.add(track);
  for (let i = -1; i <= 2; i++) { const l = slab(400, 0.06, P.white, 0.01); l.position.z = i * 1.4 - 0.7; scene.add(l); }
  const me = person(ctx.colors[0]); me.rotation.y = -Math.PI / 2; scene.add(me);
  const rivals = [P.grape, P.sky, P.sun].map((c, i) => { const p = person(c); p.rotation.y = -Math.PI / 2; p.position.z = -(i + 1) * 1.4; scene.add(p); return { p, x: 0, v: 0, top: 7.3 + ctx.rand() * 0.9 }; });
  const props = new THREE.Group(); scene.add(props); const jav = cyl(0.03, 0.03, 1.8, P.sun, 5); scene.add(jav); jav.visible = false;
  let ei = 0, ev: Ev = order[0], x = 0, v = 0, y = 0, vy = 0, tm = 0, evT = 0, over = false, useBot = false, tapped = false, held = false, lastTap = -1, stamina = 100, phase: 'ready' | 'run' | 'angle' | 'air' | 'done' = 'ready', angle = 0, attempt = 0, best = 0, wait = 1, botT = 0, stumble = 0, total = 0, jx = 0, jy = 0, jvx = 0, jvy = 0, hurdleHit = 0;
  const LEN = 60, BOARD = 24, hurdles: { x: number; o: THREE.Object3D; hit: boolean }[] = [];
  const setup = () => { props.clear(); hurdles.length = 0; x = 0; v = 0; y = 0; vy = 0; evT = 0; phase = 'ready'; wait = 1; angle = 0; stumble = 0; jav.visible = false; for (const r of rivals) { r.x = 0; r.v = 0; r.p.visible = ev === 'sprint' || ev === 'hurdles'; }
    const line = (px: number, c: number) => { const l = slab(0.25, 6, c, 0.015); l.position.x = px; props.add(l); };
    if (ev === 'sprint' || ev === 'hurdles') { line(0, P.white); line(LEN, P.sun); }
    if (ev === 'hurdles') for (let i = 0; i < 9; i++) { const o = new THREE.Group(), bar = box(0.1, 0.12, 1.2, P.white, 0.03); bar.position.y = 0.8; for (const s of [-1, 1]) { const leg = box(0.08, 0.8, 0.08, P.ink, 0.02); leg.position.set(0, 0.4, s * 0.55); o.add(leg); } o.add(bar); o.position.x = 9 + i * 5.6; props.add(o); hurdles.push({ x: 9 + i * 5.6, o, hit: false }); }
    if (ev === 'jump' || ev === 'javelin') { line(BOARD, P.white); const zone = slab(3, 1.3, P.sun, 0.012); zone.position.x = BOARD - 1.5; props.add(zone); const pit = slab(ev === 'jump' ? 12 : 90, 4, ev === 'jump' ? P.sand : 0x6ec77a, 0.014); pit.position.x = BOARD + (ev === 'jump' ? 6.5 : 46); props.add(pit); for (let m = 1; m <= (ev === 'jump' ? 5 : 8); m++) { const mk = slab(0.08, 4, P.white, 0.018); mk.position.x = BOARD + m * (ev === 'jump' ? 2 : 10); props.add(mk); } }
    ctx.toast(ev === 'sprint' ? '100 metres: tap to run' : ev === 'hurdles' ? 'Hurdles: tap to jump' : ev === 'jump' ? 'Long jump: hold at the board' : 'Javelin: hold at the line'); };
  setup();
  const pointsFor = (e: Ev, val: number) => Math.max(0, Math.round(e === 'sprint' ? (15.5 - val) * 130 : e === 'hurdles' ? (17.5 - val) * 110 : e === 'jump' ? val * 130 : val * 9.5));
  const finish = (val: number, note: string) => { phase = 'done'; const pts = pointsFor(ev, val);
    if (ev === 'jump' || ev === 'javelin') { attempt++; if (pts > best) best = pts; ctx.toast(note); const tries = deca ? 2 : 3; if (attempt < tries) { fx.after(1.3, () => { ctx.setScore(total + best); setup(); }); ctx.setScore(total + best); return; } total += best; }
    else { total += pts; ctx.toast(note); }
    ctx.setScore(total); ctx.sfx('win'); ei++;
    if (ei >= order.length) { over = true; fx.after(1.2, () => ctx.end({ won: !deca && (ev === 'sprint' || ev === 'hurdles') ? rivals.every((r) => r.x < LEN) : total >= (deca ? 1800 : 500), note: deca ? `Four events: ${total} points.` : note })); }
    else fx.after(1.4, () => { ev = order[ei]; attempt = 0; best = 0; stamina = Math.min(100, stamina + 35); setup(); }); };
  const tap = () => { if (phase !== 'run' || stumble > 0) return; const dtap = tm - lastTap; lastTap = tm; if (deca) stamina = Math.max(0, stamina - 0.9); const tired = deca && stamina <= 0 ? 0.5 : 1; if (dtap < 0.07) { v = Math.max(0, v - 0.6); return; } v = Math.min(10, v + 1.15 * tired); };
  return {
    update(dt) {
      fx.update(dt); tm += dt; const inp = ctx.input;
      if (!useBot) { tapped = inp.justDown || inp.hit('Space') || inp.hit('ArrowRight') || inp.hit('ArrowLeft'); held = inp.down || inp.keys.has('Space'); }
      const camX = ev === 'javelin' && phase === 'air' ? jx : x; stage.setView({ target: [camX + 1.8, 1.2, 0], dir: [0, 0.22, 1], width: 8.5, height: 7.5 }); stage.shadowArea(10, camX, 0, 0);
      if (over) return;
      if (phase === 'ready') { wait -= dt; if (wait <= 0) { phase = 'run'; ctx.sfx('coin'); if (ev === 'hurdles') v = 6.6; } }
      else if (phase === 'run') { evT += dt; stumble -= dt;
        if (ev === 'hurdles') { v = Math.min(7.4, v + 2.5 * dt); if (tapped && y <= 0) { vy = 7.5; ctx.sfx('blip'); } for (const h of hurdles) if (!h.hit && Math.abs(h.x - x) < 0.3 && y < 0.75) { h.hit = true; h.o.rotation.z = -1.3; v = 3; hurdleHit++; ctx.sfx('hit'); ctx.buzz(40); } }
        else { if (tapped) tap(); v = Math.max(0, v - 3.3 * dt); }
        vy -= 22 * dt; y = Math.max(0, y + vy * dt); x += v * dt;
        for (const r of rivals) { r.v = Math.min(ev === 'hurdles' ? r.top - 0.9 : r.top, r.v + 5 * dt); r.x += r.v * dt; r.p.position.x = r.x; r.p.step(tm * 14); }
        if ((ev === 'sprint' || ev === 'hurdles') && x >= LEN) { const place = 1 + rivals.filter((r) => r.x > x).length; finish(evT * 1.33, `${(evT * 1.33).toFixed(2)} s, place ${place}`); }
        if (ev === 'jump' || ev === 'javelin') { if (x > BOARD) { ctx.sfx('hit'); finish(0, 'Foul: you crossed the line'); } else if (x > BOARD - 3 && held) { phase = 'angle'; angle = 5; } } }
      else if (phase === 'angle') { angle = Math.min(85, angle + 95 * dt); x += v * dt * 0.6; if (x > BOARD) { ctx.sfx('hit'); finish(0, 'Foul: you crossed the line'); } else if (!held) { const a = angle * Math.PI / 180, sp = (ev === 'jump' ? 0.55 + v * 0.75 : 4 + v * 2.3); phase = 'air'; ctx.sfx('whoosh'); if (ev === 'jump') { vy = Math.sin(a) * sp * 1.35; v = Math.cos(a) * sp * 1.35; y = 0.01; } else { jx = x + 0.4; jy = 1.5; jvx = Math.cos(a) * sp; jvy = Math.sin(a) * sp; jav.visible = true; v = 0; } } }
      else if (phase === 'air') { if (ev === 'jump') { vy -= 14 * dt; y += vy * dt; x += v * dt; if (y <= 0) { y = 0; const d = Math.max(0, (x - BOARD) / 2); fx.burst(x, 0.2, 0, P.sand, 8); finish(d, `${d.toFixed(2)} m`); } } else { jvy -= 9 * dt; jx += jvx * dt; jy += jvy * dt; jav.position.set(jx, jy, 0); jav.rotation.z = Math.atan2(jvy, jvx) - Math.PI / 2; if (jy <= 0) { const d = Math.max(0, (jx - BOARD) / 1); ctx.sfx('thud'); finish(d, `${d.toFixed(1)} m`); } } }
      me.position.set(x, y, 0.4); me.step(phase === 'run' || phase === 'angle' ? x * 3 : 1);
      const label = ev === 'sprint' ? `${(evT * 1.33).toFixed(1)} s` : ev === 'hurdles' ? `${(evT * 1.33).toFixed(1)} s  ·  Clipped ${hurdleHit}` : phase === 'angle' ? `Angle ${Math.round(angle)}°` : `Try ${Math.min(attempt + 1, deca ? 2 : 3)}  ·  Speed ${v.toFixed(1)}`;
      ctx.info(deca ? `${ei + 1}/4  ·  Stamina ${Math.round(stamina)}  ·  ${label}` : label);
    },
    bot(dt) {
      useBot = true; tapped = false; botT -= dt; const slow = ctx.attract ? 0 : 0.035;
      if (phase === 'run') { if (ev === 'hurdles') { const h = hurdles.find((q) => !q.hit && q.x > x); if (h && h.x - x < 2.2 + (ctx.attract ? 0 : Math.sin(tm * 3) * 1.1) && y <= 0) tapped = true; } else { held = (ev === 'jump' || ev === 'javelin') && x > BOARD - 2.4; if (botT <= 0) { tap(); botT = 0.1 + slow + ctx.rand() * 0.03; } } }
      else if (phase === 'angle') held = angle < (ev === 'jump' ? 38 : 40) + (ctx.attract ? 0 : (ctx.rand() - 0.5) * 16) && x < BOARD - 0.25;
      else held = false;
    },
  };
}
