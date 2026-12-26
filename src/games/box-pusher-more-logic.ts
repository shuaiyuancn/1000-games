// Rules and a breadth-first solver for the four extra Box Pusher versions. No rendering here.
export type Mode = 'ice' | 'twin' | 'pull' | 'heavy';
export interface Room { w: number; h: number; wall: boolean[]; goal: boolean[]; crates: number[]; heavy: boolean[]; men: number[] }
export interface St { crates: number[]; men: number[] }
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export function parseRoom(rows: string[]): Room {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length)), wall: boolean[] = [], goal: boolean[] = [], crates: number[] = [], heavy: boolean[] = [], men: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = rows[y][x] ?? '#', i = x + y * w; wall[i] = c === '#'; goal[i] = c === '.' || c === '*' || c === '+'; if (c === '$' || c === '*' || c === 'H') { crates.push(i); heavy.push(c === 'H'); } if (c === '@' || c === '+') men.unshift(i); if (c === '&') men.push(i); }
  return { w, h, wall, goal, crates, heavy, men };
}
/** One move. `pull` only matters in pull mode. Returns the new state, or null if nothing moved. */
export function move(room: Room, mode: Mode, s: St, d: number, pull = false): St | null {
  const step = DIRS[d][0] + DIRS[d][1] * room.w, crates = s.crates.slice(), men = s.men.slice(); let moved = false;
  const order = men.map((_, k) => k).sort((a, b) => (men[b] - men[a]) * Math.sign(step));
  for (const k of order) { const from = men[k], to = from + step; if (room.wall[to] || men.includes(to)) continue; const ci = crates.indexOf(to);
    if (ci >= 0) { if (mode === 'heavy') { const c2 = crates.indexOf(to + step); if (c2 >= 0) { if (room.heavy[ci] || room.heavy[c2] || room.wall[to + 2 * step] || crates.includes(to + 2 * step) || men.includes(to + 2 * step)) continue; crates[c2] = to + 2 * step; crates[ci] = to + step; } else { if (room.wall[to + step] || men.includes(to + step)) continue; crates[ci] = to + step; } }
      else { let dest = to + step; if (room.wall[dest] || crates.includes(dest) || men.includes(dest)) continue; if (mode === 'ice') while (!room.wall[dest + step] && !crates.includes(dest + step) && !men.includes(dest + step)) dest += step; crates[ci] = dest; } }
    else if (mode === 'pull' && pull) { const bi = crates.indexOf(from - step); if (bi >= 0) crates[bi] = from; }
    men[k] = to; moved = true; }
  return moved ? { crates, men } : null;
}
export const isSolved = (room: Room, s: St) => s.crates.every((c) => room.goal[c]);
const key = (room: Room, s: St) => s.men.join(',') + '|' + s.crates.map((c, i) => c * 2 + (room.heavy[i] ? 1 : 0)).sort((a, b) => a - b).join(',');
/** Shortest list of moves (d, or d + 4 for a pulling move), or null. */
export function solveRoom(room: Room, mode: Mode, from: St, cap = 60000): number[] | null {
  const seen = new Map<string, { prev: string | null; a: number }>(), q: St[] = [from]; seen.set(key(room, from), { prev: null, a: -1 });
  while (q.length && seen.size < cap) { const s = q.shift()!, ks = key(room, s); if (isSolved(room, s)) { const out: number[] = []; let k: string | null = ks; while (k) { const e: { prev: string | null; a: number } = seen.get(k)!; if (e.a >= 0) out.unshift(e.a); k = e.prev; } return out; }
    for (let a = 0; a < (mode === 'pull' ? 8 : 4); a++) { const n = move(room, mode, s, a % 4, a >= 4); if (!n) continue; const kn = key(room, n); if (!seen.has(kn)) { seen.set(kn, { prev: ks, a }); q.push(n); } } }
  return null;
}
export const ROOMS: Record<Mode, string[][]> = {
  ice: [['#######', '#@    #', '# $  .#', '#     #', '#######'], ['#######', '#.    #', '#     #', '# $   #', '#@    #', '#######'], ['########', '#.    .#', '#  $   #', '#   $  #', '#@     #', '########'], ['########', '#  #  .#', '# $    #', '#    # #', '#@ $  .#', '########']],
  twin: [['#######', '#@$ . #', '#######', '#&$ . #', '#######'], ['########', '#@ $  .#', '########', '#&  $ .#', '########'], ['#######', '#@  . #', '# $   #', '#   $ #', '# .  &#', '#######'], ['#######', '#@ $ .#', '#   # #', '#& $ .#', '#######']],
  pull: [['#######', '#$ @. #', '#######'], ['#######', '#$    #', '# ###.#', '#  @  #', '#######'], ['#######', '#. $  #', '#   # #', '# $@ .#', '#######'], ['#######', '#$   .#', '#  @  #', '#.   $#', '#######']],
  heavy: [['########', '#@$$ ..#', '########'], ['########', '#  $  .#', '#@ H  .#', '########'], ['#######', '#  .  #', '# $$  #', '#@ H .#', '#   . #', '#######'], ['#########', '#@$$  ..#', '#  H   .#', '#########']],
};
