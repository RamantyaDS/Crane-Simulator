// Builds the city of the "Konvoi Latumenten" mission from an OpenStreetMap extract of Grogol / Jelambar, West Jakarta.
//   node scripts/prep-city.mjs <osm-latumenten.json>
// Input: Overpass `out geom tags` of highways, buildings, railways, landuse, water and signal nodes (see README).
// Output: public/city/latumenten.json (roads, rails, route, areas, obstacles) and public/city/buildings.bin.
// Frame: metres, origin at the flyover's railway crossing, x east, z SOUTH (so the map is not mirrored in three.js with
// y up), y up. Map data (c) OpenStreetMap contributors, ODbL.
import fs from 'node:fs';
import path from 'node:path';

const src = process.argv[2];
if (!src) throw new Error('usage: node scripts/prep-city.mjs <osm json>');
const els = JSON.parse(fs.readFileSync(src, 'utf8')).elements;
const LAT0 = -6.162;
const LON0 = 106.79;
const K = 111320;
const KX = K * Math.cos((LAT0 * Math.PI) / 180);
const P = (p) => [(p.lon - LON0) * KX, -(p.lat - LAT0) * K];
const key = (p) => `${p.lat.toFixed(7)},${p.lon.toFixed(7)}`;
const r1 = (v) => Math.round(v * 10) / 10;

// ---------- roads ----------
const DRIVE = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified', 'residential', 'service', 'living_street', 'busway', 'construction']);
const LANE_DEFAULT = { motorway: 3, trunk: 3, primary: 2, secondary: 2, tertiary: 2, unclassified: 2, residential: 2, busway: 1, construction: 2 };
function roadWidth(t) {
  const h = t.highway === 'construction' ? t.construction ?? 'trunk' : t.highway.replace('_link', '');
  if (h === 'living_street') return 3.6;
  if (h === 'service') return 4.2;
  if (h === 'residential' || h === 'unclassified') return 5.5;
  const lanes = Number(t.lanes) || (t.highway.endsWith('_link') ? 1 : LANE_DEFAULT[h] ?? 2);
  const oneway = t.oneway === 'yes' || h === 'motorway' || t.highway.endsWith('_link');
  const w = lanes * 3.3 + 1.0;
  return oneway ? w : Math.max(w, 6.5);
}
const ways = els.filter((e) => e.type === 'way' && e.geometry && e.geometry.length > 1);
const roads = ways.filter((e) => DRIVE.has(e.tags?.highway) && e.tags.access !== 'no');

// node elevation: ground where any non-bridge way passes, else deck height ramping up from the nearest ground node
const ground = new Set();
const deckH = new Map();
// deck heights: the toll viaduct and the flyovers stand high; a short bridge that is not a flyover crosses a canal low
const LAYER_H = (t, len) =>
  t.highway?.startsWith('motorway') || /flyover/i.test(t.name ?? '') || len > 250 || t.highway === 'construction' ? (t.highway?.startsWith("motorway") ? 11 : 11.5) + 5 * Math.max(0, (Number(t.layer) || 1) - 1) : 0.9;
const wayLen = (e) => e.geometry.reduce((a, p, i) => (i ? a + Math.hypot(...P(p).map((v, j) => v - P(e.geometry[i - 1])[j])) : 0), 0);
for (const e of [...roads, ...ways.filter((w) => w.tags?.railway)]) {
  const br = e.tags.bridge && e.tags.bridge !== 'no';
  for (const p of e.geometry) {
    if (!br) ground.add(key(p));
    else deckH.set(key(p), Math.max(deckH.get(key(p)) ?? 0, e.tags.railway ? 2.5 : LAYER_H(e.tags, wayLen(e))));
  }
}
// distance along bridge ways to the nearest ground node (multi-source Dijkstra)
const adj = new Map();
for (const e of roads) {
  if (!(e.tags.bridge && e.tags.bridge !== 'no')) continue;
  for (let i = 1; i < e.geometry.length; i++) {
    const a = key(e.geometry[i - 1]);
    const b = key(e.geometry[i]);
    const [ax, az] = P(e.geometry[i - 1]);
    const [bx, bz] = P(e.geometry[i]);
    const d = Math.hypot(bx - ax, bz - az);
    for (const [u, v] of [[a, b], [b, a]]) (adj.get(u) ?? adj.set(u, []).get(u)).push([v, d]);
  }
}
const gd = new Map();
const q = [];
for (const k of adj.keys()) if (ground.has(k)) (gd.set(k, 0), q.push(k));
while (q.length) {
  q.sort((a, b) => gd.get(b) - gd.get(a));
  const u = q.pop();
  for (const [v, d] of adj.get(u) ?? []) {
    const nd = gd.get(u) + d;
    if (nd < (gd.get(v) ?? Infinity)) (gd.set(v, nd), q.push(v));
  }
}
const RAMP = 0.085; // ramp grade (steep for a flyover, so the crane clears the decks near the junctions)
function heightOf(p) {
  const k = key(p);
  if (ground.has(k)) return 0;
  const H = deckH.get(k) ?? 0;
  const d = gd.get(k);
  return d === undefined ? H : Math.min(H, d * RAMP);
}

// ---------- route: Dijkstra over the heavy-vehicle network, one-ways respected, no bridges ----------
const ROUTE_OK = new Set(['trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified', 'construction']);
const g = new Map();
const nodeXY = new Map();
for (const e of roads) {
  const t = e.tags;
  // short bridges over the canals are fine; flyovers and long viaducts are not for a crane this heavy
  const wlen = e.geometry.reduce((a, p, i) => (i ? a + Math.hypot(...P(p).map((v, j) => v - P(e.geometry[i - 1])[j])) : 0), 0);
  if (!ROUTE_OK.has(t.highway) || (t.bridge && t.bridge !== 'no' && (wlen > 250 || Number(t.layer) > 1 || /flyover/i.test(t.name ?? ''))) || t.highway === 'busway') continue;
  const ow = t.oneway === 'yes' || t.highway.endsWith('_link');
  const cost = t.highway.startsWith('tertiary') || t.highway === 'unclassified' ? 1.6 : 1;
  for (let i = 1; i < e.geometry.length; i++) {
    const a = key(e.geometry[i - 1]);
    const b = key(e.geometry[i]);
    nodeXY.set(a, P(e.geometry[i - 1]));
    nodeXY.set(b, P(e.geometry[i]));
    const d = Math.hypot(nodeXY.get(b)[0] - nodeXY.get(a)[0], nodeXY.get(b)[1] - nodeXY.get(a)[1]) * cost;
    (g.get(a) ?? g.set(a, []).get(a)).push([b, d, t.name ?? '', roadWidth(t)]);
    if (!ow) (g.get(b) ?? g.set(b, []).get(b)).push([a, d, t.name ?? '', roadWidth(t)]);
  }
}
/** Nearest network node with an outgoing edge on a road named `onName`, heading within 60° of (dx, dz) if given. */
function nearest(x, z, onName, dx = 0, dz = 0) {
  let best = null;
  let bd = Infinity;
  for (const [k, [nx, nz]] of nodeXY) {
    const ok = (g.get(k) ?? []).some((ed) => {
      if (onName && !ed[2].includes(onName)) return false;
      if (!dx && !dz) return true;
      const [vx, vz] = nodeXY.get(ed[0]);
      const L = Math.hypot(vx - nx, vz - nz) || 1;
      return ((vx - nx) * dx + (vz - nz) * dz) / (L * Math.hypot(dx, dz)) > 0.5;
    });
    if (!ok) continue;
    const d = Math.hypot(nx - x, nz - z);
    if (d < bd) (bd = d), (best = k);
  }
  return best;
}
const START = nearest(-760, -2033, 'Tubagus Angke', 1, 0); // Jl. Pangeran Tubagus Angke, eastbound, west of the toll
const END = nearest(55, -95, 'Latumeten', -0.4, 1); // Jl. Prof. Dr. Latumeten at Jl. Dr. Makaliwe Raya, north of the rails
function shortest(from, to) {
  const dist = new Map([[from, 0]]);
  const prev = new Map();
  const open = [from];
  while (open.length) {
    open.sort((a, b) => dist.get(b) - dist.get(a));
    const u = open.pop();
    if (u === to) break;
    for (const [v, d, name, w] of g.get(u) ?? []) {
      const nd = dist.get(u) + d;
      if (nd < (dist.get(v) ?? Infinity)) (dist.set(v, nd), prev.set(v, [u, name, w]), open.push(v));
    }
  }
  if (!prev.has(to)) throw new Error(`no route ${nodeXY.get(from)} -> ${nodeXY.get(to)}`);
  const keys = [to];
  const names = [];
  const widths = [];
  for (let k = to; k !== from; ) {
    const [u, name, w] = prev.get(k);
    keys.push(u);
    names.push(name);
    widths.push(w);
    k = u;
  }
  return { keys: keys.reverse(), names: names.reverse(), widths: widths.reverse() };
}
// via Jl. Jembatan Dua and down Jl. Prof. Dr. Latumeten (the heavy-vehicle way the diversion plan names)
const VIA = [nearest(472, -1550, 'Latumeten', 0, 1), nearest(300, -700, 'Latumeten', -0.4, 1)];
const legs = [START, ...VIA, END];
const routeKeys = [START];
const routeNames = [];
const routeW = []; // width of the carriageway leading to each route node
for (let i = 1; i < legs.length; i++) {
  const s = shortest(legs[i - 1], legs[i]);
  routeKeys.push(...s.keys.slice(1));
  routeW.push(...s.widths.map(r1));
  for (const n of s.names) if (routeNames[routeNames.length - 1] !== n) routeNames.push(n);
}
const route = routeKeys.map((k) => nodeXY.get(k).map(r1));
let routeLen = 0;
for (let i = 1; i < route.length; i++) routeLen += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
console.log('route', route.length, 'nodes', Math.round(routeLen), 'm via', routeNames.filter(Boolean).join(' > '));

function distToRoute(x, z) {
  let best = Infinity;
  for (let i = 1; i < route.length; i++) {
    const [ax, az] = route[i - 1];
    const [bx, bz] = route[i];
    const dx = bx - ax;
    const dz = bz - az;
    const L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    best = Math.min(best, Math.hypot(ax + t * dx - x, az + t * dz - z));
  }
  return best;
}

// ---------- everything within the corridor ----------
const CORRIDOR = 650; // m either side of the route
const near = (pts) => pts.some(([x, z]) => distToRoute(x, z) < CORRIDOR);
const outRoads = [];
for (const e of roads) {
  const t = e.tags;
  const pts = e.geometry.map((p) => [...P(p).map(r1), r1(heightOf(p))]);
  if (!near(pts)) continue;
  const kind = t.highway === 'construction' ? 'construction' : t.highway.replace('_link', '');
  outRoads.push({ k: kind, w: r1(roadWidth(t)), n: t.name ?? '', b: t.bridge && t.bridge !== 'no' ? 1 : 0, o: t.oneway === 'yes' ? 1 : 0, p: pts });
}
const rails = ways
  .filter((e) => ['rail', 'platform'].includes(e.tags?.railway) || e.tags?.public_transport === 'platform')
  .map((e) => ({ k: e.tags.railway === 'rail' ? 'rail' : 'platform', p: e.geometry.map((p) => P(p).map(r1)), c: e.geometry[0] === e.geometry[e.geometry.length - 1] }))
  .filter((r) => near(r.p));
const jpo = ways
  .filter((e) => ['footway', 'steps', 'path'].includes(e.tags?.highway) && e.tags.bridge && e.tags.bridge !== 'no')
  .map((e) => ({ k: e.tags.highway, n: e.tags.name ?? '', p: e.geometry.map((p) => P(p).map(r1)) }))
  .filter((r) => near(r.p));
const AREA = (t) => (t.natural === 'water' || t.waterway || t.landuse === 'basin' ? 'water' : ['park', 'pitch', 'playground', 'garden'].includes(t.leisure) || ['grass', 'cemetery', 'recreation_ground', 'village_green'].includes(t.landuse) ? 'green' : t.landuse === 'railway' ? 'rail' : null);
const areas = ways
  .filter((e) => e.tags && AREA(e.tags) && e.geometry.length > 3 && key(e.geometry[0]) === key(e.geometry[e.geometry.length - 1]))
  .map((e) => ({ k: AREA(e.tags), p: e.geometry.slice(0, -1).map((p) => P(p).map(r1)) }))
  .filter((r) => near(r.p));
const nodes = els.filter((e) => e.type === 'node');
const signals = nodes.filter((e) => e.tags?.highway === 'traffic_signals').map((e) => P(e).map(r1)).filter((p) => near([p]));
const levelX = nodes.filter((e) => e.tags?.railway === 'level_crossing').map((e) => P(e).map(r1)).filter((p) => near([p]));
const stations = nodes.filter((e) => e.tags?.railway === 'station').map((e) => ({ n: e.tags.name ?? '', p: P(e).map(r1) })).filter((s) => near([s.p]));

// ---------- buildings ----------
function simplify(pts, eps) {
  if (pts.length < 4) return pts;
  const dp = (a, b) => {
    let im = -1;
    let dm = 0;
    const [ax, az] = pts[a];
    const [bx, bz] = pts[b];
    const L = Math.hypot(bx - ax, bz - az) || 1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (az - pts[i][1]) - (ax - pts[i][0]) * (bz - az)) / L;
      if (d > dm) (dm = d), (im = i);
    }
    return dm > eps ? [...dp(a, im).slice(0, -1), ...dp(im, b)] : [pts[a], pts[b]];
  };
  return dp(0, pts.length - 1);
}
const area2 = (p) => p.reduce((a, [x, z], i) => a + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * z, 0) / 2;
function hash(x, z) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}
/** Minimum-area rectangle of a polygon (rotating calipers over its edges): [cx, cz, hx, hz, yaw]. */
function obb(p) {
  let best = null;
  for (let i = 0; i < p.length; i++) {
    const [ax, az] = p[i];
    const [bx, bz] = p[(i + 1) % p.length];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 0.5) continue;
    const ux = (bx - ax) / L;
    const uz = (bz - az) / L;
    let a0 = Infinity;
    let a1 = -Infinity;
    let b0 = Infinity;
    let b1 = -Infinity;
    for (const [x, z] of p) {
      const a = x * ux + z * uz;
      const b = -x * uz + z * ux;
      a0 = Math.min(a0, a);
      a1 = Math.max(a1, a);
      b0 = Math.min(b0, b);
      b1 = Math.max(b1, b);
    }
    const A = (a1 - a0) * (b1 - b0);
    if (!best || A < best.A) {
      const ca = (a0 + a1) / 2;
      const cb = (b0 + b1) / 2;
      // local x along the edge: world (cos y, −sin y) = (ux, uz) → yaw = atan2(−uz, ux)
      best = { A, v: [ca * ux - cb * uz, ca * uz + cb * ux, (a1 - a0) / 2, (b1 - b0) / 2, Math.atan2(-uz, ux)] };
    }
  }
  return best?.v;
}
// main roads at grade, bucketed by 50 m cells: a building mapped across a carriageway is dropped (OSM footprints and the
// estimated road widths do not always agree, and the crane would hit a house standing in the road)
const MAINR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'busway']);
const cells = new Map();
for (const e of roads) {
  const t = e.tags;
  if (!MAINR.has(t.highway) || (t.bridge && t.bridge !== 'no')) continue;
  const w = roadWidth(t) / 2;
  for (let i = 1; i < e.geometry.length; i++) {
    const a = P(e.geometry[i - 1]);
    const b = P(e.geometry[i]);
    const seg = [a, b, w];
    const x0 = Math.floor((Math.min(a[0], b[0]) - w) / 50);
    const x1 = Math.floor((Math.max(a[0], b[0]) + w) / 50);
    const z0 = Math.floor((Math.min(a[1], b[1]) - w) / 50);
    const z1 = Math.floor((Math.max(a[1], b[1]) + w) / 50);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) (cells.get(`${x},${z}`) ?? cells.set(`${x},${z}`, []).get(`${x},${z}`)).push(seg);
  }
}
function inRoad(x, z) {
  for (const [a, b, w] of cells.get(`${Math.floor(x / 50)},${Math.floor(z / 50)}`) ?? []) {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
    if (Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < w - 0.4) return true;
  }
  return false;
}
let dropped = 0;
const blds = [];
for (const e of ways) {
  const t = e.tags;
  if (!t?.building || e.geometry.length < 4) continue;
  let pts = e.geometry.slice(0, -1).map(P);
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const dr = distToRoute(cx, cz);
  if (dr > CORRIDOR) continue;
  // ring: simplify the two halves split at the vertex farthest from the first
  let far = 0;
  for (let i = 1; i < pts.length; i++) if (Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]) > Math.hypot(pts[far][0] - pts[0][0], pts[far][1] - pts[0][1])) far = i;
  pts = [...simplify(pts.slice(0, far + 1), 0.35).slice(0, -1), ...simplify([...pts.slice(far), pts[0]], 0.35).slice(0, -1)];
  if (pts.length < 3 || pts.length > 60) continue;
  if (pts.some(([x, z]) => inRoad(x, z)) || inRoad(cx, cz)) {
    dropped++;
    continue;
  }
  let A = area2(pts);
  if (Math.abs(A) < 6) continue;
  if (A < 0) pts.reverse();
  A = Math.abs(A);
  const lv = Number(t['building:levels']);
  const r = hash(cx, cz);
  let levels = lv > 0 ? lv : A < 60 ? 1 + Math.round(r) : A < 250 ? 2 + Math.round(r * 1.2) : A < 1200 ? 2 + Math.round(r * 2) : 3 + Math.round(r * 3);
  if (t.building === 'roof' || t.building === 'carport') levels = 1;
  const h = Number(t.height) || levels * 3.3 + (levels > 1 ? 0.6 : 0.4);
  const kind = ['commercial', 'retail', 'office'].includes(t.building) || A > 1500 ? 1 : t.building === 'roof' ? 2 : t.amenity === 'place_of_worship' || t.building === 'mosque' ? 3 : 0;
  blds.push({ pts, h, kind, cx, cz, dr });
}
// binary: per building u8 n, u8 kind, u16 height (dm), then n × (i16 x, i16 z) in dm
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
// solid boxes for the crane: buildings close to the route (it cannot reach the others)
// near the route, and everything round the work site by the rails (the last stretch to the lift spot is added at runtime)
const solids = blds.filter((b) => b.dr < 45 || Math.hypot(b.cx - 60, b.cz) < 160).map((b) => [...obb(b.pts).map(r1), r1(b.h)]);

const out = path.resolve('public/city');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'buildings.bin'), buf);
fs.writeFileSync(
  path.join(out, 'latumenten.json'),
  JSON.stringify({ origin: [LAT0, LON0], route, routeW: [routeW[0], ...routeW], routeNames: routeNames.filter(Boolean), roads: outRoads, rails, jpo, areas, signals, levelX, stations, solids, attribution: '(c) OpenStreetMap contributors, ODbL' }),
);
console.log('dropped in roads', dropped, 'roads', outRoads.length, 'rails', rails.length, 'jpo', jpo.length, 'areas', areas.length, 'signals', signals.length, 'levelX', levelX.length, 'buildings', blds.length, `${(size / 1e6).toFixed(2)} MB`, 'solids', solids.length);
