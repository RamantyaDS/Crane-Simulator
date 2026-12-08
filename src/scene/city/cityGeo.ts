// Geometry builders for the city: ribbons along polylines (roads, tracks, markings), boxes, and extruded building
// footprints, all written into growing arrays and turned into one BufferGeometry per material.
import * as THREE from 'three';

export class GeoBuf {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  colour: [number, number, number] = [1, 1, 1];

  /** A triangle facing `want` (its winding is flipped if needed). */
  tri(a: number[], b: number[], c: number[], want: number[], ua = [0, 0], ub = [0, 0], uc = [0, 0]) {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const flip = nx * want[0] + ny * want[1] + nz * want[2] < 0;
    if (flip) {
      [b, c] = [c, b];
      [ub, uc] = [uc, ub];
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const L = Math.hypot(nx, ny, nz) || 1;
    const i0 = this.pos.length / 3;
    for (const [p, u] of [
      [a, ua],
      [b, ub],
      [c, uc],
    ] as const) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(nx / L, ny / L, nz / L);
      this.uv.push(u[0], u[1]);
      this.col.push(...this.colour);
    }
    this.idx.push(i0, i0 + 1, i0 + 2);
  }

  /** Quad a b c d (in order round it) facing `want`. */
  quad(a: number[], b: number[], c: number[], d: number[], want: number[], ua = [0, 0], ub = [1, 0], uc = [1, 1], ud = [0, 1]) {
    this.tri(a, b, c, want, ua, ub, uc);
    this.tri(a, c, d, want, ua, uc, ud);
  }

  /** Box: centre, half sizes, yaw (local x → (cos, −sin), local z → (sin, cos)). */
  box(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, yaw = 0) {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const P = (x: number, y: number, z: number) => [cx + x * c + z * s, cy + y, cz - x * s + z * c];
    const ax = [c, 0, -s];
    const az = [s, 0, c];
    const faces: [number[], number[][]][] = [
      [[0, 1, 0], [P(-hx, hy, -hz), P(hx, hy, -hz), P(hx, hy, hz), P(-hx, hy, hz)]],
      [[0, -1, 0], [P(-hx, -hy, -hz), P(hx, -hy, -hz), P(hx, -hy, hz), P(-hx, -hy, hz)]],
      [ax, [P(hx, -hy, -hz), P(hx, -hy, hz), P(hx, hy, hz), P(hx, hy, -hz)]],
      [ax.map((v) => -v), [P(-hx, -hy, -hz), P(-hx, -hy, hz), P(-hx, hy, hz), P(-hx, hy, -hz)]],
      [az, [P(-hx, -hy, hz), P(hx, -hy, hz), P(hx, hy, hz), P(-hx, hy, hz)]],
      [az.map((v) => -v), [P(-hx, -hy, -hz), P(hx, -hy, -hz), P(hx, hy, -hz), P(-hx, hy, -hz)]],
    ];
    for (const [n, [a, b, cc, d]] of faces) this.quad(a, b, cc, d, n);
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

const UP = [0, 1, 0];

/** Left/right edge points of a polyline offset sideways (mitred), with the length along it. */
export function edges(pts: number[][], off0: number, off1: number) {
  const out: { l: number[]; r: number[]; s: number }[] = [];
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0];
    let tz = b[1] - a[1];
    const L = Math.hypot(tx, tz) || 1;
    tx /= L;
    tz /= L;
    // side vector (−tz, tx); mitre: scale by 1 / cos of the half turn, capped
    let k = 1;
    if (i > 0 && i < pts.length - 1) {
      const ax = p[0] - a[0];
      const az = p[1] - a[1];
      const la = Math.hypot(ax, az) || 1;
      const cosHalf = Math.abs((ax / la) * tx + (az / la) * tz);
      k = Math.min(2.2, 1 / Math.max(0.3, cosHalf));
    }
    if (i > 0) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    const y = p[2] ?? 0;
    out.push({ l: [p[0] - tz * off0 * k, y, p[1] + tx * off0 * k], r: [p[0] - tz * off1 * k, y, p[1] + tx * off1 * k], s });
  }
  return out;
}

/** Flat ribbon from offset off0 to off1 across the polyline, `lift` above its heights; v runs along in units of vLen. */
export function ribbon(g: GeoBuf, pts: number[][], off0: number, off1: number, lift: number, vLen: number) {
  const e = edges(pts, off0, off1);
  for (let i = 1; i < e.length; i++) {
    const A = e[i - 1];
    const B = e[i];
    const up = (p: number[]) => [p[0], p[1] + lift, p[2]];
    g.quad(up(A.l), up(A.r), up(B.r), up(B.l), UP, [0, A.s / vLen], [1, A.s / vLen], [1, B.s / vLen], [0, B.s / vLen]);
  }
}

/** Vertical wall along the polyline at offset `off`, from y0 to y1 above its heights, facing outward (sign of off). */
export function wall(g: GeoBuf, pts: number[][], off: number, y0: number, y1: number) {
  const e = edges(pts, off, off);
  for (let i = 1; i < e.length; i++) {
    const A = e[i - 1].l;
    const B = e[i].l;
    const dx = B[0] - A[0];
    const dz = B[2] - A[2];
    const L = Math.hypot(dx, dz) || 1;
    // outward: the side the offset is on (side vector (−tz, tx) times sign)
    const want = [(-dz / L) * Math.sign(off || 1), 0, (dx / L) * Math.sign(off || 1)];
    g.quad([A[0], A[1] + y0, A[2]], [B[0], B[1] + y0, B[2]], [B[0], B[1] + y1, B[2]], [A[0], A[1] + y1, A[2]], want);
  }
}

/** Dashes along a polyline at offset `off`: dash length, gap, width. */
export function dashes(g: GeoBuf, pts: number[][], off: number, dash: number, gap: number, w: number, lift: number) {
  const e = edges(pts, off - w / 2, off + w / 2);
  let phase = 0;
  for (let i = 1; i < e.length; i++) {
    const A = e[i - 1];
    const B = e[i];
    const L = B.s - A.s;
    if (L <= 0) continue;
    let t = phase;
    while (t < L) {
      const t1 = Math.min(L, t + dash);
      if (t >= 0) {
        const f0 = t / L;
        const f1 = t1 / L;
        const lerp = (p: number[], q: number[], f: number) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f + lift, p[2] + (q[2] - p[2]) * f];
        g.quad(lerp(A.l, B.l, f0), lerp(A.r, B.r, f0), lerp(A.r, B.r, f1), lerp(A.l, B.l, f1), UP);
      }
      t += dash + gap;
    }
    phase = t - L;
  }
}

/** Flat polygon at height y (triangulated). */
export function polygon(g: GeoBuf, pts: number[][], y: number) {
  const contour = pts.map(([x, z]) => new THREE.Vector2(x, z));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  for (const [a, b, c] of tris) g.tri([pts[a][0], y, pts[a][1]], [pts[b][0], y, pts[b][1]], [pts[c][0], y, pts[c][1]], UP, [pts[a][0] / 20, pts[a][1] / 20], [pts[b][0] / 20, pts[b][1] / 20], [pts[c][0] / 20, pts[c][1] / 20]);
}
