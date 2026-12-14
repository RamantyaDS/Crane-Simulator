// Builds the Central Jakarta free-roam map (Sudirman – Thamrin – Bundaran HI – Semanggi) from an OpenStreetMap extract.
//   node scripts/prep-pusat.mjs <osm-pusat.json>
// Input: Overpass `out geom tags` of highways, buildings, railways, landuse/leisure, water and signal nodes (bbox
// -6.229,106.804,-6.178,106.833). Output: public/city/pusat.json (roads, lanes for traffic, rails, areas, signals,
// solids, landmarks) and public/city/pusat.bin (buildings, same format as buildings.bin, kind 4 = glass tower).
// Frame: metres from the map centre, x east, z SOUTH, y up (as the Latumenten map). Data (c) OpenStreetMap
// contributors, ODbL.
import fs from 'node:fs';
import path from 'node:path';

const src = process.argv[2];
if (!src) throw new Error('usage: node scripts/prep-pusat.mjs <osm json>');
const els = JSON.parse(fs.readFileSync(src, 'utf8')).elements;
const LAT0 = -6.2035;
const LON0 = 106.8185;
const K = 111320;
const KX = K * Math.cos((LAT0 * Math.PI) / 180);
const P = (p) => [(p.lon - LON0) * KX, -(p.lat - LAT0) * K];
const key = (p) => `${p.lat.toFixed(7)},${p.lon.toFixed(7)}`;
const r1 = (v) => Math.round(v * 10) / 10;
const hash = (x, z) => {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

// ---------- roads ----------
const DRIVE = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified', 'residential', 'service', 'living_street', 'busway']);
const MAIN = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);
const LANE_DEFAULT = { motorway: 3, trunk: 3, primary: 2, secondary: 2, tertiary: 2, unclassified: 2, residential: 2, busway: 1 };
function lanesOf(t) {
  const h = t.highway.replace('_link', '');
  return Number(t.lanes) || (t.highway.endsWith('_link') ? 1 : LANE_DEFAULT[h] ?? 1);
}
function roadWidth(t) {
  const h = t.highway.replace('_link', '');
  if (h === 'living_street') return 3.6;
  if (h === 'service') return 4.2;
  if (h === 'residential' || h === 'unclassified') return 5.5;
  const lanes = lanesOf(t);
  const oneway = t.oneway === 'yes' || h === 'motorway' || t.highway.endsWith('_link');
  const w = lanes * 3.3 + 1.0;
  return oneway ? w : Math.max(w, 6.5);
}
const ways = els.filter((e) => e.type === 'way' && e.geometry && e.geometry.length > 1);
const roads = ways.filter((e) => DRIVE.has(e.tags?.highway) && e.tags.access !== 'no' && e.tags.area !== 'yes');
const isBridge = (t) => t.bridge && t.bridge !== 'no';
const isTunnel = (t) => t.tunnel && t.tunnel !== 'no';
const wayLen = (pts) => pts.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
// ground nodes: on any way that is not a bridge
const ground = new Set();
for (const e of roads) if (!isBridge(e.tags)) for (const p of e.geometry) ground.add(key(p));
const deckOf = (t, len) => (t.highway.startsWith('motorway') || /flyover|layang/i.test(t.name ?? '') || len > 220 ? 10.5 + 5 * Math.max(0, (Number(t.layer) || 1) - 1) : 1.0);

const outRoads = [];
const lanes = [];
const nodeId = new Map();
const nid = (k) => (nodeId.has(k) ? nodeId.get(k) : (nodeId.set(k, nodeId.size), nodeId.size - 1));
for (const e of roads) {
  const t = e.tags;
  if (isTunnel(t)) continue;
  const pts = e.geometry.map(P);
  const L = wayLen(pts);
  const br = isBridge(t);
  const H = br ? deckOf(t, L) : 0;
  const g0 = ground.has(key(e.geometry[0]));
  const g1 = ground.has(key(e.geometry[e.geometry.length - 1]));
  let s = 0;
  const p3 = pts.map((p, i) => {
    if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    // bridges rise from the ends that touch the ground at a 6 % ramp
    let h = H;
    if (br) {
      if (g0) h = Math.min(h, s * 0.06 + 0.3);
      if (g1) h = Math.min(h, (L - s) * 0.06 + 0.3);
    }
    return [r1(p[0]), r1(p[1]), r1(h)];
  });
  const k = t.highway.replace('_link', '');
  const o = t.oneway === 'yes' || t.highway.startsWith('motorway') || t.oneway === '1' ? 1 : t.oneway === '-1' ? -1 : 0;
  outRoads.push({ k: t.highway === 'busway' ? 'busway' : k, w: r1(roadWidth(t)), n: t.name ?? '', b: br ? 1 : 0, o: o ? 1 : 0, p: o === -1 ? p3.slice().reverse() : p3 });
  // traffic runs on the main roads (cars, not on the busway)
  if (MAIN.has(t.highway)) {
    const seq = o === -1 ? e.geometry.slice().reverse() : e.geometry;
    const pp = o === -1 ? p3.slice().reverse() : p3;
    lanes.push({ a: nid(key(seq[0])), b: nid(key(seq[seq.length - 1])), o: o ? 1 : 0, n: lanesOf(t), w: r1(roadWidth(t)), p: pp, sig: [] });
  }
}

// traffic signals: which lane ends they stop
const signals = els.filter((e) => e.type === 'node' && e.tags?.highway === 'traffic_signals').map((e) => P(e).map(r1));
for (const l of lanes) {
  const end = l.p[l.p.length - 1];
  const start = l.p[0];
  l.sig = [signals.some((s) => Math.hypot(s[0] - start[0], s[1] - start[1]) < 25) ? 1 : 0, signals.some((s) => Math.hypot(s[0] - end[0], s[1] - end[1]) < 25) ? 1 : 0];
}

// ---------- rails (MRT/LRT/KRL), elevated where bridges ----------
const rails = ways
  .filter((e) => ['rail', 'light_rail', 'subway'].includes(e.tags?.railway) && !isTunnel(e.tags) && e.tags.service !== 'yard')
  .map((e) => ({ k: e.tags.railway, p: e.geometry.map(P).map((p) => p.map(r1)), b: isBridge(e.tags) ? 1 : 0, c: 0 }));

// ---------- areas ----------
const GREEN = new Set(['park', 'garden', 'grass', 'recreation_ground', 'village_green', 'pitch', 'cemetery', 'meadow', 'forest']);
const areas = [];
for (const e of ways) {
  const t = e.tags ?? {};
  const closed = key(e.geometry[0]) === key(e.geometry[e.geometry.length - 1]);
  if (!closed || e.geometry.length < 4) continue;
  const k = t.natural === 'water' || t.landuse === 'reservoir' ? 'water' : GREEN.has(t.leisure) || GREEN.has(t.landuse) ? 'green' : t.landuse === 'construction' ? 'construction' : null;
  if (!k) continue;
  areas.push({ k, p: e.geometry.slice(0, -1).map(P).map((p) => p.map(r1)), n: t.name ?? '' });
}

// ---------- buildings ----------
// a coarse grid of main-road segments: buildings must not stand on a road, and those near one are solid
const cells = new Map();
for (const r of outRoads) {
  if (!MAIN.has(r.k) && r.k !== 'busway') continue;
  if (r.b) continue;
  const w = r.w / 2;
  for (let i = 1; i < r.p.length; i++) {
    const a = r.p[i - 1];
    const b = r.p[i];
    const seg = [a, b, w];
    for (let x = Math.floor((Math.min(a[0], b[0]) - w - 20) / 50); x <= Math.floor((Math.max(a[0], b[0]) + w + 20) / 50); x++)
      for (let z = Math.floor((Math.min(a[1], b[1]) - w - 20) / 50); z <= Math.floor((Math.max(a[1], b[1]) + w + 20) / 50); z++) (cells.get(`${x},${z}`) ?? cells.set(`${x},${z}`, []).get(`${x},${z}`)).push(seg);
  }
}
function roadDist(x, z) {
  let best = 1e9;
  for (const [a, b, w] of cells.get(`${Math.floor(x / 50)},${Math.floor(z / 50)}`) ?? []) {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
    best = Math.min(best, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) - w);
  }
  return best;
}
const area2 = (pts) => pts.reduce((a, p, i) => a + p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1], 0) / 2;
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let far = 0;
  let fd = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const d = Math.abs(dz * pts[i][0] - dx * pts[i][1] + b[0] * a[1] - b[1] * a[0]) / (Math.hypot(dx, dz) || 1);
    if (d > fd) {
      fd = d;
      far = i;
    }
  }
  if (fd < tol) return [a, b];
  return [...simplify(pts.slice(0, far + 1), tol).slice(0, -1), ...simplify(pts.slice(far), tol)];
}
// minimum-area oriented box of a ring: centre, half extents, yaw
function obb(pts) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [x, z] of pts) {
      const u = x * c - z * s;
      const v = x * s + z * c;
      x0 = Math.min(x0, u); x1 = Math.max(x1, u); z0 = Math.min(z0, v); z1 = Math.max(z1, v);
    }
    const A = (x1 - x0) * (z1 - z0);
    if (!best || A < best.A) {
      const u = (x0 + x1) / 2;
      const v = (z0 + z1) / 2;
      best = { A, x: u * c + v * s, z: -u * s + v * c, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, yaw };
    }
  }
  return [best.x, best.z, best.hx, best.hz, best.yaw];
}
const blds = [];
let dropped = 0;
for (const e of ways) {
  const t = e.tags;
  if (!t?.building || e.geometry.length < 4 || t.building === 'roof' && Number(t.layer) > 0) continue;
  let pts = e.geometry.slice(0, -1).map(P);
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  let far = 0;
  for (let i = 1; i < pts.length; i++) if (Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]) > Math.hypot(pts[far][0] - pts[0][0], pts[far][1] - pts[0][1])) far = i;
  pts = [...simplify(pts.slice(0, far + 1), 0.4).slice(0, -1), ...simplify([...pts.slice(far), pts[0]], 0.4).slice(0, -1)];
  if (pts.length < 3 || pts.length > 120) continue;
  const rd = roadDist(cx, cz);
  if (pts.some(([x, z]) => roadDist(x, z) < -0.5)) {
    dropped++;
    continue;
  }
  let A = area2(pts);
  if (Math.abs(A) < 8) continue;
  if (A < 0) pts.reverse();
  A = Math.abs(A);
  const lv = Number(t['building:levels']);
  const r = hash(cx, cz);
  let levels = lv > 0 ? lv : A < 60 ? 1 + Math.round(r) : A < 250 ? 2 + Math.round(r * 1.2) : A < 1500 ? 2 + Math.round(r * 3) : 4 + Math.round(r * 6);
  if (t.building === 'roof' || t.building === 'carport') levels = 1;
  const h = Math.min(320, Number.parseFloat(t.height) || levels * 3.6 + 0.6);
  const kind = h > 40 ? 4 : ['commercial', 'retail', 'office', 'hotel'].includes(t.building) || A > 1500 ? 1 : t.building === 'roof' ? 2 : t.amenity === 'place_of_worship' || t.building === 'mosque' ? 3 : 0;
  blds.push({ pts, h, kind, cx, cz, rd, name: t.name ?? '' });
}
const size = blds.reduce((a, b) => a + 4 + b.pts.length * 4, 4);
const buf = Buffer.alloc(size);
let o = 0;
buf.writeUInt32LE(blds.length, o);
o += 4;
for (const b of blds) {
  buf.writeUInt8(b.pts.length, o++);
  buf.writeUInt8(b.kind, o++);
  buf.writeUInt16LE(Math.round(b.h * 10), o);
  o += 2;
  for (const [x, z] of b.pts) {
    buf.writeInt16LE(Math.round(x * 10), o);
    buf.writeInt16LE(Math.round(z * 10), o + 2);
    o += 4;
  }
}
// solid for the crane: buildings within 15 m of a main road's edge (it only drives the main roads)
const solids = blds.filter((b) => b.rd < 15).map((b) => [...obb(b.pts).map(r1), r1(b.h)]);
// landmarks for the minimap and labels: the tallest named towers
const towers = blds
  .filter((b) => b.name && b.h > 90)
  .sort((a, b) => b.h - a.h)
  .slice(0, 25)
  .map((b) => ({ n: b.name, x: r1(b.cx), z: r1(b.cz), h: r1(b.h) }));

const out = path.resolve('public/city');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'pusat.bin'), buf);
fs.writeFileSync(
  path.join(out, 'pusat.json'),
  JSON.stringify({ origin: [LAT0, LON0], route: [], routeW: [], routeNames: [], roads: outRoads, lanes, rails, jpo: [], areas, signals, levelX: [], stations: [], solids, towers, attribution: '(c) OpenStreetMap contributors, ODbL' }),
);
console.log('roads', outRoads.length, 'lanes', lanes.length, 'nodes', nodeId.size, 'rails', rails.length, 'areas', areas.length, 'signals', signals.length, 'buildings', blds.length, `${(size / 1e6).toFixed(2)} MB`, 'solids', solids.length, 'dropped', dropped);
console.log('tallest', towers.slice(0, 8).map((t) => `${t.n} ${t.h}`).join(' | '));
