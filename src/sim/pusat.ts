// "Jakarta Pusat" (?misi=pusat): the Zoomlion free in Central Jakarta (Sudirman – Thamrin – Bundaran HI – Semanggi,
// from OpenStreetMap via scripts/prep-pusat.mjs), with an order board of five jobs on real streets:
//   1 chiller onto a 47 m rooftop on Jl. MH Thamrin, 2 tower crane erection at the BDNI Center site (Jl. KH Mas
//   Mansyur), 3 a pedestrian bridge (JPO) across Jl. Jend. Sudirman, 4 flyover girders over Jl. Prof. Dr. Satrio,
//   5 an overturned container on Jl. Gatot Subroto.
// Each job: drive there, stand in its closed lane (the counterweight trucks come only there), lift its loads from
// the trailers to their places (in order where it matters). Loads, supports and props go into the site tables before
// the crane is created; the scene draws the props from JOBS. Sizes and weights are estimates for the game.
import { setCityRaw, type CityData } from './city';
import { buildGraph, spawnCars } from './traffic';
import type { Obb } from './geom';
import { FOUNDATIONS, LOADS, OBSTACLES, POWERLINE, RIGGING, START_ZL, SURFACES, TOWER, EXCAVATION, type LoadDef } from './site';

export interface Lane {
  a: number;
  b: number;
  o: number;
  n: number;
  w: number;
  p: [number, number, number][];
  sig: [number, number];
}
export interface PusatData extends CityData {
  lanes: Lane[];
  towers: { n: string; x: number; z: number; h: number }[];
}
export let PUSAT_DATA: PusatData;

/** Where the crane starts: by Bundaran HI. */
export const PUSAT_START = { x: 479.1, z: -1002.5, heading: 1.92 };

/** A box prop of a job site: drawn by the scene; solid for the crane, and a surface loads can be set on (top). */
export interface Prop {
  k: 'concrete' | 'steel' | 'trailer' | 'barrier' | 'container' | 'truck' | 'hoarding' | 'cone';
  x: number;
  z: number;
  yaw: number; // local x axis = (cos yaw, −sin yaw)
  hx: number;
  hz: number;
  y0: number;
  y1: number;
  surface?: boolean;
  solid?: boolean;
}
export interface Job {
  id: string;
  name: string;
  road: string;
  brief: string;
  /** Where the crane must stand (centre, the closed lane). */
  zone: { x: number; z: number; r: number };
  props: Prop[];
  loads: LoadDef[];
  /** Loads must be placed in the listed order (the tower crane). */
  ordered?: boolean;
  /** Pay when done (Rp juta) and its stars' time budget (s). */
  pay: number;
}

const D = (yaw: number) => ({ dx: Math.sin(yaw), dz: Math.cos(yaw) }); // direction of a road yaw (atan2(dx, dz))
const yawOf = (dx: number, dz: number) => Math.atan2(-dz, dx); // OBB / load yaw of a direction
const P = (x: number, z: number, along: number, across: number, ry: number) => {
  // a point `along` the road direction and `across` it (right side +) from (x, z)
  const { dx, dz } = D(ry);
  return { x: x + dx * along + -dz * across, z: z + dz * along + dx * across };
};

/** A flat-bed trailer (12.5 m deck at 1.45 m) carrying loads, parked along the road. */
function trailer(x: number, z: number, ry: number): Prop[] {
  const { dx, dz } = D(ry);
  const yw = yawOf(dx, dz);
  const cab = P(x, z, 8.6, 0, ry);
  return [
    { k: 'trailer', x, z, yaw: yw, hx: 6.3, hz: 1.25, y0: 0, y1: 1.45, surface: true, solid: true },
    { k: 'truck', x: cab.x, z: cab.z, yaw: yw, hx: 2.6, hz: 1.25, y0: 0, y1: 3.4, solid: true },
  ];
}
/** Cones along a closed lane, both ends. */
function cones(x: number, z: number, ry: number, len: number, across: number): Prop[] {
  const out: Prop[] = [];
  for (let s = -len / 2; s <= len / 2; s += 6) {
    const p = P(x, z, s, across, ry);
    out.push({ k: 'cone', x: p.x, z: p.z, yaw: 0, hx: 0.2, hz: 0.2, y0: 0, y1: 0.75 });
  }
  return out;
}

function box(id: string, p: Prop): Obb {
  return { id, x: p.x, z: p.z, hx: p.hx, hz: p.hz, yaw: p.yaw, y0: p.y0, y1: p.y1 };
}

function load(o: Omit<LoadDef, 'only'>): LoadDef {
  return { ...o, only: 'zoomlion' };
}

// ---------- 1 · chiller to the rooftop, Jl. MH Thamrin ----------
function jobChiller(): Job {
  const ry = 3.078; // Thamrin here runs south → north (southbound carriageway, one-way)
  const road = { x: 496.0, z: -1888.0 };
  const t = P(road.x, road.z, -36, 2.5, ry);
  const roof = { x: 470.6, z: -1893.5, y: 47.4 };
  return {
    id: 'chiller',
    name: 'Chiller ke atap gedung',
    road: 'Jl. MH Thamrin',
    brief: 'Unit chiller 14 t untuk AC gedung 47 m. Berdiri di lajur kanan yang ditutup, angkat chiller dari trailer, letakkan di dudukan di atap. Gedung tepat di sebelah: awasi boom dan beban dari dinding gedung.',
    zone: { x: road.x, z: road.z, r: 30 },
    props: [...trailer(t.x, t.z, ry), ...cones(road.x, road.z, ry, 60, 6), { k: 'steel', x: roof.x, z: roof.z, yaw: 0.05, hx: 3.2, hz: 1.8, y0: roof.y, y1: roof.y + 0.4, surface: true }],
    loads: [
      load({
        id: 'pchiller',
        name: 'Chiller 600 TR (±14 t)',
        kg: 14000,
        size: [5.6, 2.4, 2.3],
        cg: [0, 1.1, 0],
        points: [
          [-2.4, 2.4, -1.0],
          [2.4, 2.4, -1.0],
          [2.4, 2.4, 1.0],
          [-2.4, 2.4, 1.0],
        ],
        pairs: [[0, 1, 2, 3]],
        start: { x: t.x, z: t.z, yaw: yawOf(D(ry).dx, D(ry).dz), y: 1.45 },
        dest: { x: roof.x, z: roof.z, yaw: 0.05, y: roof.y + 0.4, label: 'Dudukan chiller di atap (47 m)' },
        note: 'Chiller ±14 t (PERKIRAAN). Spreader 5,5 m atau sling 4 kaki. Radius ±26 m, tinggi atap 47 m: boom panjang, cek RCL.',
        look: 'chiller',
      }),
    ],
    pay: 85,
  };
}

// ---------- 2 · tower crane erection, BDNI Center (Jl. KH Mas Mansyur) ----------
function jobTower(): Job {
  const ry = Math.PI - 0.046; // Mas Mansyur: crane facing north-ish along the road
  const road = { x: -62.5, z: 905 };
  const base = { x: -36, z: 905 };
  const t = P(road.x, road.z, -36, 2.2, ry);
  const t2 = P(road.x, road.z, 26, 2.2, ry);
  const MAST = 5.8;
  const mast = (i: number, from: { x: number; z: number }, side: number): LoadDef =>
    load({
      id: `mast${i}`,
      name: `Mast section ${i}/3 (5,8 m)`,
      kg: 4600,
      size: [2.0, MAST, 2.0],
      cg: [0, MAST / 2, 0],
      points: [
        [-0.9, MAST, -0.9],
        [0.9, MAST, -0.9],
        [0.9, MAST, 0.9],
        [-0.9, MAST, 0.9],
      ],
      pairs: [[0, 1, 2, 3]],
      start: { x: P(from.x, from.z, side, 0, ry).x, z: P(from.x, from.z, side, 0, ry).z, yaw: 0, y: 1.45 },
      dest: { x: base.x, z: base.z, yaw: 0, y: 1.0 + (i - 1) * MAST, label: `Puncak tower crane, mast ${i}` },
      note: 'Mast tower crane ±4,6 t (PERKIRAAN). Sling 4 kaki. Pasang berurutan: mast 1 di pondasi, lalu 2 dan 3 di atasnya.',
      look: 'truss',
    });
  const P1 = P(t.x, t.z, 0, 0, ry);
  const top = 1.0 + 3 * MAST;
  return {
    id: 'tower',
    name: 'Merakit tower crane',
    road: 'Jl. KH Mas Mansyur · proyek BDNI Center',
    brief: 'Tower crane proyek gedung dirakit dengan mobile crane: 3 mast section di atas pondasi, lalu unit slewing + kabin, lalu jib. Harus berurutan. Kontraktor menutup satu lajur.',
    zone: { x: road.x, z: road.z, r: 30 },
    props: [
      ...trailer(t.x, t.z, ry),
      ...trailer(t2.x, t2.z, ry),
      ...cones(road.x, road.z, ry, 70, -4),
      { k: 'concrete', x: base.x, z: base.z, yaw: 0, hx: 3, hz: 3, y0: 0, y1: 1.0, surface: true, solid: true },
      { k: 'hoarding', x: -47, z: 905, yaw: yawOf(0, 1), hx: 30, hz: 0.1, y0: 0, y1: 2.4, solid: true },
    ],
    ordered: true,
    loads: [
      mast(1, P1, -4),
      mast(2, P1, 0),
      mast(3, P1, 4),
      load({
        id: 'tslew',
        name: 'Unit slewing + kabin (±9 t)',
        kg: 9000,
        size: [3.2, 3.0, 3.2],
        cg: [0, 1.4, 0],
        points: [
          [-1.4, 3.0, -1.4],
          [1.4, 3.0, -1.4],
          [1.4, 3.0, 1.4],
          [-1.4, 3.0, 1.4],
        ],
        pairs: [[0, 1, 2, 3]],
        start: { x: t2.x, z: t2.z, yaw: 0, y: 1.45 },
        dest: { x: base.x, z: base.z, yaw: 0, y: top, label: 'Atas mast 3: unit slewing' },
        note: 'Unit slewing, ring dan kabin ±9 t (PERKIRAAN). Sling 4 kaki.',
        look: 'transformer',
        mount: true,
      }),
      load({
        id: 'tjib',
        name: 'Jib tower crane 40 m (±7 t)',
        kg: 7000,
        size: [40, 1.6, 1.4],
        cg: [4, 0.8, 0],
        points: [
          [-5, 1.6, 0],
          [13, 1.6, 0],
        ],
        pairs: [[0, 1]],
        start: { x: P(t2.x, t2.z, -18, -9, ry).x, z: P(t2.x, t2.z, -18, -9, ry).z, yaw: yawOf(D(ry).dx, D(ry).dz), y: 0 },
        dest: { x: base.x, z: base.z, yaw: 0, y: top + 3.0, label: 'Jib di atas unit slewing' },
        note: 'Jib lattice 40 m ±7 t (PERKIRAAN), titik angkat tidak simetris: beban miring kalau sling sama panjang. Sling 2 kaki 6 m.',
        look: 'truss',
        mount: true,
      }),
    ],
    pay: 120,
  };
}

// ---------- 3 · JPO across Jl. Jend. Sudirman ----------
function jobJpo(): Job {
  const A = { x: -983.9, z: 2034.1 }; // northbound carriageway centre
  const B = { x: -1003.7, z: 2017.6 }; // southbound
  const ax = (B.x - A.x) / Math.hypot(B.x - A.x, B.z - A.z);
  const az = (B.z - A.z) / Math.hypot(B.x - A.x, B.z - A.z);
  const mid = { x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 };
  const at = (s: number) => ({ x: mid.x + ax * s, z: mid.z + az * s });
  const H = 6.4;
  const tA = at(-19.5);
  const tB = at(19.5);
  const yw = yawOf(ax, az);
  const ry = -0.899; // road direction (northbound carriageway)
  const crane = P(A.x, A.z, -26, 0, ry);
  const tr = P(B.x, B.z, -22, 0, ry + Math.PI);
  const tr2 = P(B.x, B.z, 6, 0, ry + Math.PI);
  const half = (i: number, from: { x: number; z: number }): LoadDef => {
    const c = at(i ? 9.75 : -9.75);
    return load({
      id: `jpo${i + 1}`,
      name: `Bentang JPO ${i + 1}/2 (19,5 m)`,
      kg: 16000,
      size: [19.5, 3.0, 3.2],
      cg: [0, 1.3, 0],
      points: [
        [-6, 3.0, 0],
        [6, 3.0, 0],
      ],
      pairs: [[0, 1]],
      start: { x: from.x, z: from.z, yaw: yawOf(D(ry).dx, D(ry).dz), y: 1.45 },
      dest: { x: c.x, z: c.z, yaw: yw, y: H, label: `JPO bentang ${i + 1}: tangga ${i ? 'barat' : 'timur'} ke kolom tengah` },
      note: 'Rangka baja JPO 19,5 m ±16 t (PERKIRAAN). Sling 2 kaki 6 m. Putar sejajar sumbu JPO dengan tag line, dudukkan di menara tangga dan kolom tengah.',
      look: 'truss',
    });
  };
  return {
    id: 'jpo',
    name: 'Jembatan penyeberangan (JPO)',
    road: 'Jl. Jend. Sudirman',
    brief: 'JPO baru melintasi Sudirman, dipasang dini hari saat jalan ditutup. Dua bentang 19,5 m: menara tangga timur → kolom tengah, lalu kolom tengah → menara tangga barat.',
    zone: { x: crane.x, z: crane.z, r: 30 },
    props: [
      { k: 'concrete', x: tA.x, z: tA.z, yaw: yw, hx: 1.8, hz: 2.6, y0: 0, y1: H, surface: true, solid: true },
      { k: 'concrete', x: tB.x, z: tB.z, yaw: yw, hx: 1.8, hz: 2.6, y0: 0, y1: H, surface: true, solid: true },
      { k: 'concrete', x: mid.x, z: mid.z, yaw: yw, hx: 1.5, hz: 1.8, y0: 0, y1: H, surface: true, solid: true },
      ...trailer(tr.x, tr.z, ry + Math.PI),
      ...trailer(tr2.x, tr2.z, ry + Math.PI),
      ...cones(A.x, A.z, ry, 90, 6),
      ...cones(B.x, B.z, ry, 90, -7),
    ],
    loads: [half(0, tr), half(1, tr2)],
    pay: 110,
  };
}

// ---------- 4 · flyover girders over Jl. Prof. Dr. Satrio ----------
function jobGirder(): Job {
  const ry = -2.858;
  const road = { x: 77.7, z: 1580.1 };
  const H = 8.5;
  const pierA = P(road.x, road.z, 0, -9.5, ry);
  const pierB = P(road.x, road.z, 0, 9.5, ry);
  const { dx, dz } = D(ry);
  const across = yawOf(-dz, dx);
  const crane = P(road.x, road.z, -30, 0, ry);
  const t1 = P(road.x, road.z, 30, 0, ry);
  const g = (i: number, from: { x: number; z: number }): LoadDef => {
    const c = P(road.x, road.z, i ? 1.6 : -1.6, 0, ry);
    return load({
      id: `sgirder${i + 1}`,
      name: `Girder baja ${i + 1}/2 (20 m)`,
      kg: 26000,
      size: [20, 1.8, 1.0],
      cg: [0, 0.9, 0],
      points: [
        [-6, 1.8, 0],
        [6, 1.8, 0],
      ],
      pairs: [[0, 1]],
      start: { x: P(from.x, from.z, 0, i ? 0.7 : -0.7, ry).x, z: P(from.x, from.z, 0, i ? 0.7 : -0.7, ry).z, yaw: yawOf(dx, dz), y: 1.45 },
      dest: { x: c.x, z: c.z, yaw: across, y: H, label: `Girder ${i + 1} di atas kedua pier` },
      note: 'Girder baja 20 m ±26 t (PERKIRAAN). Sling 2 kaki 6 m. Putar melintang jalan, dudukkan di kepala kedua pier.',
      look: 'girder',
    });
  };
  return {
    id: 'girder',
    name: 'Girder flyover',
    road: 'Jl. Prof. Dr. Satrio',
    brief: 'Dua girder baja melintang di atas Jl. Satrio untuk jembatan penghubung baru. Pier sudah berdiri di kedua sisi; jalan ditutup sementara.',
    zone: { x: crane.x, z: crane.z, r: 30 },
    props: [
      { k: 'concrete', x: pierA.x, z: pierA.z, yaw: yawOf(dx, dz), hx: 4.5, hz: 1.2, y0: 0, y1: H, surface: true, solid: true },
      { k: 'concrete', x: pierB.x, z: pierB.z, yaw: yawOf(dx, dz), hx: 4.5, hz: 1.2, y0: 0, y1: H, surface: true, solid: true },
      ...trailer(t1.x, t1.z, ry),
      ...cones(road.x, road.z, ry, 90, -6),
      ...cones(road.x, road.z, ry, 90, 6),
    ],
    loads: [g(0, t1), g(1, t1)],
    pay: 130,
  };
}

// ---------- 5 · overturned container, Jl. Gatot Subroto ----------
function jobAccident(): Job {
  const ry = -2.454;
  const road = { x: -1759.2, z: 393.1 };
  const { dx, dz } = D(ry);
  const yw = yawOf(dx, dz);
  const box20 = P(road.x, road.z, 0, 1.2, ry);
  const lowbed = P(road.x, road.z, 26, 0.5, ry);
  const crane = P(road.x, road.z, -24, 0, ry);
  const wreck = P(road.x, road.z, -8, -2.5, ry);
  return {
    id: 'kecelakaan',
    name: 'Evakuasi kontainer terguling',
    road: 'Jl. Jend. Gatot Subroto',
    brief: 'Truk kontainer terguling, kontainer 20 kaki (±22 t, isi) jatuh rebah di jalan. Polisi menutup lajur. Angkat kontainer (ia tegak sendiri saat terangkat), taruh di lowbed. Makin lama, macet makin panjang.',
    zone: { x: crane.x, z: crane.z, r: 30 },
    props: [
      ...trailer(lowbed.x, lowbed.z, ry),
      { k: 'truck', x: wreck.x, z: wreck.z, yaw: yw + 0.5, hx: 3.2, hz: 1.25, y0: 0, y1: 2.6, solid: true },
      ...cones(road.x, road.z, ry, 70, 5),
    ],
    loads: [
      load({
        id: 'wreckbox',
        name: 'Kontainer 20 kaki terguling (±22 t)',
        kg: 22000,
        size: [6.06, 2.59, 2.44],
        cg: [0, 1.1, 0],
        points: [
          [-2.9, 2.59, -1.1],
          [2.9, 2.59, -1.1],
          [2.9, 2.59, 1.1],
          [-2.9, 2.59, 1.1],
        ],
        pairs: [[0, 1, 2, 3]],
        start: { x: box20.x, z: box20.z, yaw: yw + 0.35, y: 0 },
        dest: { x: lowbed.x, z: lowbed.z, yaw: yw, y: 1.45, label: 'Lowbed derek' },
        note: 'Kontainer 20 kaki isi ±22 t (PERKIRAAN), rebah di sisi. Sling 4 kaki di corner casting; saat terangkat ia berdiri tegak.',
        look: 'container',
      }),
    ],
    pay: 70,
  };
}

export const JOBS: Job[] = [];

/** Load the map and put the jobs into the site tables (before the crane is created). */
export async function loadPusat() {
  const base = (import.meta.env?.BASE_URL ?? '/') + 'city/';
  const d = (await (await fetch(base + 'pusat.json')).json()) as PusatData;
  applyPusat(d);
}

export function applyPusat(d: PusatData) {
  PUSAT_DATA = d;
  setCityRaw(d, 'pusat.bin');
  Object.assign(POWERLINE, { x: 1e6 });
  Object.assign(EXCAVATION, { x0: 1e6, x1: 1e6 + 1, z0: 1e6, z1: 1e6 + 1 });
  Object.assign(TOWER, { x: 1e6, z: 1e6 });
  Object.assign(START_ZL, PUSAT_START);
  SURFACES.splice(0);
  FOUNDATIONS.splice(0);
  OBSTACLES.splice(0);
  d.solids.forEach(([x, z, hx, hz, yaw, h], i) => OBSTACLES.push({ id: `gedung#${i}`, x, z, hx, hz, yaw, y0: 0, y1: h }));
  JOBS.splice(0, JOBS.length, jobChiller(), jobTower(), jobJpo(), jobGirder(), jobAccident());
  for (const j of JOBS)
    j.props.forEach((p, i) => {
      if (p.solid) OBSTACLES.push(box(`${j.id}:${p.k}#${i}`, p));
      if (p.surface) SURFACES.push({ id: `${j.id}:s${i}`, b: box(`${j.id}:s${i}`, p), y: p.y1 });
    });
  // the rooftop: the building itself is solid (from the map); its roof is a surface
  SURFACES.push({ id: 'atap-chiller', b: { id: 'atap', x: 470.6, z: -1893.5, hx: 16, hz: 16, yaw: 0.05, y0: 0, y1: 47.4 }, y: 47.4 });
  for (const g of [
    { id: 'g2-6-25', name: 'Sling girder 2 kaki · 6 m · 25 t/kaki', kind: 'bridle2' as const, legLen: 6, wll: 25000, kg: 420 },
  ])
    if (!RIGGING.some((r) => r.id === g.id)) RIGGING.push(g);
  LOADS.splice(0, LOADS.length, ...JOBS.flatMap((j) => j.loads));
  buildGraph(d.lanes);
  spawnCars(180);
}

/** Which job a load belongs to. */
export const jobOf = (loadId: string) => JOBS.find((j) => j.loads.some((l) => l.id === loadId));

/** The overturned container lies on its side until it is lifted: its roll (rad) for the scene. */
export const ROLL = new Map<string, number>([['wreckbox', Math.PI / 2]]);
