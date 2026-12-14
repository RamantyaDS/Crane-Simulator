// "Konvoi Latumenten": the Zoomlion is driven through West Jakarta, escorted, to the Latumenten flyover in Grogol and
// erects the PCU girders of the span over the KRL Duri–Tangerang tracks. The roads, buildings and rails come from
// OpenStreetMap (scripts/prep-city.mjs → public/city). This module loads that data and puts the mission into the site
// tables (obstacles, surfaces, loads, start) before the crane is created.
// Frame: metres, origin at the railway crossing, x east, z SOUTH (the map is not mirrored), y up.
// Sources: Berita Jakarta 20 May and 30 July 2026: Grogol-bound stretch ±420–426 m and Slipi-bound ±435 m, both 11 m
// wide, precast (PCU) girders, erection at night 22.00–04.00, completion target 15 December 2026. Girder length, weight
// and pier heights are not published: ESTIMATES here (marked so in the game).
import { MIN_APPROACH, EXCAVATION, LOADS, OBSTACLES, POWERLINE, RIGGING, START_ZL, SURFACES, FOUNDATIONS, TOWER, type LoadDef } from './site';
import type { Obb } from './geom';

export interface CityRoad {
  k: string; // highway kind
  w: number; // width, m
  n: string; // name
  b: number; // bridge
  o: number; // one-way
  p: [number, number, number][]; // x, z, deck height
}
export interface CityData {
  route: [number, number][];
  routeW: number[]; // carriageway width at each route node
  routeNames: string[];
  roads: CityRoad[];
  rails: { k: string; p: [number, number][]; c: boolean }[];
  jpo: { k: string; n: string; p: [number, number][] }[];
  areas: { k: string; p: [number, number][] }[];
  signals: [number, number][];
  levelX: [number, number][];
  stations: { n: string; p: [number, number] }[];
  solids: [number, number, number, number, number, number][]; // x, z, hx, hz, yaw, height
}

export let CITY_DATA: CityData;

const base = () => (import.meta.env?.BASE_URL ?? '/') + 'city/';

// ---------- the flyover span over the rails ----------
/** Grogol-bound deck (east stretch), from its OSM centreline: direction north → south. */
export const DECK = { x: 58.7, z: 15, dx: -0.4, dz: 0.917 };
{
  const L = Math.hypot(DECK.dx, DECK.dz);
  DECK.dx /= L;
  DECK.dz /= L;
}
export const SPAN = 30; // m, pier to pier over the two tracks (est.: the skewed crossing of both tracks fits in 30 m)
export const CAP_Y = 10; // m, top of the pier crosshead / bearings (est.; the crane passes under the crossheads)
export const GIRDER = { len: 30, h: 2.1, w: 2.0, kg: 64000 }; // PCU girder H-2100, ±0.85 m² × 2.5 t/m³ × 30 m (est.)
/** Lateral offsets of the four girders across the 11 m deck. */
export const GIRDER_OFF = [-4.2, -1.4, 1.4, 4.2];
export const DECK_W = 11;
/** Half width of the pier crossheads: a little wider than the deck, so the outer girders have room to land. */
export const CAP_HALF = 6.2;
/** Point along the deck centreline (s from the crossing, + south) and across it (o, + east). */
export function deckAt(s: number, o = 0) {
  return { x: DECK.x + DECK.dx * s + DECK.dz * o, z: DECK.z + DECK.dz * s - DECK.dx * o };
}
/** Yaw of a load lying along the deck (its local x along the deck). */
export const DECK_YAW = Math.atan2(-DECK.dz, DECK.dx);
/** Ends of the Grogol-bound deck along s (from its OSM line): it rises from the road north of the work and comes down
 *  again near Jl. Kyai Tapa. */
export const DECK_S0 = -336;
export const DECK_S1 = 510;
const RAMP = 0.08;
/** Top of the deck slab at s (ramps at both ends). */
export const deckTop = (s: number) => Math.max(0, Math.min(CAP_Y + GIRDER.h + 0.25, (s - DECK_S0) * RAMP, (DECK_S1 - s) * RAMP));
/** Piers every 35 m from the rail span outwards, where the deck stands high enough to need one. North of the rails only
 *  the piers stand (those spans are the next jobs); south of them the deck is finished. */
export const PIERS: number[] = [];
for (let s = -SPAN / 2; deckTop(s) - GIRDER.h - 0.25 > 3; s -= 35) PIERS.push(s);
for (let s = SPAN / 2; deckTop(s) - GIRDER.h - 0.25 > 3; s += 35) PIERS.push(s);
export const pierCap = (s: number) => deckTop(s) - GIRDER.h - 0.25;

/** Things along the route's kerbs, from a seeded random: parked cars, angkot, motorbikes, carts, street lamps, trees. */
export type StreetKind = 'car' | 'angkot' | 'moto' | 'gerobak' | 'lamp' | 'tree';
export interface StreetItem {
  k: StreetKind;
  x: number;
  z: number;
  yaw: number; // heading (local z along it)
  c: number; // colour index
}
export const STREET: StreetItem[] = [];
const SIZE: Record<StreetKind, [number, number, number]> = { car: [0.9, 2.2, 1.5], angkot: [0.85, 2.3, 2.1], moto: [0.35, 0.95, 1.2], gerobak: [0.5, 0.8, 1.5], lamp: [0.15, 0.15, 9], tree: [0.3, 0.3, 2.5] };
export const streetSize = (k: StreetKind) => SIZE[k];

/** KRL tracks (centre lines) across the site, x west → east; trains run along them. */
export const TRACKS: [number, number][][] = [
  [
    [-900, 9],
    [-62, 8],
    [-18, 10],
    [21, 11],
    [64, 12],
    [483, 29],
    [570, 29],
    [629, 23],
    [675, 15],
    [713, 4],
    [851, -49],
    [1200, -180],
  ],
  [
    [-900, 15],
    [-74, 14],
    [-8, 17],
    [18, 18],
    [61, 19],
    [483, 31],
    [569, 34],
    [629, 29],
    [676, 20],
    [715, 8],
    [854, -41],
    [1200, -172],
  ],
];
export const JPO_Y = 8.6; // soffit of the pedestrian bridges (raised: the crane model with its folded masts stands ±7.8 m)
export const CATENARY_Y = 5.6; // contact wire height (KRL 1 500 V DC)
export const KRL_CLEAR = 6.6; // nothing may hang lower than this over a track while a train comes

// ---------- the work zone and the start ----------
/** Where the lift plan puts the crane: on the closed southbound lane of Jl. Latumeten, north of the rails. */
// found by search with every house round the site as an obstacle, and still clear when parked 1 m off or turned 3°:
// the boom goes up from flat; with it steep (±57°, 57.6 m) it swings left from over the trailers round to the span
// (the lane is too narrow between the houses for a full turn: the lift plan's swing sector), then comes down to ±40°
// over the span; pads clear of houses and piers; ±48 m to the span, trailers 27 m behind
export const WORK_SPOT = { x: 84.9, z: -23.6, heading: -0.42, r: 4 };
/** Boom angle for swinging between the trailers and the span (rad). */
export const SWING_ANGLE = 1.0;
/** The convoy forms up on Jl. Pangeran Tubagus Angke (eastbound), west of the toll road. */
export const CITY_START = { x: -740, z: -2032, heading: Math.PI / 2 };
/** Trailers with the girders wait on Jl. Dr. Makaliwe I, east of the junction. */
// on the closed lane behind the lift-plan spot, side by side along the road, prime movers to the north (found by search
// clear of house footprints, piers and the outrigger square, ±28 m from the crane). They drive in once the crane is set
// up and the counterweight trucks have left (the crane comes in this way).
const TR_YAW = WORK_SPOT.heading + Math.PI / 2;
const TR_C = [WORK_SPOT.x - Math.sin(WORK_SPOT.heading) * 27, WORK_SPOT.z - Math.cos(WORK_SPOT.heading) * 27];
export const TRAILERS = [-2.3, 2.3].map((o) => ({ x: TR_C[0] + Math.sin(TR_YAW) * o, z: TR_C[1] + Math.cos(TR_YAW) * o, yaw: TR_YAW }));
export const TRAILER_LEN = 32;

function rnd(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Resample the route every 8 m and keep it clear of the piers. */
function prepareRoute(d: CityData) {
  // the last stretch: into the closed lane, lined up with the lift-plan spot's heading
  d.route = [...d.route, [97, -62], [94.5, -52], [91.0, -37.3], [WORK_SPOT.x, WORK_SPOT.z]];
  d.routeW = [...d.routeW, 14.2, 14.2, 14.2, 14.2];
  const out: [number, number][] = [];
  const w: number[] = [];
  for (let i = 1; i < d.route.length; i++) {
    const [ax, az] = d.route[i - 1];
    const [bx, bz] = d.route[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 8));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) {
      out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
      w.push(d.routeW[i]);
    }
  }
  // beside a pier the lanes keep clear of its column; under a low crosshead (ramp) clear of the crosshead too
  const sideAt = (s: number) => (pierCap(s) - 1.8 < 8.2 ? CAP_HALF + 2 : 6.3);
  for (const p of out) {
    const rx = p[0] - DECK.x;
    const rz = p[1] - DECK.z;
    const s = rx * DECK.dx + rz * DECK.dz;
    const o = rx * DECK.dz - rz * DECK.dx;
    // only beside a pier: pushed out to the side it is already on (the lanes pass the piers left and right; in the
    // gaps between piers the road may cross under the deck line)
    // a smooth bulge round the nearest pier (a kink would swing the 22.5 m crane's overhangs into it)
    const pier = PIERS.reduce((a, ps) => (Math.abs(ps - s) < Math.abs(a - s) ? ps : a), PIERS[0]);
    const ds = Math.abs(pier - s);
    const side = sideAt(pier);
    if (ds < 28 && Math.abs(o) < side) {
      const w = 0.5 * (1 + Math.cos((Math.PI * ds) / 28));
      const no = o + (o < 0 ? -1 : 1) * (side - Math.abs(o)) * w;
      const q = deckAt(s, no);
      p[0] = q.x;
      p[1] = q.z;
    }
  }
  d.route = out;
  d.routeW = w;
}

function makeStreet(d: CityData) {
  STREET.splice(0);
  const r = rnd(20261208);
  const R = d.route;
  let along = 0;
  let lastLamp = -1e9;
  for (let i = 1; i < R.length - 1; i++) {
    const [ax, az] = R[i - 1];
    const [bx, bz] = R[i];
    const L = Math.hypot(bx - ax, bz - az) || 1;
    along += L;
    const dx = (bx - ax) / L;
    const dz = (bz - az) / L;
    const yaw = Math.atan2(dx, dz);
    // no clutter in junctions (where the route turns) nor at the start, nor in the closed lane at the work
    // the heading change over ±56 m: a 22.5 m crane sweeps wide in a junction
    let turn = 0;
    for (const k of [-7, -4, 4, 7]) {
      const [qx, qz] = R[Math.max(0, Math.min(R.length - 1, i + k))];
      const ex = (qx - bx) * Math.sign(k);
      const ez = (qz - bz) * Math.sign(k);
      turn = Math.max(turn, Math.abs(Math.atan2(ex * dz - ez * dx, ex * dx + ez * dz)));
    }
    const rest = R.length - i;
    if (along < 50 || rest < 40 || turn > 0.12) continue;
    const half = d.routeW[i] / 2;
    // left kerb (driving on the left): left of the heading is (dz, −dx)
    const kerb = (off: number) => ({ x: bx + dz * off, z: bz - dx * off });
    const u = r();
    if (u < 0.2) {
      const k: StreetKind = u < 0.1 ? 'car' : u < 0.13 ? 'angkot' : u < 0.185 ? 'moto' : 'gerobak';
      const p = kerb(half - SIZE[k][0] - 0.35);
      STREET.push({ k, x: p.x, z: p.z, yaw: yaw + (r() - 0.5) * 0.12, c: Math.floor(r() * 8) });
    }
    if (along - lastLamp > 38) {
      lastLamp = along;
      const p = kerb(-(half - 0.3)); // the median side
      STREET.push({ k: 'lamp', x: p.x, z: p.z, yaw, c: 0 });
    }
    if (r() < 0.45) {
      const p = kerb(half + 1.6);
      STREET.push({ k: 'tree', x: p.x, z: p.z, yaw: r() * 6.28, c: Math.floor(r() * 4) });
    }
  }
}

export async function loadCity() {
  const r = await fetch(base() + 'latumenten.json');
  setCityData(await r.json());
}

/** Take the city data (fetched, or read from disk by the tests) and put the mission into the site tables. */
/** The buildings file the city scene loads (the Latumenten map's, or another map's). */
export let CITY_BIN = 'buildings.bin';
/** Another map (Jakarta Pusat) uses the city scene's roads and buildings without the Latumenten mission. */
export function setCityRaw(d: CityData, bin: string) {
  CITY_DATA = d;
  CITY_BIN = bin;
}

export function setCityData(d: CityData) {
  CITY_DATA = d;
  applyCity();
}

const box = (id: string, x: number, z: number, hx: number, hz: number, yaw: number, y0: number, y1: number): Obb => ({ id, x, z, hx, hz, yaw, y0, y1 });

/** Replace the factory site's tables with the city's. */
export function applyCity() {
  const d = CITY_DATA;
  // the factory's hazards go far away
  Object.assign(POWERLINE, { x: 1e6 });
  Object.assign(EXCAVATION, { x0: 1e6, x1: 1e6 + 1, z0: 1e6, z1: 1e6 + 1 });
  Object.assign(TOWER, { x: 1e6, z: 1e6 });
  void MIN_APPROACH;
  Object.assign(START_ZL, CITY_START);
  SURFACES.splice(0);
  FOUNDATIONS.splice(0);
  OBSTACLES.splice(0);
  // buildings by the route
  d.solids.forEach(([x, z, hx, hz, yaw, h], i) => OBSTACLES.push(box(`bld${i}`, x, z, hx, hz, yaw, 0, h)));
  prepareRoute(d);
  makeStreet(d);
  for (const [i, it] of STREET.entries()) {
    const [hx, hz, h] = SIZE[it.k];
    const name = { car: 'mobil parkir', angkot: 'angkot', moto: 'motor parkir', gerobak: 'gerobak PKL', lamp: 'tiang lampu', tree: 'pohon' }[it.k];
    OBSTACLES.push(box(`${name}#${i}`, it.x, it.z, hx, hz, it.yaw, 0, h));
  }
  // piers of the flyover: columns and crossheads; the two by the rails carry the girders
  for (const s of PIERS) {
    const p = deckAt(s);
    const cap = pierCap(s);
    OBSTACLES.push(box(`pier flyover${s}`, p.x, p.z, 1.1, 1.1, DECK_YAW, 0, cap - 1.8));
    OBSTACLES.push(box(`kepala pier${s}`, p.x, p.z, 1.6, CAP_HALF, DECK_YAW, cap - 1.8, cap));
  }
  // the finished deck south of the rail span
  for (let s = SPAN / 2; s < DECK_S1 - 20; s += 20) {
    const p = deckAt(s + 10);
    const top = deckTop(s + 10);
    if (top > 3) OBSTACLES.push(box(`dek flyover${s}`, p.x, p.z, 10, DECK_W / 2, DECK_YAW, top - GIRDER.h - 0.25, top));
  }
  for (const s of [-SPAN / 2, SPAN / 2]) {
    // crosshead: girders of this span sit on its inner half (the bearings), set-down height CAP_Y
    const p = deckAt(s - Math.sign(s) * 1.0);
    SURFACES.push({ id: `bearing${s}`, b: box(`bearing${s}`, p.x, p.z, 2.4, CAP_HALF, DECK_YAW, 0, CAP_Y), y: CAP_Y });
  }
  // toll viaduct piers and the elevated decks, from the OSM roads that stand high
  for (const r of d.roads) {
    if (!r.b || r.k === 'construction') continue; // the flyover being built is drawn and solid from DECK
    for (let i = 1; i < r.p.length; i++) {
      const [ax, az, ah] = r.p[i - 1];
      const [bx, bz, bh] = r.p[i];
      const L = Math.hypot(bx - ax, bz - az);
      const h = Math.min(ah, bh);
      if (h < 4 || L < 1) continue;
      const yaw = Math.atan2(-(bz - az), bx - ax);
      // deck slab (soffit 1.8 m under the road)
      OBSTACLES.push(box(`deck${i}`, (ax + bx) / 2, (az + bz) / 2, L / 2, r.w / 2, yaw, h - 1.8, h + 1.1));
    }
  }
  // pedestrian bridges (JPO) over the roads: deck soffit 6 m
  for (const [k, j] of d.jpo.entries()) {
    if (j.k !== 'footway') continue;
    for (let i = 1; i < j.p.length; i++) {
      const [ax, az] = j.p[i - 1];
      const [bx, bz] = j.p[i];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 1) continue;
      OBSTACLES.push(box(`jpo${k}-${i}`, (ax + bx) / 2, (az + bz) / 2, L / 2, 1.5, Math.atan2(-(bz - az), bx - ax), JPO_Y, JPO_Y + 1.3));
    }
  }
  // KRL catenary: contact wire and messenger over both tracks near the site
  TRACKS.forEach((t, k) => {
    for (let i = 1; i < t.length; i++) {
      const [ax, az] = t[i - 1];
      const [bx, bz] = t[i];
      if (Math.max(ax, bx) < -200 || Math.min(ax, bx) > 300) continue;
      const L = Math.hypot(bx - ax, bz - az);
      OBSTACLES.push(box(`krl${k}-${i}`, (ax + bx) / 2, (az + bz) / 2, L / 2, 0.3, Math.atan2(-(bz - az), bx - ax), CATENARY_Y - 0.1, CATENARY_Y + 1.2));
    }
  });
  // the trailers' decks: the girders rest on them
  for (const [i, t] of TRAILERS.entries()) SURFACES.push({ id: `trailer${i}`, b: box(`trailer${i}`, t.x, t.z, TRAILER_LEN / 2, 2.35, t.yaw, 0, 1.45), y: 1.45 });
  // the job: four girders, two per trailer, onto the span
  if (!RIGGING.some((g) => g.id === 'g2-18')) RIGGING.push({ id: 'g2-18', name: 'Sling girder 2 kaki · 18 m · 50 t/kaki', kind: 'bridle2', legLen: 18, wll: 50000, kg: 1900 });
  LOADS.splice(0, LOADS.length, ...GIRDER_OFF.map(girder));
}

/** Girder i: on trailer ⌊i/2⌋ (side by side), to its line on the span. */
function girder(off: number, i: number): LoadDef {
  const t = TRAILERS[i >> 1];
  const side = i % 2 ? 1.2 : -1.2; // two girders side by side, 0.4 m apart
  const dest = deckAt(0, off);
  const half = GIRDER.len / 2;
  return {
    id: `girder${i + 1}`,
    name: `Girder PCU ${i + 1}/4 (30 m)`,
    kg: GIRDER.kg,
    size: [GIRDER.len, GIRDER.h, GIRDER.w],
    cg: [0, GIRDER.h * 0.55, 0],
    points: [
      [-half + 2.5, GIRDER.h, 0],
      [half - 2.5, GIRDER.h, 0],
    ],
    pairs: [[0, 1]],
    start: { x: t.x - Math.sin(t.yaw) * side, z: t.z - Math.cos(t.yaw) * side, yaw: t.yaw, y: 1.45 },
    dest: { x: dest.x, z: dest.z, yaw: DECK_YAW, y: CAP_Y, label: `Bentang rel, girder ${i + 1} (${off > 0 ? 'sisi timur' : 'sisi barat'})` },
    note: 'Girder PCU 30 m ±64 t (PERKIRAAN). Hook block 250 t (2 jalur tali), sling girder 18 m di dua lifting loop. Putar sejajar bentang dengan tag line, turunkan ke bantalan di kedua pier. Jangan menggantung di bawah 6,6 m di atas rel saat KRL lewat.',
    look: 'girder',
    only: 'zoomlion',
  };
}

/** Route arc length helpers for the escort. */
export function routeLengths(route: [number, number][]) {
  const s = [0];
  for (let i = 1; i < route.length; i++) s.push(s[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]));
  return s;
}
