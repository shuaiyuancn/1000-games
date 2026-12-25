import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, box, mat } from '../engine/stage';
import { P } from '../engine/palette';
import { person } from '../engine/kit';

// Bridge Builder Hero. Hold to grow a plank, let go to drop it across the gap:
//  plank-hero      classic: too short or too long and you fall
//  moving-pillars  the next pillar drifts until the plank lands
//  under-and-over  tap while walking to flip under the plank for gems
//  heavy-hero      the plank grows faster and faster and snaps past five metres
//  double-bridge   pillars sit at different heights: stop the falling plank at the right angle
interface Pil { o: THREE.Mesh; x: number; w: number; y: number; ph: number; amp: number }
type Phase = 'aim' | 'grow' | 'fall' | 'walk' | 'drop';
export default function create(ctx: Ctx): Game {
  const { scene, stage } = ctx, V = ctx.variant, moving = V === 'moving-pillars', under = V === 'under-and-over', heavy = V === 'heavy-hero', dbl = V === 'double-bridge';
  const water = box(200, 1, 12, 0x4fb7dd, 0.02); water.position.y = -7; scene.add(water);
  const me = person(ctx.colors[0]); me.rotation.y = -Math.PI / 2; scene.add(me);
  const pils: Pil[] = []; let n = 0;
  const addPil = (x: number, w: number, y: number) => { const o = box(w, 8, 2.4, n % 2 ? P.grape : P.slate, 0.1), c = box(Math.min(0.35, w), 0.06, 2.42, P.coral, 0.01); c.position.y = 4.01; o.add(c); scene.add(o); const p = { o, x, w, y, ph: ctx.rand() * 6, amp: 0 }; pils.push(p); n++; return p; };
  const next = () => { const a = pils[pils.length - 1], d = Math.min(1, n / 30), w = Math.max(0.7, 2.2 - d * 1.2 - ctx.rand() * 0.7), gap = 1.3 + ctx.rand() * (heavy ? 2.6 : 2.2 + d * 1.6);
    const p = addPil(a.x + a.w / 2 + gap + w / 2, w, dbl ? Math.max(-1.6, Math.min(1.6, a.y + (ctx.rand() - 0.5) * 2.4)) : 0); if (moving) p.amp = Math.min(0.45 + d * 0.5, gap - 0.9); return p; };
  addPil(0, 2.4, 0); next(); next();
  let phase: Phase = 'aim', len = 0, ang = Math.PI / 2, cur = 0, wx = 0, tm = 0, over = false, useBot = false, hold = false, tapped = false, flip = 1, growT = 0, ok = false, stopAng = -9, botLen = 0;
  const plank = box(1, 0.14, 0.5, P.wood, 0.03); scene.add(plank); plank.visible = false;
  const old: THREE.Mesh[] = [], gems: { o: THREE.Mesh; x: number }[] = [];
  const px = (p: Pil) => p.x + (p.amp ? Math.sin(tm * 1.6 + p.ph) * p.amp : 0);
  const edge = () => { const p = pils[cur]; return px(p) + p.w / 2; };
  const fail = (note: string) => { phase = 'drop'; failNote = note; ctx.sfx('lose'); };
  let failNote = '', vy = 0, camX = 2, camY = 0, lives = 3;
  const placeGems = () => { if (!under) return; const a = pils[cur], b = pils[cur + 1], gap = b.x - b.w / 2 - (a.x + a.w / 2); for (let k = 0; k < (gap > 2.4 ? 2 : 1); k++) { const gx = a.x + a.w / 2 + gap * (k + 1) / ((gap > 2.4 ? 2 : 1) + 1), o = ball(0.22, mat(P.mint, { emissive: P.mint }), 0); o.position.set(gx, -0.75, 0); scene.add(o); gems.push({ o, x: gx }); } };
  placeGems();
  return {
    update(dt) {
      tm += dt; const inp = ctx.input;
      if (!useBot) { hold = inp.down || inp.keys.has('Space'); tapped = inp.justDown || inp.hit('Space'); }
      for (const p of pils) { p.o.position.set(px(p), p.y - 4, 0); }
      const a = pils[cur], b = pils[cur + 1], base = edge(), by = a.y;
      if (over) return;
      if (phase === 'aim') { wx = base - 0.45; if (hold) { phase = 'grow'; len = 0; growT = 0; plank.visible = true; } }
      else if (phase === 'grow') { growT += dt; len += (heavy ? 2.2 + growT * 4.5 : 3.6) * dt; if (heavy && len > 5) { ctx.sfx('hit'); ctx.toast('Snap!'); plank.visible = false; phase = 'aim'; lives--; ctx.info(`Planks left ${lives}`); if (lives <= 0) { over = true; ctx.end({ note: 'You snapped your last plank.' }); } hold = false; return; }
        if (!hold) { phase = 'fall'; ang = Math.PI / 2; stopAng = -9; ctx.sfx('whoosh'); } }
      else if (phase === 'fall') { ang -= (dbl ? 1.5 : 5) * dt; const target = dbl ? -1.2 : 0;
        if (dbl && tapped) stopAng = ang;
        if (ang <= target || stopAng > -9) { if (!dbl) ang = 0; b.amp = 0; b.x = px(b); const tx = base + Math.cos(ang) * len, ty = by + Math.sin(ang) * len, bx = b.x;
          ok = dbl ? tx >= bx - b.w / 2 - 0.1 && tx <= bx + b.w / 2 + 0.1 && Math.abs(ty - b.y) < 0.45 : tx >= bx - b.w / 2 && tx <= bx + b.w / 2;
          if (ok && Math.abs(tx - bx) < 0.2) { ctx.addScore(1); ctx.toast('Perfect +1'); ctx.sfx('coin', 1.3); } else ctx.sfx('thud'); phase = 'walk'; flip = 1; } }
      else if (phase === 'walk') { wx += 4.2 * dt; me.step(tm * 12); if (under && tapped) { flip = -flip; ctx.sfx('blip'); }
        const tipX = base + Math.cos(ang) * len;
        for (let i = gems.length - 1; i >= 0; i--) if (flip < 0 && Math.abs(gems[i].x - wx) < 0.4) { scene.remove(gems[i].o); gems.splice(i, 1); ctx.addScore(1); ctx.sfx('coin'); }
        if (ok) { if (flip < 0 && wx > b.x - b.w / 2 - 0.3) return fail('You hit the pillar. Flip back up before the end of the plank.');
          if (wx >= b.x) { cur++; ctx.addScore(1); ctx.sfx('pop'); const pm = box(len, 0.14, 0.5, P.wood, 0.03); pm.position.copy(plank.position); pm.rotation.copy(plank.rotation); scene.add(pm); old.push(pm); if (old.length > 4) scene.remove(old.shift()!); plank.visible = false; for (const g of gems.splice(0)) scene.remove(g.o); next(); placeGems(); phase = 'aim'; botLen = 0; if (pils.length > 7) { scene.remove(pils.shift()!.o); cur--; } } }
        else if (wx > tipX) fail(len < b.x - b.w / 2 - base ? 'The plank was too short.' : 'The plank was too long.'); }
      else if (phase === 'drop') { vy -= 22 * dt; me.position.y += vy * dt; me.rotation.z -= dt * 3; if (me.position.y < -8) { over = true; stage.shake(0.3, 0.2); ctx.end({ note: failNote }); } }
      if (phase !== 'drop') { const t = phase === 'walk' && ok ? Math.max(0, Math.min(1, (wx - base) / Math.max(0.1, Math.cos(ang) * len))) : 0; const wy = phase === 'walk' && wx > base ? (wx < b.x - b.w / 2 ? by + Math.sin(ang) * len * t : b.y) : by; me.position.set(wx, wy + (flip < 0 ? -0.1 : 0), 0); me.scale.y = flip; }
      if (plank.visible) { plank.scale.x = Math.max(0.01, len); plank.rotation.z = ang; plank.position.set(base + Math.cos(ang) * len / 2, by + Math.sin(ang) * len / 2 + 0.05, 0); }
      for (const g of gems) g.o.rotation.y += dt * 3;
      camX += (wx + 2.4 - camX) * Math.min(1, dt * 5); camY += (by - camY) * Math.min(1, dt * 3);
      stage.setView({ target: [camX, camY + 1.6, 0], dir: [0, 0.2, 1], width: 9.5, height: 13 }); stage.shadowArea(12, camX, 0, 0);
    },
    bot() {
      useBot = true; tapped = false; const a = pils[cur], b = pils[cur + 1], base = edge();
      if (phase === 'aim') { hold = tm > 0.5; if (!botLen) { const err = ctx.attract ? (ctx.rand() - 0.5) * 0.3 : (ctx.rand() - 0.5) * b.w * (ctx.rand() < 0.14 ? 3 : 0.7); botLen = Math.max(0.5, Math.hypot(b.x - base, dbl ? b.y - a.y : 0) + err); } }
      else if (phase === 'grow') hold = len < (moving ? px(b) - base + (ctx.attract ? 0 : (ctx.rand() - 0.5) * b.w * 0.5) : botLen) - 0.06;
      else if (phase === 'fall' && dbl) { if (ang <= Math.atan2(b.y - a.y, b.x - base) + 0.03) tapped = true; }
      else if (phase === 'walk' && under && ok) { const gNear = gems.some((g) => Math.abs(g.x - wx) < 0.5), safe = wx < b.x - b.w / 2 - 0.8 && wx > base + 0.3; const want = gNear && safe ? -1 : 1; if (want !== flip) tapped = true; }
    },
  };
}
