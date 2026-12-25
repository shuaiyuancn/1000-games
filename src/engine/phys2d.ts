// Small 2D helpers shared by the ball games. Games use x and z on the ground plane.
export type Seg = [number, number, number, number];
export interface Body { x: number; z: number; vx: number; vz: number }

/** Closest point on a segment to a point, as [x, z, t]. */
export function closest(s: Seg, px: number, pz: number): [number, number, number] {
  const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - s[0]) * dx + (pz - s[1]) * dz) / l2));
  return [s[0] + dx * t, s[1] + dz * t, t];
}
/** Pushes a circle out of the segments and bounces it. Returns the hardest impact speed, 0 if nothing was hit. */
export function bounce(b: Body, r: number, segs: Seg[], rest = 0.7): number {
  let hit = 0;
  for (const s of segs) {
    const [cx, cz] = closest(s, b.x, b.z);
    let nx = b.x - cx, nz = b.z - cz; const d = Math.hypot(nx, nz);
    if (d >= r || d === 0) continue;
    nx /= d; nz /= d;
    b.x = cx + nx * r; b.z = cz + nz * r;
    const vn = b.vx * nx + b.vz * nz;
    if (vn < 0) { b.vx -= (1 + rest) * vn * nx; b.vz -= (1 + rest) * vn * nz; hit = Math.max(hit, -vn); }
  }
  return hit;
}
/** True when the straight line a-b stays at least `pad` away from every segment. */
export function clearLine(ax: number, az: number, bx: number, bz: number, segs: Seg[], pad = 0): boolean {
  const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.15));
  for (let i = 0; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
    for (const s of segs) { const [cx, cz] = closest(s, x, z); if (Math.hypot(x - cx, z - cz) < pad) return false; }
  }
  return true;
}
