// Box Pusher level format and solver. Used by the game's bot, the level generator and the tests.
// Level rows use: # wall, space floor, . goal, $ crate, * crate on goal, @ player, + player on goal.
export interface Level { w: number; h: number; walls: boolean[]; goals: number[]; boxes: number[]; player: number }
export const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
export type Dir = 0 | 1 | 2 | 3; // right, down, left, up

export function parse(rows: string[]): Level {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const L: Level = { w, h, walls: new Array(w * h).fill(false), goals: [], boxes: [], player: 0 };
  rows.forEach((row, y) => { for (let x = 0; x < w; x++) { const c = row[x] ?? '#', i = x + y * w;
    if (c === '#') L.walls[i] = true; if (c === '.' || c === '*' || c === '+') L.goals.push(i);
    if (c === '$' || c === '*') L.boxes.push(i); if (c === '@' || c === '+') L.player = i; } });
  return L;
}
export const solved = (L: Level, boxes: number[]): boolean => boxes.every((b) => L.goals.includes(b));

/** Shortest solution as a list of moves, or null when there is none within the search limit. */
export function solve(L: Level, boxes = L.boxes, player = L.player, limit = 400000): Dir[] | null {
  const { w } = L, step = [1, w, -1, -w];
  const key = (p: number, bs: number[]) => p + ':' + bs.join(',');
  // A crate in a corner that is not a goal can never move again.
  const dead = L.walls.map((wall, i) => { if (wall || L.goals.includes(i)) return false;
    const u = L.walls[i - w], d = L.walls[i + w], l = L.walls[i - 1], r = L.walls[i + 1]; return (u || d) && (l || r); });
  const start = [...boxes].sort((a, b) => a - b);
  const seen = new Map<string, { prev: string | null; dir: Dir }>([[key(player, start), { prev: null, dir: 0 }]]);
  let frontier: { p: number; bs: number[]; k: string }[] = [{ p: player, bs: start, k: key(player, start) }];
  while (frontier.length) {
    const next: typeof frontier = [];
    for (const s of frontier) {
      if (solved(L, s.bs)) { const out: Dir[] = []; let k: string | null = s.k; while (k) { const n: { prev: string | null; dir: Dir } = seen.get(k)!; if (n.prev) out.unshift(n.dir); k = n.prev; } return out; }
      for (let d = 0; d < 4; d++) {
        const np = s.p + step[d]; if (L.walls[np]) continue;
        let bs = s.bs; const bi = bs.indexOf(np);
        if (bi >= 0) { const nb = np + step[d]; if (L.walls[nb] || bs.includes(nb) || dead[nb]) continue; bs = [...bs]; bs[bi] = nb; bs.sort((a, b) => a - b); }
        const k = key(np, bs); if (seen.has(k)) continue;
        seen.set(k, { prev: s.k, dir: d as Dir }); if (seen.size > limit) return null;
        next.push({ p: np, bs, k });
      }
    }
    frontier = next;
  }
  return null;
}
