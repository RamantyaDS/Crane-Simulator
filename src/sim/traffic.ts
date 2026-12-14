// Traffic of Central Jakarta on the main roads' lane graph: cars keep LEFT (Indonesia), follow the car ahead,
// stop at red lights and for the crane in their way, and turn at random at the junctions. Also the GPS: the
// shortest way along the graph from the crane to a job.
import type { Lane } from './pusat';

export interface Edge {
  a: number;
  b: number;
  pts: [number, number, number][];
  s: number[]; // arc length at each point
  len: number;
  lanes: number;
  /** Lateral offset of lane k, + to the left of travel. */
  off: (k: number) => number;
  sig: boolean; // a signal at its end
  way: number; // the OSM way it came from (no U-turn back onto it)
  speed: number;
}
export interface Car {
  e: number;
  k: number;
  s: number;
  v: number;
  col: number;
}

export const traffic = { edges: [] as Edge[], out: new Map<number, number[]>(), cars: [] as Car[], t: 0 };

export function buildGraph(lanes: Lane[]) {
  const edges: Edge[] = [];
  lanes.forEach((l, w) => {
    const make = (pts: [number, number, number][], a: number, b: number, n: number, oneWay: boolean, sigEnd: number) => {
      const s = [0];
      for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const lw = (oneWay ? l.w : l.w / 2) / n;
      edges.push({ a, b, pts, s, len: s[s.length - 1], lanes: n, off: (k) => (oneWay ? (k + 0.5) * lw - l.w / 2 + 0.6 : (k + 0.5) * lw), sig: !!sigEnd, way: w, speed: l.n >= 2 ? 11 : 8 });
    };
    if (l.o) make(l.p, l.a, l.b, Math.max(1, l.n), true, l.sig[1]);
    else {
      const n = Math.max(1, Math.floor(l.n / 2) || 1);
      make(l.p, l.a, l.b, n, false, l.sig[1]);
      make([...l.p].reverse(), l.b, l.a, n, false, l.sig[0]);
    }
  });
  const out = new Map<number, number[]>();
  edges.forEach((e, i) => (out.get(e.a) ?? out.set(e.a, []).get(e.a)!).push(i));
  traffic.edges = edges;
  traffic.out = out;
}

/** Position, heading and height on an edge at arc length s, lane k. */
export function edgePose(e: Edge, s: number, k: number) {
  let i = 1;
  while (i < e.s.length - 1 && e.s[i] < s) i++;
  const a = e.pts[i - 1];
  const b = e.pts[i];
  const L = e.s[i] - e.s[i - 1] || 1;
  const f = Math.max(0, Math.min(1, (s - e.s[i - 1]) / L));
  const dx = (b[0] - a[0]) / L;
  const dz = (b[1] - a[1]) / L;
  const o = e.off(k);
  // left of travel = (dz, −dx) in x-east / z-south
  return { x: a[0] + (b[0] - a[0]) * f + dz * o, z: a[1] + (b[1] - a[1]) * f - dx * o, y: a[2] + (b[2] - a[2]) * f, yaw: Math.atan2(dx, dz) };
}

let seed = 7;
const rnd = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

export function spawnCars(n: number) {
  const long = traffic.edges.map((e, i) => i).filter((i) => traffic.edges[i].len > 30);
  traffic.cars = Array.from({ length: n }, () => {
    const e = long[Math.floor(rnd() * long.length)];
    const E = traffic.edges[e];
    return { e, k: Math.floor(rnd() * E.lanes), s: rnd() * E.len, v: E.speed * 0.6, col: Math.floor(rnd() * 8) };
  });
}

const green = (node: number, t: number) => (t + node * 7.3) % 44 < 22;

/** Advance the cars dt seconds; the crane (x, z, half length) blocks its lane. */
export function stepTraffic(dt: number, crane: { x: number; z: number }) {
  traffic.t += dt;
  const { edges, cars } = traffic;
  for (const c of cars) {
    const E = edges[c.e];
    // the gap to whatever is ahead: a car on the same edge and lane, the red light, the crane
    let gap = 1e9;
    for (const o of cars) if (o !== c && o.e === c.e && o.k === c.k && o.s > c.s) gap = Math.min(gap, o.s - c.s - 5.5);
    if (E.sig && !green(E.b, traffic.t)) gap = Math.min(gap, E.len - 4 - c.s);
    const p = edgePose(E, c.s, c.k);
    const ahead = edgePose(E, Math.min(E.len, c.s + 10), c.k);
    const cx = crane.x - p.x;
    const cz = crane.z - p.z;
    const fx = ahead.x - p.x;
    const fz = ahead.z - p.z;
    const fl = Math.hypot(fx, fz) || 1;
    const along = (cx * fx + cz * fz) / fl;
    const side = Math.abs(cx * fz - cz * fx) / fl;
    if (along > 0 && along < 16 && side < 5) gap = Math.min(gap, along - 9);
    const want = gap < 0.5 ? 0 : Math.min(E.speed, gap * 0.9);
    c.v += Math.max(-8 * dt, Math.min(3 * dt, want - c.v));
    c.s += Math.max(0, c.v) * dt;
    if (c.s >= E.len) {
      const nexts = (traffic.out.get(E.b) ?? []).filter((i) => edges[i].way !== E.way || (traffic.out.get(E.b) ?? []).length === 1);
      if (!nexts.length) {
        // dead end: reappear on a random road
        const i = Math.floor(rnd() * edges.length);
        Object.assign(c, { e: i, s: 0, k: 0 });
        continue;
      }
      const n = nexts[Math.floor(rnd() * nexts.length)];
      c.s -= E.len;
      c.e = n;
      c.k = Math.min(c.k, edges[n].lanes - 1);
    }
  }
}

/** Graph nodes nearest a point, closest first: as an edge's start (to leave from) or its end (to arrive at). */
function nearestNodes(x: number, z: number, asEnd: boolean, n: number) {
  const seen = new Map<number, number>();
  for (const e of traffic.edges) {
    const p = asEnd ? e.pts[e.pts.length - 1] : e.pts[0];
    const id = asEnd ? e.b : e.a;
    const d = (p[0] - x) ** 2 + (p[1] - z) ** 2;
    if (d < (seen.get(id) ?? Infinity)) seen.set(id, d);
  }
  return [...seen.entries()].sort((a, b) => a[1] - b[1]).slice(0, n).map(([id]) => id);
}

/** The shortest way (points) from (x0, z0) to (x1, z1) along the road graph, one-ways respected. */
export function routeTo(x0: number, z0: number, x1: number, z1: number): [number, number][] {
  for (const s of nearestNodes(x0, z0, false, 4)) for (const t of nearestNodes(x1, z1, true, 8)) {
    const r = path(s, t);
    if (r.length) return r;
  }
  return [];
}

function path(s: number, t: number): [number, number][] {
  const dist = new Map<number, number>([[s, 0]]);
  const via = new Map<number, number>();
  const open = new Set<number>([s]);
  while (open.size) {
    let u = -1;
    let du = Infinity;
    for (const n of open)
      if ((dist.get(n) ?? Infinity) < du) {
        du = dist.get(n)!;
        u = n;
      }
    open.delete(u);
    if (u === t) break;
    for (const ei of traffic.out.get(u) ?? []) {
      const e = traffic.edges[ei];
      const nd = du + e.len;
      if (nd < (dist.get(e.b) ?? Infinity)) {
        dist.set(e.b, nd);
        via.set(e.b, ei);
        open.add(e.b);
      }
    }
  }
  if (!via.has(t)) return [];
  const pts: [number, number][] = [];
  for (let n = t; n !== s; ) {
    const e = traffic.edges[via.get(n)!];
    for (let i = e.pts.length - 1; i >= 0; i--) pts.push([e.pts[i][0], e.pts[i][1]]);
    n = e.a;
  }
  return pts.reverse();
}
