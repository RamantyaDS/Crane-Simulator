// Factory construction site: a half-built steel-frame factory with a mezzanine deck and an annex roof, a genset house,
// a transformer bay, a tank foundation and the main transformer pad; hard compacted ground everywhere, an excavation and
// a 20 kV overhead line along the east edge. The loads wait in the laydown yard; each has a marked destination.
// World axes: x east, z north, y up, metres.
import { EMBED } from '../embed';
import { inside, type Obb } from './geom';
import { SPEC, type ModelId } from './spec';

export type Ground = 'gravel' | 'concrete';
/** Allowable ground bearing pressure (kPa) of each surface. */
// kPa: the whole yard is stabilised and compacted (above a pontoon's 2 075 kPa at full jack reaction), the slab even more
export const BEARING: Record<Ground, number> = { gravel: 2500, concrete: 3000 };

function box(id: string, x: number, z: number, sx: number, sz: number, y0: number, y1: number, yaw = 0): Obb {
  return { id, x, z, hx: sx / 2, hz: sz / 2, yaw, y0, y1 };
}

// ---------- buildings ----------
export const FACTORY = { x0: -6, x1: 34, z0: 14, z1: 44, eave: 12, mezz: { x0: 18, x1: 34, z0: 30, z1: 44, y: 6 } };
export const ANNEX = { x0: 40, x1: 54, z0: 12, z1: 26, h: 8 };
export const GENHOUSE = { x: -24, z: 24, w: 9, d: 5.5, h: 4 };
export const EXCAVATION = { x0: -12, x1: 0, z0: -42, z1: -35, depth: 3 };
export const POWERLINE = { x: 66, y: 11, z0: -60, z1: 60 }; // three 20 kV conductors at y 11, x 65.2/66/66.8
/** Wind turbine under construction in the south-west corner: tower up, nacelle waiting (the Zoomlion's lift). */
export const TOWER = { x: -62, z: -20, h: 148.5, rBase: 2.6, rTop: 1.9 };
/** Gate in the west fence: the wind boom of the Zoomlion is laid out through it. */
export const GATE_W = { z0: -58, z1: -42 };
export const MIN_APPROACH = 3.05; // m, ≤ 50 kV (ASME B30.5 / OSHA 1926.1408 table A)

/** Columns of the factory frame: 8 m bays. */
export const COLUMNS: [number, number][] = [];
for (let x = FACTORY.x0; x <= FACTORY.x1; x += 8) for (const z of [FACTORY.z0, FACTORY.z1]) COLUMNS.push([x, z]);
for (let z = FACTORY.z0 + 10; z < FACTORY.z1; z += 10) for (const x of [FACTORY.x0, FACTORY.x1]) COLUMNS.push([x, z]);

/** Raised surfaces a load can be set on: [id, box in plan, top height]. */
export const SURFACES: { id: string; b: Obb; y: number }[] = [
  { id: 'mezz', b: box('mezz', (FACTORY.mezz.x0 + FACTORY.mezz.x1) / 2, (FACTORY.mezz.z0 + FACTORY.mezz.z1) / 2, FACTORY.mezz.x1 - FACTORY.mezz.x0, FACTORY.mezz.z1 - FACTORY.mezz.z0, 0, FACTORY.mezz.y), y: FACTORY.mezz.y },
  { id: 'annex', b: box('annex', (ANNEX.x0 + ANNEX.x1) / 2, (ANNEX.z0 + ANNEX.z1) / 2, ANNEX.x1 - ANNEX.x0, ANNEX.z1 - ANNEX.z0, 0, ANNEX.h), y: ANNEX.h },
  { id: 'tower', b: box('tower', TOWER.x, TOWER.z, TOWER.rTop * 2, TOWER.rTop * 2, 0, TOWER.h), y: TOWER.h },
];

export const OBSTACLES: Obb[] = [
  ...COLUMNS.map(([x, z], i) => box(`col${i}`, x, z, 0.5, 0.5, 0, FACTORY.eave)),
  // eaves beams and roof trusses over the east half (the west half is still open)
  box('eaveN', (FACTORY.x0 + FACTORY.x1) / 2, FACTORY.z1, FACTORY.x1 - FACTORY.x0, 0.5, FACTORY.eave - 0.8, FACTORY.eave),
  box('eaveS', (FACTORY.x0 + FACTORY.x1) / 2, FACTORY.z0, FACTORY.x1 - FACTORY.x0, 0.5, FACTORY.eave - 0.8, FACTORY.eave),
  box('roofE', 26, (FACTORY.z0 + FACTORY.z1) / 2, 16, FACTORY.z1 - FACTORY.z0, FACTORY.eave - 0.2, FACTORY.eave + 2.5),
  box('mezzdeck', (FACTORY.mezz.x0 + FACTORY.mezz.x1) / 2, (FACTORY.mezz.z0 + FACTORY.mezz.z1) / 2, FACTORY.mezz.x1 - FACTORY.mezz.x0, FACTORY.mezz.z1 - FACTORY.mezz.z0, FACTORY.mezz.y - 0.4, FACTORY.mezz.y),
  box('annex', (ANNEX.x0 + ANNEX.x1) / 2, (ANNEX.z0 + ANNEX.z1) / 2, ANNEX.x1 - ANNEX.x0, ANNEX.z1 - ANNEX.z0, 0, ANNEX.h),
  // genset house: three walls (open to the south for the set to come in from above), no roof yet
  box('ghW', GENHOUSE.x - GENHOUSE.w / 2, GENHOUSE.z, 0.25, GENHOUSE.d, 0, GENHOUSE.h),
  box('ghE', GENHOUSE.x + GENHOUSE.w / 2, GENHOUSE.z, 0.25, GENHOUSE.d, 0, GENHOUSE.h),
  box('ghN', GENHOUSE.x, GENHOUSE.z + GENHOUSE.d / 2, GENHOUSE.w, 0.25, 0, GENHOUSE.h),
  // transformer fire walls
  box('fwW', -38, -2, 0.3, 6, 0, 5),
  box('fwE', -30, -2, 0.3, 6, 0, 5),
  // site cabins and the fence
  box('cabin1', 30, -40, 6, 2.5, 0, 2.7),
  box('cabin2', 37, -40, 6, 2.5, 0, 2.7),
  box('fenceS', 0, -62, 140, 0.3, 0, 2.2),
  box('fenceW1', -70, (-62 + GATE_W.z0) / 2, 0.3, GATE_W.z0 + 62, 0, 2.2),
  box('fenceW2', -70, (GATE_W.z1 + 62) / 2, 0.3, 62 - GATE_W.z1, 0, 2.2),
  box('fenceN', 0, 62, 140, 0.3, 0, 2.2),
  ...[-50, -25, 0, 25, 50].map((z, i) => box(`pole${i}`, POWERLINE.x, z, 0.5, 0.5, 0, POWERLINE.y + 1)),
  box('tower', TOWER.x, TOWER.z, TOWER.rBase * 2, TOWER.rBase * 2, 0, TOWER.h - 0.1),
];

/** Site dressing round the edges of the yard (clear of the work, the laydown and the 20 kV line): containers, the
 *  material yard, toilets, light towers, flags and the K3 board. Each is solid for the crane. */
export type DressKind = 'container' | 'container2' | 'rebar' | 'pipes' | 'pallets' | 'toilet' | 'lighttower' | 'flag' | 'board' | 'pickup' | 'bins';
export const DRESS: { k: DressKind; x: number; z: number; yaw: number; w: number; d: number; h: number }[] = [
  { k: 'container', x: 44, z: 52, yaw: 0, w: 6.1, d: 2.44, h: 2.6 },
  { k: 'container2', x: 44, z: 52, yaw: 0, w: 6.1, d: 2.44, h: 5.2 },
  { k: 'container', x: 44, z: 55.2, yaw: 0, w: 6.1, d: 2.44, h: 2.6 },
  { k: 'container', x: 52, z: 53.5, yaw: Math.PI / 2, w: 6.1, d: 2.44, h: 2.6 },
  { k: 'pickup', x: 32, z: 54, yaw: Math.PI / 2, w: 5.3, d: 1.9, h: 1.9 },
  { k: 'pickup', x: 28, z: 54, yaw: Math.PI / 2, w: 5.3, d: 1.9, h: 1.9 },
  { k: 'rebar', x: 50, z: -8, yaw: 0, w: 12, d: 2.2, h: 0.9 },
  { k: 'rebar', x: 50, z: -4.5, yaw: 0, w: 12, d: 2.2, h: 0.9 },
  { k: 'pipes', x: 50, z: 1, yaw: 0, w: 9, d: 2.6, h: 1.3 },
  { k: 'pallets', x: 54, z: 6, yaw: 0, w: 4.2, d: 2.4, h: 1.2 },
  { k: 'pallets', x: 48.5, z: 6, yaw: 0, w: 4.2, d: 2.4, h: 1.2 },
  { k: 'toilet', x: 44, z: -40, yaw: 0, w: 1.2, d: 1.2, h: 2.4 },
  { k: 'toilet', x: 45.5, z: -40, yaw: 0, w: 1.2, d: 1.2, h: 2.4 },
  { k: 'toilet', x: 47, z: -40, yaw: 0, w: 1.2, d: 1.2, h: 2.4 },
  { k: 'bins', x: 49.5, z: -40, yaw: 0, w: 2.4, d: 1.0, h: 1.2 },
  { k: 'lighttower', x: -64, z: 50, yaw: 0.6, w: 2.2, d: 1.6, h: 9 },
  { k: 'lighttower', x: 58, z: -59.3, yaw: -0.8, w: 2.2, d: 1.6, h: 9 },
  { k: 'flag', x: 18, z: -60.2, yaw: 0, w: 0.3, d: 0.3, h: 8 },
  { k: 'flag', x: 21, z: -60.2, yaw: 0, w: 0.3, d: 0.3, h: 8 },
  { k: 'flag', x: 24, z: -60.2, yaw: 0, w: 0.3, d: 0.3, h: 8 },
  { k: 'board', x: 6, z: -60.6, yaw: 0, w: 5, d: 0.4, h: 3.4 },
];
OBSTACLES.push(...DRESS.filter((d) => d.k !== 'container2').map((d, i) => box(`dress${i}`, d.x, d.z, d.w, d.d, 0, d.k === 'container' && d.x === 44 && d.z === 52 ? 5.2 : d.h, d.yaw)));

export function groundAt(x: number, z: number): Ground {
  if (x > FACTORY.x0 && x < FACTORY.x1 && z > FACTORY.z0 && z < FACTORY.z1) return 'concrete';
  return 'gravel';
}

export const inExcavation = (x: number, z: number) => x > EXCAVATION.x0 && x < EXCAVATION.x1 && z > EXCAVATION.z0 && z < EXCAVATION.z1;

/** Top of whatever a load set down at (x, z) rests on (ground, foundations, timbers, raised decks). */
export function surfaceAt(x: number, z: number) {
  let h = inExcavation(x, z) ? -EXCAVATION.depth : 0;
  for (const s of SURFACES) if (inside(s.b, x, z)) h = Math.max(h, s.y);
  for (const f of FOUNDATIONS) if (inside(f.b, x, z)) h = Math.max(h, f.y);
  for (const s of EMBED.supports) if (inside(s, x, z)) h = Math.max(h, s.y1);
  return h;
}

// ---------- loads ----------
export interface LoadDef {
  id: string;
  name: string;
  kg: number;
  size: [number, number, number]; // x (length), y (height), z (width)
  cg: [number, number, number]; // centre of mass from the base centre
  points: [number, number, number][]; // lifting points from the base centre
  pairs: number[][]; // which points a 2-leg sling uses (the first) / a 4-leg uses all
  start: { x: number; z: number; yaw: number; y: number };
  dest: { x: number; z: number; yaw: number; y: number; label: string };
  note: string;
  look: 'genset' | 'transformer' | 'chiller' | 'slab' | 'beams' | 'tank' | 'bigtrafo' | 'nacelle' | 'blade' | 'reactor' | 'column' | 'girder' | 'container' | 'truss';
  only?: ModelId; // a load for one crane only ('sany' = both SANY configurations)
  mount?: boolean; // set on a yaw bearing: any heading, resting on its centre
  bolt?: boolean; // a rotor blade: bolted to the hub in the air, never set down there
  upend?: boolean; // a vessel delivered lying (size/points/cg given standing): upended by the crane with a tailing trolley
}

/** Is this load part of the selected crane's job? */
export const forModel = (d: LoadDef) => (SPEC.crawler ? d.only === 'sany' : !d.only || d.only === SPEC.model);

export const FOUNDATIONS: { id: string; b: Obb; y: number }[] = [];
function dest(id: string, x: number, z: number, yaw: number, y: number, sx: number, sz: number, label: string, raised = 0) {
  if (raised > 0) FOUNDATIONS.push({ id, b: box(id, x, z, sx, sz, 0, raised, yaw), y: raised });
  return { x, z, yaw, y, label };
}

const LAY = { x: 12, z: -18 }; // laydown yard

export const LOADS: LoadDef[] = [
  {
    id: 'genset',
    name: 'Genset Traknus 2250 kVA',
    kg: 14800,
    size: [5.9, 2.55, 2.2],
    cg: [0.13, 1.05, 0],
    points: [
      [-2.75, 0.36, 1.03],
      [2.75, 0.36, 1.03],
      [2.75, 0.36, -1.03],
      [-2.75, 0.36, -1.03],
    ],
    pairs: [[0, 1, 2, 3]],
    start: { x: LAY.x - 14, z: LAY.z, yaw: 0, y: 0.2 },
    dest: dest('genset', GENHOUSE.x, GENHOUSE.z - 0.2, 0, 0.3, 6.6, 2.8, 'Rumah genset', 0.3),
    note: 'Empat lifting eye di rangka dasar. Pakai spreader bar supaya sling tidak menekan radiator dan panel.',
    look: 'genset',
  },
  {
    id: 'transformer',
    name: 'Trafo daya 60 MVA',
    kg: 45000,
    size: [4.6, 3.7, 2.7],
    cg: [0.2, 1.5, 0],
    points: [
      [-2.0, 3.4, 1.1],
      [2.0, 3.4, 1.1],
      [2.0, 3.4, -1.1],
      [-2.0, 3.4, -1.1],
    ],
    pairs: [[0, 1, 2, 3]],
    start: { x: LAY.x - 3, z: LAY.z, yaw: 0, y: 0 },
    dest: dest('transformer', -34, -2, Math.PI / 2, 0.5, 5.2, 3.2, 'Bay trafo', 0.5),
    note: 'Lifting lug di atas tangki. Berat: harus dekat crane (radius kecil).',
    look: 'transformer',
  },
  {
    id: 'chiller',
    name: 'Chiller AC pabrik',
    kg: 9200,
    size: [9.0, 2.5, 2.3],
    cg: [-0.6, 1.0, 0],
    points: [
      [-4.2, 0.15, 1.15],
      [4.2, 0.15, 1.15],
      [4.2, 0.15, -1.15],
      [-4.2, 0.15, -1.15],
    ],
    pairs: [[0, 1, 2, 3]],
    start: { x: LAY.x + 8, z: LAY.z, yaw: 0, y: 0.15 },
    dest: dest('chiller', 47, 19, 0, ANNEX.h + 0.3, 9.6, 2.8, 'Atap annex (8 m)', 0),
    note: 'Titik angkat di rangka bawah: wajib spreader bar. Pusat berat tidak di tengah (sisi kompresor).',
    look: 'chiller',
  },
  {
    id: 'slab',
    name: 'Pelat beton precast',
    kg: 12000,
    size: [10, 0.4, 2.4],
    cg: [0, 0.2, 0],
    points: [
      [-3.0, 0.4, 0.6],
      [3.0, 0.4, 0.6],
      [3.0, 0.4, -0.6],
      [-3.0, 0.4, -0.6],
    ],
    pairs: [[0, 1, 2, 3]],
    start: { x: LAY.x - 3, z: LAY.z - 9, yaw: 0, y: 0.15 },
    dest: dest('slab', 26, 37, 0, FACTORY.mezz.y, 10.5, 2.8, 'Lantai mezzanine (6 m)', 0),
    note: 'Empat insert angkat. Diletakkan masuk ke dalam rangka gedung: awas kolom dan balok.',
    look: 'slab',
  },
  {
    id: 'beams',
    name: 'Bundel balok baja WF',
    kg: 7400,
    size: [12, 0.9, 1.0],
    cg: [0.4, 0.45, 0],
    points: [
      [-3.5, 0.9, 0],
      [3.5, 0.9, 0],
    ],
    pairs: [[0, 1]],
    start: { x: LAY.x + 8, z: LAY.z - 9, yaw: 0, y: 0.15 },
    dest: dest('beams', 10, 22, 0, 0, 12.6, 1.6, 'Lantai gedung (dalam rangka)', 0),
    note: 'Panjang 12 m: gampang berputar, pakai tag line. Sling 2 kaki model choker.',
    look: 'beams',
  },
  {
    id: 'tank',
    name: 'Tangki proses 60 t',
    kg: 60000,
    size: [10, 3.8, 3.6],
    cg: [0, 1.9, 0],
    points: [
      [-3.0, 3.8, 0],
      [3.0, 3.8, 0],
    ],
    pairs: [[0, 1]],
    start: { x: LAY.x + 22, z: LAY.z + 2, yaw: 0, y: 0 },
    dest: dest('tank', 4, -6, 0, 0.6, 10.6, 4.0, 'Pondasi tangki', 0.6),
    note: 'Dua lug di atas. Perlu counterweight 26,7 t, outrigger penuh, dan radius pendek.',
    look: 'tank',
  },
  {
    id: 'bigtrafo',
    name: 'Trafo daya 150/20 kV 80 MVA (BEBAN MAKSIMAL)',
    kg: 100000,
    size: [4.6, 3.4, 3.0],
    cg: [0.15, 1.5, 0],
    points: [
      [-1.9, 3.3, 1.25],
      [1.9, 3.3, 1.25],
      [1.9, 3.3, -1.25],
      [-1.9, 3.3, -1.25],
    ],
    pairs: [[0, 1, 2, 3]],
    start: { x: -14 + 3.4, z: 2, yaw: Math.PI / 2, y: 0.25 },
    dest: dest('bigtrafo', -14 - 3.4, 2, Math.PI / 2, 0.4, 5.2, 3.4, 'Pondasi trafo utama', 0.4),
    note: 'Trafo gardu induk tanpa minyak (transport weight 100 t). Dengan hook block 7 sheave dan spreader berat 4 m total ±104 t: hanya boleh di radius ≤ 3,5 m (chart 106,6 t), CW 26,7 t, outrigger penuh. Posisikan crane di titik "lift plan".',
    look: 'bigtrafo',
  },
  {
    id: 'nacelle',
    name: 'Nacelle turbin angin 6 MW (BEBAN MAKSIMAL)',
    kg: 150000,
    size: [14, 4.2, 4.5],
    cg: [-0.6, 1.9, 0],
    points: [
      [-4.5, 4.2, 1.6],
      [4.5, 4.2, 1.6],
      [4.5, 4.2, -1.6],
      [-4.5, 4.2, -1.6],
    ],
    pairs: [[0, 1, 2, 3]],
    start: { x: -46, z: -42, yaw: 0, y: 0.3 },
    dest: { x: TOWER.x, z: TOWER.z, yaw: 0, y: TOWER.h, label: `Puncak menara (${TOWER.h.toString().replace('.', ',')} m)` },
    note: 'Nacelle 150 t ke atas menara 148,5 m. Pakai boom utama penuh + boom wind, hook block 1 600 t, spreader 9 m. Posisikan crane di titik "lift plan" dekat menara; radius ±32 m.',
    look: 'nacelle',
    only: 'zoomlion',
    mount: true,
  },
  ...[0, 1, 2].map(blade),
  {
    id: 'reactor',
    name: 'Reaktor hydrocracker 3 000 t (BEBAN MAKSIMAL)',
    kg: 3000000,
    size: [6.4, 42, 6.4], // standing: diameter × height × diameter
    cg: [0, 17, 0],
    points: [
      [-3.5, 39, 0],
      [3.5, 39, 0],
    ],
    pairs: [[0, 1]],
    // lying on the SPMT, top towards the crane's lift spot: foot (base centre on the axis) east
    start: { x: 64, z: -110, yaw: -Math.PI / 2, y: 6.0 },
    dest: dest('reactor', 0, -84, 0, 1.4, 9, 9, 'Pondasi reaktor R-101', 1.4),
    note: 'Reaktor 3 000 t datang rebah di atas SPMT. Pasang lifting beam di trunnion atas, hoist pelan: reaktor berdiri (upending) sementara kakinya ditahan tailing trolley yang bergeser mendekat. Setelah tegak, angkat penuh, swing ke pondasi. Hanya boom ganda yang kuat.',
    look: 'reactor',
    only: 'sany',
    mount: true,
    upend: true,
  },
  {
    id: 'column',
    name: 'Kolom distilasi 1 500 t',
    kg: 1500000,
    size: [5.2, 52, 5.2],
    cg: [0, 22, 0],
    points: [
      [-2.9, 49, 0],
      [2.9, 49, 0],
    ],
    pairs: [[0, 1]],
    start: { x: 66, z: -124, yaw: -Math.PI / 2, y: 5.4 },
    dest: dest('column', 22, -86, 0, 1.2, 8, 8, 'Pondasi kolom C-201', 1.2),
    note: 'Kolom 52 m, 1 500 t, rebah di SPMT. Upending dengan lifting beam 6 m, lalu set di pondasi. Bisa dengan boom tunggal (2 000 t) di radius pendek.',
    look: 'column',
    only: 'sany',
    mount: true,
    upend: true,
  },
];

/** Rotor blades on their stands west of the crane, root to the south: lifted level one at a time with a blade yoke and
 *  bolted to the hub at three o'clock (single-blade installation), the hub turned 120 deg between them. */
function blade(i: number): LoadDef {
  const L = 72;
  return {
    id: `blade${i + 1}`,
    name: `Bilah rotor ${i + 1}/3 (72 m)`,
    kg: 24000,
    size: [L, 3.4, 4.2],
    cg: [-12.5, 1.7, 0], // a third of the way out from the root
    points: [
      [-14.5, 3.4, 0],
      [-10.5, 3.4, 0],
    ],
    pairs: [[0, 1]],
    start: { x: -44 - 6 * i, z: -11 + L / 2, yaw: -Math.PI / 2, y: 1.0 },
    // nominal (nacelle facing the crane); the sim aims at the hub of the nacelle as it was really set
    dest: { x: TOWER.x + 9.6, z: TOWER.z + 1.8 + L / 2, yaw: -Math.PI / 2, y: TOWER.h + 2.55 - 1.7, label: 'Flange hub (jam 3)' },
    note: 'Bilah 72 m, 24 t, diangkat datar dengan blade yoke di titik beratnya. Pasang nacelle dulu. Di atas, masukkan akar bilah ke flange hub (toleransi 60 cm, 5°): tag line Z/X memutar bilah.',
    look: 'blade',
    only: 'zoomlion',
    bolt: true,
  };
}

/** Where the lift plan puts the crane for the main transformer (between its skids and its pad). */
export const PRESS_SPOT = { x: -14, z: 2, heading: 0 };
/** Where the lift plan puts the Zoomlion for the nacelle. */
export const TOWER_SPOT = { x: -30, z: -20, heading: 0 };
/** Where the crane starts: by the gate. */
export const START = { x: -30, z: -50, heading: Math.PI / 2 };
/** Clear strip south-west of the nacelle lift-plan spot, out through the west gate, where the wind boom is assembled on
 *  the ground in line with the boom (from the boom head of the retracted boom). */
export const JIB_LAYDOWN = { x: -30, z: -20, dx: -0.8, dz: -0.6, from: 17, len: 116, w: 6 };
export const START_ZL = { x: -30, z: -49, heading: 0 };
/** SANY: the refinery plot outside the south fence; the crawler walks in to the lift spot between the vessels and the
 *  foundations. */
export const START_SANY = { x: 0, z: -160, heading: 0 };
export const SANY_SPOT = { x: 0, z: -112, heading: 0 };

// ---------- rigging ----------
export interface RigItem {
  id: string;
  name: string;
  kind: 'bridle2' | 'bridle4' | 'spreader';
  legLen: number; // m (for a spreader: the top legs; the bottom legs hang straight)
  wll: number; // kg per leg
  span?: number; // spreader length
  spreaderWll?: number;
  kg: number; // mass of the whole set
}

export const RIGGING: RigItem[] = [
  { id: 's2-4-10', name: 'Sling baja 2 kaki · 4 m · 10 t/kaki', kind: 'bridle2', legLen: 4, wll: 10000, kg: 90 },
  { id: 's2-6-20', name: 'Sling baja 2 kaki · 6 m · 20 t/kaki', kind: 'bridle2', legLen: 6, wll: 20000, kg: 210 },
  { id: 's2-6-35', name: 'Sling baja 2 kaki · 6 m · 35 t/kaki', kind: 'bridle2', legLen: 6, wll: 35000, kg: 380 },
  { id: 's4-3-5', name: 'Sling rantai 4 kaki · 3 m · 5,3 t/kaki', kind: 'bridle4', legLen: 3, wll: 5300, kg: 120 },
  { id: 's4-4-11', name: 'Sling rantai 4 kaki · 4 m · 11,2 t/kaki', kind: 'bridle4', legLen: 4, wll: 11200, kg: 260 },
  { id: 's4-6-22', name: 'Sling rantai 4 kaki · 6 m · 22,4 t/kaki', kind: 'bridle4', legLen: 6, wll: 22400, kg: 640 },
  { id: 'sp4', name: 'Spreader bar 4 m (30 t) + sling 4 m', kind: 'spreader', legLen: 4, wll: 16000, span: 4, spreaderWll: 30000, kg: 620 },
  { id: 'sp6', name: 'Spreader bar 5,5 m (25 t) + sling 6 m', kind: 'spreader', legLen: 6, wll: 16000, span: 5.5, spreaderWll: 25000, kg: 900 },
  { id: 'sp9', name: 'Spreader bar 9 m (20 t) + sling 6 m', kind: 'spreader', legLen: 6, wll: 11200, span: 9, spreaderWll: 20000, kg: 1150 },
  { id: 'sp3h', name: 'Spreader berat 3 m (150 t) + sling 4 m', kind: 'spreader', legLen: 4, wll: 60000, span: 3, spreaderWll: 150000, kg: 2200 },
  { id: 'sp4h', name: 'Spreader berat 4 m (150 t) + sling 4,5 m', kind: 'spreader', legLen: 4.5, wll: 63000, span: 4, spreaderWll: 150000, kg: 2350 },
  { id: 'sp9h', name: 'Spreader nacelle 9 m (200 t) + sling 8 m', kind: 'spreader', legLen: 8, wll: 100000, span: 9, spreaderWll: 200000, kg: 6500 },
  { id: 'lbeam7', name: 'Lifting beam trunnion 7 m (5 000 t) + sling 10 m', kind: 'spreader', legLen: 10, wll: 2600000, span: 7, spreaderWll: 5000000, kg: 120000 },
  { id: 'lbeam6', name: 'Lifting beam trunnion 5,8 m (2 000 t) + sling 9 m', kind: 'spreader', legLen: 9, wll: 1100000, span: 5.8, spreaderWll: 2000000, kg: 70000 },
  { id: 'yoke', name: 'Blade yoke (penjepit bilah) 40 t + sling 4 m', kind: 'spreader', legLen: 4, wll: 25000, span: 4, spreaderWll: 40000, kg: 9000 },
];
