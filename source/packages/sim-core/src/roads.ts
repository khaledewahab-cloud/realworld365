import { GRID } from "./layout";
export type Pt = [number, number];
const N = GRID.length, nid = (ix: number, iy: number) => ix * N + iy, npos = (id: number): Pt => [GRID[Math.floor(id / N)], GRID[id % N]];
const d = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
interface Acc { p: Pt; a: number; b: number }

/** Nearest point on the road network + the two graph nodes of that road segment. */
export function access(x: number, y: number): Acc {
  const lo = GRID[0], hi = GRID[N - 1]; let best: Acc | null = null, bd = 1e18;
  const seg = (v: number) => { const c = Math.max(lo, Math.min(hi, v)); let j = 0; while (j < N - 2 && GRID[j + 1] <= c) j++; return j; };
  for (let k = 0; k < N; k++) {
    const j = seg(y), p: Pt = [GRID[k], Math.max(lo, Math.min(hi, y))], dd = d([x, y], p);
    if (dd < bd - 1e-9) { bd = dd; best = { p, a: nid(k, j), b: nid(k, j + 1) }; }
  }
  for (let k = 0; k < N; k++) {
    const j = seg(x), p: Pt = [Math.max(lo, Math.min(hi, x)), GRID[k]], dd = d([x, y], p);
    if (dd < bd - 1e-9) { bd = dd; best = { p, a: nid(j, k), b: nid(j + 1, k) }; }
  }
  return best!;
}
const cache = new Map<string, Pt[]>();
/** Shortest drivable/walkable path over the road grid (Dijkstra on 16 nodes + 2 virtual access points). */
export function pathBetween(ax: number, ay: number, bx: number, by: number): Pt[] {
  const key = `${Math.round(ax)},${Math.round(ay)}>${Math.round(bx)},${Math.round(by)}`;
  const hit = cache.get(key); if (hit) return hit;
  const A = access(ax, ay), B = access(bx, by), out: Pt[] = [[ax, ay], A.p];
  const sameEdge = (A.a === B.a && A.b === B.b);
  if (!sameEdge) {
    const dist = new Array(N * N).fill(1e18), prev = new Array(N * N).fill(-1), done = new Array(N * N).fill(false);
    dist[A.a] = d(A.p, npos(A.a)); dist[A.b] = Math.min(dist[A.b], d(A.p, npos(A.b)));
    for (;;) {
      let u = -1; for (let i = 0; i < N * N; i++) if (!done[i] && dist[i] < 1e17 && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0) break; done[u] = true;
      const ix = Math.floor(u / N), iy = u % N;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const jx = ix + dx, jy = iy + dy; if (jx < 0 || jy < 0 || jx >= N || jy >= N) continue;
        const v = nid(jx, jy), nd = dist[u] + d(npos(u), npos(v)); if (nd < dist[v] - 1e-9) { dist[v] = nd; prev[v] = u; }
      }
    }
    const ea = dist[B.a] + d(npos(B.a), B.p), eb = dist[B.b] + d(npos(B.b), B.p), end = ea <= eb ? B.a : B.b;
    const chain: number[] = []; for (let c = end; c >= 0; c = prev[c]) chain.push(c); chain.reverse();
    for (const c of chain) out.push(npos(c));
  }
  out.push(B.p, [bx, by]);
  const clean = out.filter((p, i) => i === 0 || d(p, out[i - 1]) > 1e-6);
  if (cache.size > 4000) cache.clear(); cache.set(key, clean); return clean;
}
export function pathLength(p: Pt[]): number { let s = 0; for (let i = 1; i < p.length; i++) s += d(p[i], p[i - 1]); return s; }
/** Move entity along polyline; returns true when finished. */
export function moveAlong(e: { x: number; y: number; heading?: number }, path: Pt[], pi: { i: number }, speed: number): boolean {
  let rem = speed;
  while (rem > 1e-9 && pi.i < path.length) {
    const t = path[pi.i], dx = t[0] - e.x, dy = t[1] - e.y, dd = Math.hypot(dx, dy);
    if (dd <= rem) { e.x = t[0]; e.y = t[1]; rem -= dd; pi.i++; if (dd > 1e-6 && e.heading !== undefined) e.heading = Math.atan2(dy, dx); }
    else { e.x += dx / dd * rem; e.y += dy / dd * rem; if (e.heading !== undefined) e.heading = Math.atan2(dy, dx); rem = 0; }
  }
  return pi.i >= path.length;
}
