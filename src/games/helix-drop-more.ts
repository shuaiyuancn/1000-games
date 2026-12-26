import * as THREE from 'three';
import type { Ctx, Game } from '../engine/game';
import { ball, cyl, mat, slab } from '../engine/stage';
import { P } from '../engine/palette';
import { Fx } from '../engine/kit';

// Helix Drop, four more ways. Turn the tower so the bouncing ball finds the gaps.
//  smash-helix   fall through two gaps in a row and the next ledge shatters, red or not
//  rising-helix  lava floods down the tower behind you
//  colour-helix  land only on the ball's own colour, which changes every five floors
//  upward-helix  the ball bounces up: slip through the gap above, then get solid ground under it
const SEG = 12, A = (Math.PI * 2) / SEG, SP = 2.2, TH = 0.3, BR = 0.25;
export default function create(ctx: Ctx): Game {
  const { scene } = ctx, V = ctx.variant, smash = V === 'smash-helix', lava = V === 'rising-helix', colV = V === 'colour-helix', up = V === 'upward-helix', fx = new Fx(scene), GOAL = up ? 18 : 30, sg = up ? 1 : -1, PAL = [P.sky, P.sun, P.grape], GR = up ? -18 : -30, JV = up ? 10.7 : 9; scene.add(slab(60, 60, 0x232842, up ? -0.4 : -GOAL * SP - 3));
  const tower = new THREE.Group(); scene.add(tower); const pole = cyl(0.7, 0.7, GOAL * SP + 8, 0xdfe3f0, 16); pole.position.y = sg * GOAL * SP / 2; pole.castShadow = false; tower.add(pole);
  interface L { seg: Uint8Array; m: (THREE.Mesh | null)[]; y: number } const levels: L[] = [], safeCol = (i: number) => PAL[Math.floor(Math.max(0, i - 1) / 5) % 3];
  for (let i = 0; i <= GOAL; i++) { const seg = new Uint8Array(SEG).fill(1), y = i * SP * sg; if (i > 0 || !up) { const g0 = Math.floor(ctx.rand() * SEG), gw = up ? 2 : 2 + (ctx.rand() < 0.5 ? 1 : 0); for (let k = 0; k < gw; k++) seg[(g0 + k) % SEG] = 0; const reds = i === 0 ? 0 : Math.min(colV ? 3 : 1, 1) + Math.floor(ctx.rand() * Math.min(1 + i / 7, colV ? 4 : 3)); for (let k = 0; k < reds; k++) { const j = Math.floor(ctx.rand() * SEG); if (seg[j] === 1 && !(i === 0 && j === 0) && !(up && seg[(j + 1) % SEG] === 2 && seg[(j + SEG - 1) % SEG] === 2)) seg[j] = 2; } if (i === 0) seg[0] = 1; }
    const m = Array.from(seg, (s, k) => { if (!s) return null; const w = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, TH, 4, 1, false, k * A + 0.015, A - 0.03), mat(s === 2 ? (colV ? PAL[(PAL.indexOf(safeCol(i)) + 1 + (k % 2)) % 3] : P.coral) : colV ? safeCol(i) : i % 2 ? 0x7f8fd0 : 0x93a2e0)); w.position.y = y - TH / 2; w.receiveShadow = true; tower.add(w); return w; }); levels.push({ seg, m, y }); }
  const me = ball(BR, P.white, 1); scene.add(me); const lavaM = cyl(3.2, 3.2, 0.4, 0xff5a3c, 20); lavaM.visible = lava; lavaM.castShadow = false; scene.add(lavaM);
  let rot = 0, by = 1.2, vy = 0, cur = 0, streak = 0, lives = 3, safe = 0, over = false, useBot = false, lastX = 0, camY = 0, lavaY = 7, botKey = -1, botRot = 0, clock = 120, stall = 0, stallCur = 0;
  const idx = () => Math.floor(((((-rot) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / A) % SEG;
  const end = (won: boolean, note: string) => { over = true; ctx.sfx(won ? 'win' : 'lose'); ctx.end({ won: won ? true : ctx.score > 0 ? undefined : false, note }); };
  const hurt = () => { if (safe > 0) return; safe = 0.7; lives--; ctx.sfx('hit'); ctx.buzz(60); ctx.stage.shake(0.25, 0.25); if (lives <= 0) end(false, up ? `Burst at floor ${cur}.` : `Burst ${GOAL - cur} floors from the bottom.`); };
  const shatter = (l: L) => { l.m.forEach((w) => w && tower.remove(w)); l.seg.fill(0); ctx.addScore(30); ctx.sfx('pop', 0.7); ctx.stage.shake(0.2, 0.2); fx.burst(0, l.y, 1.5, P.sun, 16); };
  return {
    update(dt) { fx.update(dt); camY += ((up ? cur * SP + 2 : Math.min(by, -cur * SP + 1) - 1.6) - camY) * Math.min(1, dt * 5); ctx.stage.setView({ target: [0, camY, 0], dir: [0, 0.5, 1], width: 6.6, height: 11.5 }); ctx.stage.shadowArea(8, 0, camY, 0); tower.rotation.y = rot; me.position.set(0, by, 1.5); me.visible = safe <= 0 || Math.floor(safe * 12) % 2 === 0; if (colV) (me.material as THREE.MeshStandardMaterial).color.setHex(safeCol(Math.min(GOAL, cur + 1))); if (smash) me.scale.setScalar(streak >= 2 ? 1.35 : 1); lavaM.position.y = lavaY + 0.2;
      ctx.info(`${up ? 'Floor' : 'Down'} ${cur}/${GOAL}  ·  Lives ${Math.max(0, lives)}${smash && streak >= 2 ? '  ·  SMASH' : ''}  ·  ${Math.ceil(clock)}s`); if (over) return; safe -= dt; clock -= dt; if (clock <= 0) { end(false, 'Out of time.'); return; }
      if (!useBot) { const i = ctx.input; if (i.justDown) lastX = i.x; if (i.down) { rot += (i.x - lastX) * 0.011; lastX = i.x; } rot += i.axisX() * 3.4 * dt; }
      if (lava) { lavaY -= (1.05 + cur * 0.03) * dt; lavaY = Math.min(lavaY, by + 8); if (by + BR > lavaY) { end(false, `The lava caught you ${GOAL - cur} floors from the bottom.`); return; } }
      const steps = 3; for (let s = 0; s < steps && !over; s++) { const h = dt / steps, prev = by; vy += GR * h; by += vy * h; const k = idx();
        if (vy < 0) { for (const l of levels) { if (prev - BR >= l.y && by - BR < l.y) { const i = levels.indexOf(l), sv = l.seg[k]; if (!sv) { if (!up && i >= cur) { cur = i + 1; streak++; ctx.addScore(10); ctx.sfx('blip', 1 + streak * 0.1); if (cur > GOAL) { ctx.addScore(lives * 100); end(true, `Bottom reached with ${lives} ${lives === 1 ? 'life' : 'lives'} left.`); } } break; }
              by = l.y + BR; vy = JV; if (smash && streak >= 2) shatter(l); else if (sv === 2) hurt(); else ctx.sfx('tap', 0.9); streak = 0; if (up && i > cur && !over) { cur = i; ctx.addScore(20); ctx.sfx('coin'); if (cur >= GOAL) { ctx.addScore(lives * 100); end(true, `Top reached with ${lives} ${lives === 1 ? 'life' : 'lives'} left.`); } } break; } } }
        else if (up && cur < GOAL) { const l = levels[cur + 1], under = l.y - TH; if (prev + BR <= under && by + BR > under && l.seg[k]) { by = under - BR; vy = -1; ctx.sfx('thud', 0.8); } } } },
    bot(dt) { useBot = true; if (over) return; let l: L | undefined, wantGap = true; if (up) { const nx = levels[Math.min(GOAL, cur + 1)]; if (by - BR > nx.y) { l = nx; wantGap = false; } else { l = nx; wantGap = true; } } else l = levels.find((q) => q.y < by - BR); if (!l) return; stall += dt; if (cur !== stallCur) { stallCur = cur; stall = 0; } if (stall > 3) { stall = 0; botKey = -1; } const key = levels.indexOf(l) * 2 + (wantGap ? 1 : 0); if (key !== botKey) { botKey = key; const k = idx(), ok = (j: number) => (wantGap ? l!.seg[j] === 0 : l!.seg[j] === 1); let tj = -99; for (let n = 0; n <= 6 && tj === -99; n++) { if (ok((k + n) % SEG)) tj = k + n; else if (ok((k - n + SEG) % SEG)) tj = k - n; } if (tj === -99) { botRot = rot; return; } let diff = -(tj + 0.5) * A - rot; diff = ((diff + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; botRot = rot + diff + (ctx.attract ? 0 : (ctx.rand() - 0.5) * 0.3); }
      const diff = botRot - rot, sp = (ctx.attract ? 4.2 : 3.4) * dt; rot += Math.max(-sp, Math.min(sp, diff)); },
  };
}
