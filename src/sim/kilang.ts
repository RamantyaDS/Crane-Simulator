// "Misi Kilang" (?misi=kilang): the SANY SCC45000A double boom's whole critical-lift day on the refinery plot, for the
// 3 000 t reactor: crane mats on the soft fill (the crew lays the chosen kind), the 96 m double boom assembled on the
// ground and raised by the player, the walk onto the pad, the superlift counterweight, a tandem upending with a tailing
// crane (AI, limited speed) holding the foot, the wind window of the forecast, and the superlift tray that must hang to
// lift and must be set down again before the load comes off. Pure logic, stepped with the crane; the scene and the
// panel read `kl`. Soil, mats, wind limits and the tailing crane are estimates for a playable mission.
import { RULES, blockOf, detachRig, pads, radius, stabilityMargin, tipWorld, type Crane } from './crane';
import { sanyKg } from './chart';
import { toWorld } from './geom';
import { KILANG } from './map';
import { LOADS, START_SANY } from './site';
import { SPEC } from './spec';

export type KPhase = 'rencana' | 'pasang' | 'rakit' | 'naik' | 'jalan' | 'angkat' | 'selesai';

/** Allowable bearing of the refinery's compacted fill under a crawler (kPa). */
export const SOIL = 300;
/** Mats the crew can lay: how far they spread a track's load (the soil sees the pressure over this factor). */
export const MATS = [
  { id: 'none', name: 'Tanpa matras', note: 'langsung di tanah urug', spread: 1, hours: 0 },
  { id: 'kayu', name: 'Matras kayu 1 lapis', note: 'balok kayu keras 0,3 × 1,2 × 6 m', spread: 2.2, hours: 1 },
  { id: 'baja1', name: 'Matras baja 1 lapis', note: 'pelat baja 2,5 × 12 m', spread: 3.5, hours: 1.5 },
  { id: 'baja2', name: 'Matras baja 2 lapis bersilang', note: 'dua lapis pelat baja, lapis atas melintang', spread: 6, hours: 2.5 },
] as const;
export type MatId = (typeof MATS)[number]['id'];
/** Where the crew lays the mats: the assembly pad round the start, the walkway and the lift pad. */
export const MAT_ZONE = { x0: -14, x1: 20, z0: -176, z1: -90 };
/** Where the crane may stand on the lift pad (the player's lift plan picks one): the reactor's top trunnions lie at
 *  PICK, the foundation at the reactor's destination. */
export const SPOTS = [
  { name: 'A · dekat pondasi', x: -2, z: -100, heading: 0 },
  { name: 'B · tengah pad', x: 5, z: -104, heading: 0 },
  { name: 'C · dekat reaktor', x: 10, z: -110, heading: 0 },
];
export const PICK = { x: 25, z: -110 };
export const CW_OPTS = [1500, 2000, 3000];
/** The plan's limit for a critical lift: the hook load at most this share of the rated capacity. */
export const PLAN_PCT = 0.85;
/** Peak pressure under the most loaded track end with the reactor hanging (kPa, before the mats spread it). */
export const PEAK_KPA = 1600;
/** Hours the plan allows from the planned start for the upending and the set. */
export const LIFT_HOURS = 2;
export const spot = () => SPOTS[kl.plan.spot];
export const inMats = (x: number, z: number) => x > MAT_ZONE.x0 && x < MAT_ZONE.x1 && z > MAT_ZONE.z0 && z < MAT_ZONE.z1;

/** The boom lies on its cribbing, head about 2.4 m up, pointing south from the start. */
export const boomLie = () => -Math.asin((SPEC.pin.y - 2.4) / (SPEC.boomMax + SPEC.headLen));
const WORK_MIN = (35 * Math.PI) / 180;
export const RAISE_DEG = 70;
/** Wind limits (m/s at the boom head): raising the boom, the lift plan, and where the load goes out of control. */
export const RAISE_LIMIT = 9;
export const LIFT_LIMIT = 9.8;
export const LOSS_LIMIT = 12.3;
/** Mission clock: hours of the day; this many game seconds per real second outside the crew's timed jobs. */
const CLOCK_K = 20;
export const START_HOUR = 7;
const RAKIT_S = 60; // the boom assembly shown in a minute: 3 hours of the crew's work
const RAKIT_H = 3;
const MAT_S = 40;

/** The day's forecast: a calm morning, the sea breeze gusting from late morning into the early afternoon. */
export function windAt(h: number) {
  const bump = (c: number, w: number) => {
    const d = Math.abs(h - c) / w;
    return d >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * d);
  };
  return 3.2 + 9.8 * bump(12.2, 1.9) + 1.5 * bump(15.5, 1.2) + 0.6 * Math.sin(h * 5.3);
}

/** The tailing crane (a 2 000 t crawler, AI): stands north of the lying reactor and holds its foot while it is upended. */
export const TAIL = { x: 45, z: -93, boom: 44, pinY: 4.5, pinZ: 2.5, kg: 2000000, v: 0.5 };
export const TAIL_WARN = 3;
export const TAIL_FAIL = 7;

export interface Radio {
  t: number;
  from: string;
  text: string;
}
export interface Kilang {
  phase: KPhase;
  clock: number; // hour of the day
  mat: MatId | null;
  matT: number; // crew laying the mats 0..1
  boomT: number; // boom assembled 0..1
  trayH: number; // superlift tray: 0 resting on its blocks, 1 hanging free
  trayCmd: number;
  tail: { x: number; z: number; y: number; on: boolean; released: number; deg: number; kg: number; over: number };
  windOver: number; // s with the load hanging in wind over the limit
  backWarn: number;
  maxTail: number;
  maxPct: number; // RCL peak during the lift
  windEvents: number;
  backAlarms: number;
  plan: { mat: MatId; spot: number; cw: number; hour: number; faults: number };
  liftAt: number; // clock when the reactor first left its lying position (0 = not yet)
  liftCw: number;
  sinkMsg: boolean;
  radio: Radio[];
  said: Set<string>;
  start: number;
  end: number;
  coll0: number;
  lock0: number;
}

export const kl: Kilang = {
  phase: 'rencana',
  clock: START_HOUR,
  mat: null,
  matT: 0,
  boomT: 0,
  trayH: 0,
  trayCmd: 0,
  tail: { x: 0, z: 0, y: 0, on: true, released: 0, deg: 0, kg: 0, over: 0 },
  windOver: 0,
  backWarn: 0,
  maxTail: 0,
  maxPct: 0,
  windEvents: 0,
  backAlarms: 0,
  plan: { mat: 'kayu', spot: 0, cw: 1500, hour: 9, faults: 0 },
  liftAt: 0,
  liftCw: 0,
  sinkMsg: false,
  radio: [],
  said: new Set(),
  start: 0,
  end: 0,
  coll0: 0,
  lock0: 0,
};

/** The mission's job is the reactor alone: the column stays out of the site tables (before the crane is created). */
export function applyKilang() {
  for (let i = LOADS.length - 1; i >= 0; i--) if (LOADS[i].only === 'sany' && LOADS[i].id !== 'reactor') LOADS.splice(i, 1);
}
if (KILANG) applyKilang();

const reactor = (c: Crane) => c.loads.find((l) => l.def.id === 'reactor')!;

export function radio(c: Crane, from: string, text: string, key?: string) {
  if (key) {
    if (kl.said.has(key)) return;
    kl.said.add(key);
  }
  kl.radio.push({ t: c.time, from, text });
  if (kl.radio.length > 8) kl.radio.shift();
  c.msg = `${from}: ${text}`;
}

const fmtH = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}.${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
export const clockText = () => fmtH(kl.clock);
const t1 = (n: number) => n.toFixed(1).replace('.', ',');

/** Where the tailing crane's hook holds the foot (the tailing frame on top of the foot end). */
function footLug(c: Crane) {
  const L = reactor(c);
  const r = L.def.size[0] / 2 + 0.8;
  const a = ((L.up ?? 1) * Math.PI) / 2;
  // on top of the lying foot; turning onto the side towards the tailing crane as it stands up
  const dx = TAIL.x - L.x;
  const dz = TAIL.z - L.z;
  const d = Math.hypot(dx, dz) || 1;
  return { x: L.x + (dx / d) * r * Math.sin(a), y: L.y + r * Math.cos(a), z: L.z + (dz / d) * r * Math.sin(a) };
}

/** Tailing crane boom head height for a head at this radius from its slewing centre. */
export function tailHeadY(x: number, z: number) {
  const r = Math.hypot(x - TAIL.x, z - TAIL.z);
  const a = Math.acos(Math.min(0.99, Math.max(0.1, (r - TAIL.pinZ) / TAIL.boom)));
  return TAIL.pinY + TAIL.boom * Math.sin(a);
}

export function initKilang(c: Crane) {
  Object.assign(kl, {
    phase: 'rencana',
    plan: { mat: 'kayu', spot: 0, cw: 1500, hour: 9, faults: 0 },
    liftAt: 0,
    liftCw: 0,
    clock: START_HOUR,
    mat: null,
    matT: 0,
    boomT: 0,
    trayH: 0,
    trayCmd: 0,
    windOver: 0,
    backWarn: 0,
    maxTail: 0,
    maxPct: 0,
    windEvents: 0,
    backAlarms: 0,
    sinkMsg: false,
    radio: [],
    said: new Set(),
    start: c.time,
    end: 0,
    coll0: c.collisions,
    lock0: c.lockouts,
  });
  const f = footLug(c);
  kl.tail = { x: f.x, z: f.z, y: f.y, on: true, released: 0, deg: 0, kg: 0, over: 0 };
  // the crane at the assembly pad, facing the lift pad, the boom to be built on the ground behind it (south)
  SPEC.angleMin = boomLie();
  SPEC.counterweights = [0, ...CW_OPTS];
  Object.assign(c, { x: START_SANY.x, z: START_SANY.z, heading: START_SANY.heading, slew: Math.PI, angle: boomLie(), cw: 0, cwTarget: 0, cwT: 0, swingLock: false, sink: [0, 0, 0, 0] });
  c.drum = c.length + SPEC.headLen + 2 + 2.2 * c.parts;
  const t = tipWorld(c);
  c.hook = { x: t.x, y: 0.4, z: t.z, vx: 0, vy: 0, vz: 0 };
  c.windSet = c.wind = windAt(kl.clock);
  RULES.assist = true;
  RULES.tray = () => kl.trayH;
  RULES.counterweight = (cc) => {
    if (kl.phase !== 'angkat') return 'Counterweight superlift dimuat di titik angkat sesuai lift plan: selesaikan boom dan jalan ke pad dulu.';
    if (kl.trayH > 0) return 'Turunkan tray superlift ke bloknya dulu sebelum menambah/mengurangi counterweight.';
    if (Math.hypot(cc.x - spot().x, cc.z - spot().z) > 2) return 'Counterweight dimuat di titik angkat.';
    return null;
  };
  RULES.rig = () => (kl.phase !== 'angkat' ? 'Rigging reaktor setelah crane berdiri di titik angkat.' : null);
  RULES.block = (cc, what) => {
    if (kl.phase === 'rencana' || kl.phase === 'pasang' || kl.phase === 'rakit') {
      if (what === 'luffUp') return kl.phase === 'rakit' ? 'Boom masih dirakit kru: tunggu selesai.' : 'Matras dan boom belum siap.';
      if (what === 'swing') return 'Boom masih rebah di cribbing: jangan swing.';
    }
    if (kl.phase === 'naik' && what === 'swing') return 'Naikkan boom dulu sebelum swing.';
    if (kl.phase === 'naik' && what === 'luffUp' && cc.wind > RAISE_LIMIT) return `Angin ${t1(cc.wind)} m/s di atas batas menaikkan boom ${RAISE_LIMIT} m/s: tunggu reda.`;
    const L = reactor(cc);
    const busy = cc.attached >= 0 && (L.state === 'air' || ((L.up ?? 1) > 0 && (L.up ?? 1) < 1));
    if (busy && (what === 'hoistUp' || what === 'swing') && cc.wind > LIFT_LIMIT) return `Angin ${t1(cc.wind)} m/s melebihi batas lift plan ${t1(LIFT_LIMIT)} m/s: tahan, hanya boleh turun.`;
    return null;
  };
  radio(c, 'Lift supervisor', 'Selamat pagi. Sebelum kerja, susun lift plan: matras, titik berdiri crane, ballast superlift, dan jam angkat. Periksa hitungannya, lalu tanda tangani.');
}

/** Pressure the soil sees under the most loaded track end, and what the soil there allows. */
export function groundCheck(c: Crane) {
  let worst = { soil: 0, cap: SOIL, i: 0 };
  pads(c).forEach(([x, z], i) => {
    const [wx, wz] = toWorld(c.x, c.z, c.heading, x, z);
    const spread = kl.mat && kl.matT >= 1 && inMats(wx, wz) ? MATS.find((m) => m.id === kl.mat)!.spread : 1;
    const soil = c.padKpa[i] / spread;
    if (soil / SOIL > worst.soil / worst.cap) worst = { soil, cap: SOIL, i };
  });
  return worst;
}

function chooseMat(c: Crane, id: MatId) {
  const m = MATS.find((x) => x.id === id)!;
  kl.mat = id;
  kl.phase = id === 'none' ? 'rakit' : 'pasang';
  kl.matT = id === 'none' ? 1 : 0;
  radio(c, 'Lift supervisor', id === 'none' ? 'Tanpa matras, langsung rakit boom. Semoga tanahnya kuat.' : `${m.name} dipesan. Kru dan forklift mulai memasang (±${t1(m.hours)} jam).`);
}

/** Let the crew's timed job (mats, boom assembly) finish now; the clock jumps by what is left. */
export function skipCrew(c: Crane) {
  if (kl.phase === 'pasang') {
    kl.clock += (1 - kl.matT) * MATS.find((m) => m.id === kl.mat)!.hours;
    kl.matT = 1;
  } else if (kl.phase === 'rakit') {
    kl.clock += (1 - kl.boomT) * RAKIT_H;
    kl.boomT = 1;
  }
  c.windSet = windAt(kl.clock);
}

/** Wait for the wind: the clock runs on until the forecast is back under the lift plan's limit (not with a load on). */
export function waitWind(c: Crane) {
  const L = reactor(c);
  if (c.attached >= 0 && (L.state === 'air' || (L.up ?? 0) > 0)) return radio(c, 'Lift supervisor', 'Tidak bisa menunggu dengan beban di hook: turunkan dulu atau selesaikan.');
  const limit = kl.phase === 'naik' ? RAISE_LIMIT : LIFT_LIMIT;
  const h0 = kl.clock;
  while (windAt(kl.clock) > limit - 1.2 && kl.clock < h0 + 8) kl.clock += 0.05;
  if (kl.phase === 'angkat' && kl.clock < kl.plan.hour) kl.clock = kl.plan.hour;
  c.windSet = c.wind = windAt(kl.clock);
  radio(c, 'Lift supervisor', `Menunggu angin reda: sekarang ${fmtH(kl.clock)}, angin ${t1(c.wind)} m/s.`);
}

/** Superlift tray: hang it free (its whole weight then acts) or set it on its blocks. */
export function toggleTray(c: Crane) {
  if (kl.trayCmd > 0 || (kl.trayH >= 1 && kl.trayCmd === 0)) {
    kl.trayCmd = -1;
    return radio(c, 'Operator', 'Tray superlift diturunkan ke blok.');
  }
  if (c.cw < 1 || c.cwTarget !== c.cw) return radio(c, 'Lift supervisor', 'Tray masih kosong: muat counterweight superlift dulu.');
  if (stabilityMargin(c, 1).ratio < 1.05)
    return radio(
      c,
      'Lift supervisor',
      c.cw > 2000
        ? `JANGAN! Ballast ${c.cw.toLocaleString('id-ID')} t terlalu berat: beban yang dibutuhkan untuk menggantung tray lebih dari kapasitas tanpa superlift.`
        : 'JANGAN! Beban di hook belum cukup: tray digantung sekarang membuat crane terjungkal ke belakang. Hoist sampai sling menegang (±1 500 t) dulu.',
    );
  kl.trayCmd = 1;
  radio(c, 'Operator', 'Tray superlift diangkat dari blok.');
}

export function stepKilang(c: Crane, dt: number) {
  if (kl.phase === 'selesai' || c.failed) return;
  const L = reactor(c);
  // clock and wind
  const crewRate = kl.phase === 'pasang' && kl.mat ? (MATS.find((m) => m.id === kl.mat)!.hours * 3600) / MAT_S : kl.phase === 'rakit' ? (RAKIT_H * 3600) / RAKIT_S : CLOCK_K;
  kl.clock += (dt * crewRate) / 3600;
  c.windSet = windAt(kl.clock);

  // the hook block stays parked on the ground under the head while the boom is built and raised (rope paid out)
  if (kl.phase === 'pasang' || kl.phase === 'rakit' || kl.phase === 'naik' || kl.phase === 'rencana') {
    // (the crew keeps it under the head as the boom comes up, it is not dragged)
    const tip = tipWorld(c);
    c.drum = Math.max(c.drum, c.length + SPEC.headLen + 2 + (tip.y + 1) * c.parts);
    Object.assign(c.hook, { x: tip.x, z: tip.z, y: Math.min(c.hook.y, 0.4), vx: 0, vy: 0, vz: 0 });
  }

  // crew jobs
  if (kl.phase === 'pasang') {
    kl.matT = Math.min(1, kl.matT + dt / MAT_S);
    if (kl.matT >= 1) {
      kl.phase = 'rakit';
      radio(c, 'Kru matras', 'Matras terpasang di pad rakit, jalur, dan pad angkat. Kru boom mulai merakit seksi lattice.');
    }
  } else if (kl.phase === 'rakit') {
    kl.boomT = Math.min(1, kl.boomT + dt / RAKIT_S);
    if (kl.boomT >= 1) {
      kl.phase = 'naik';
      radio(c, 'Kru boom', `Boom ganda 96 m terpasang, pin dan pendant dicek. Mode crane, naikkan boom (W) sampai ${RAISE_DEG}°. Batas angin ${RAISE_LIMIT} m/s.`);
    }
  } else if (kl.phase === 'naik') {
    if (c.angle >= (RAISE_DEG * Math.PI) / 180) {
      SPEC.angleMin = WORK_MIN;
      kl.phase = 'jalan';
      radio(c, 'Lift supervisor', 'Boom berdiri. Hoist hook block dari tanah (R), lalu mode jalan: crawler pelan di atas matras ke lingkaran LIFT PLAN di utara.');
    }
  } else if (kl.phase === 'jalan') {
    if (Math.hypot(c.x - spot().x, c.z - spot().z) < 1.5 && Math.abs(c.v) < 0.05) {
      kl.phase = 'angkat';
      kl.lock0 = c.lockouts;
      radio(c, 'Lift supervisor', `Di titik angkat. Lift plan: ballast superlift ${kl.plan.cw.toLocaleString('id-ID')} t (boom lurus di depan), mulai angkat jam ${fmtH(kl.plan.hour)}. Lalu hook di atas trunnion reaktor: rigger memasang lifting beam.`);
    }
  } else if (kl.phase === 'angkat') {
    kl.maxPct = Math.max(kl.maxPct, Math.min(2, c.pct));
    if (!kl.liftAt && c.attached >= 0 && (L.up ?? 1) > 0.01) {
      kl.liftAt = kl.clock;
      kl.liftCw = c.cw;
      const late = kl.clock > kl.plan.hour + LIFT_HOURS;
      if (c.cw !== kl.plan.cw || late || kl.clock < kl.plan.hour - 0.25)
        radio(c, 'Lift supervisor', `Catatan: menyimpang dari lift plan (${c.cw !== kl.plan.cw ? `ballast ${c.cw.toLocaleString('id-ID')} t, rencana ${kl.plan.cw.toLocaleString('id-ID')} t` : late ? 'terlambat dari jadwal' : 'mulai sebelum jadwal'}).`);
    }
    // slack: the riggers take the lifting beam off (with the tray still hanging the crane has gone over by then)
    if (L.placed && c.attached >= 0 && c.take < 0.03 && kl.trayH === 0) {
      detachRig(c);
      radio(c, 'Rigger', 'Sling kendur, lifting beam dilepas dari trunnion.');
    }
    if (L.placed && kl.trayH === 0 && c.attached < 0) {
      kl.phase = 'selesai';
      kl.end = c.time;
      radio(c, 'Lift supervisor', 'Reaktor R-101 berdiri di pondasinya. Kerja bagus, semua aman!');
      return;
    }
  }

  // ground under the tracks: sinking where the soil sees more than it allows (the boom lies on its cribbing while the
  // mats go down)
  const g = groundCheck(c);
  if (g.soil > g.cap && kl.phase !== 'rencana' && kl.phase !== 'pasang') {
    const i = g.i;
    c.sink[i] = Math.min(1.2, c.sink[i] + 0.03 * (g.soil / g.cap - 1) * dt);
    if (!kl.sinkMsg && c.sink[i] > 0.03) {
      kl.sinkMsg = true;
      radio(c, 'Rigger', `Ujung track amblas! Tanah menerima ${Math.round(g.soil)} kPa, kuatnya ${g.cap} kPa.`);
    }
  }
  const level = Math.hypot(Math.tan(c.pitch), Math.tan(c.roll)) * 100;
  if (level > 2.5) {
    c.failed = 'ground';
    c.events.push('tipover');
    c.msg = `Crawler amblas ${t1(Math.max(...c.sink))} m, crane miring ${t1(level)}%: pekerjaan dihentikan. Matras kurang kuat untuk beban ini.`;
    return;
  }

  // superlift tray
  if (kl.trayCmd !== 0) {
    kl.trayH = Math.min(1, Math.max(0, kl.trayH + (kl.trayCmd * dt) / 10));
    if (kl.trayH === 0 || kl.trayH === 1) {
      if (kl.trayH === 1) radio(c, 'Operator', 'Tray superlift menggantung bebas: kapasitas penuh.');
      else radio(c, 'Operator', 'Tray superlift duduk di blok.');
      kl.trayCmd = 0;
    }
  }
  if (kl.trayH > 0) {
    const m = stabilityMargin(c);
    kl.backWarn = Math.max(0, kl.backWarn - dt);
    if (m.back && m.ratio < 1.25 && kl.backWarn === 0) {
      kl.backWarn = 6;
      kl.backAlarms++;
      c.events.push('rclLock');
      radio(c, 'RCL', `ALARM STABILITAS MUNDUR ${Math.round(m.ratio * 100)}%: turunkan tray superlift (K) sebelum beban berkurang lagi!`);
    }
  }

  // wind with a load on
  const busy = c.attached >= 0 && (L.state === 'air' || ((L.up ?? 1) > 0 && (L.up ?? 1) < 1));
  if (busy && c.wind > LIFT_LIMIT) {
    if (kl.windOver === 0) {
      kl.windEvents++;
      radio(c, 'Lift supervisor', `Angin ${t1(c.wind)} m/s di atas batas ${t1(LIFT_LIMIT)}! Tahan posisi, siap turunkan.`);
    }
    kl.windOver += dt;
    if (c.wind > LOSS_LIMIT && L.state === 'air') {
      c.failed = 'wind';
      c.msg = `Angin ${t1(c.wind)} m/s mendorong reaktor 42 m seperti layar: beban lepas kendali. Cek prakiraan dan tunggu jendela angin.`;
      return;
    }
  } else kl.windOver = 0;

  stepTail(c, dt);
}

function stepTail(c: Crane, dt: number) {
  const L = reactor(c);
  const T = kl.tail;
  const f = footLug(c);
  const up = L.up ?? 1;
  if (T.on) {
    // the AI follows the foot at its own pace (slew and luff together), its hook height with it
    const dx = f.x - T.x;
    const dz = f.z - T.z;
    const d = Math.hypot(dx, dz);
    const step = Math.min(d, TAIL.v * dt);
    if (d > 1e-6) {
      T.x += (dx / d) * step;
      T.z += (dz / d) * step;
    }
    T.y = f.y;
    const lag = Math.hypot(f.x - T.x, f.z - T.z);
    const rope = Math.max(3, tailHeadY(T.x, T.z) - f.y);
    T.deg = (Math.atan(lag / rope) * 180) / Math.PI;
    T.kg = c.attached >= 0 && up > 0 && up < 1 ? Math.max(0, (1 - c.take) * L.def.kg) : 0;
    if (T.kg > 0) kl.maxTail = Math.max(kl.maxTail, T.deg);
    if (T.deg > TAIL_WARN && T.kg > 0) radio(c, 'Operator tailing', `Tali tailing miring ${t1(T.deg)}°! Hoist pelan, kaki tidak terkejar.`, `tw${Math.floor(c.time / 8)}`);
    T.over = T.deg > TAIL_FAIL && T.kg > 0 ? T.over + dt : 0;
    if (T.over > 1) {
      c.failed = 'tail';
      L.state = 'fallen';
      c.attached = -1;
      c.events.push('crash');
      c.msg = `Tali tailing miring ${t1(T.deg)}°: tarikan samping melampaui batas, tailing crane kehilangan kaki reaktor. Menjelang tegak kaki bergerak cepat: hoist pelan (V = presisi).`;
      return;
    }
    if (T.kg > TAIL.kg) {
      c.failed = 'tail';
      c.msg = 'Tailing crane kelebihan beban.';
      return;
    }
    // standing: the tailing crane slacks off and the riggers take the tailing frame off
    if (up >= 1) {
      T.released += dt;
      if (T.released > 0.1 && T.released - dt <= 0.1) radio(c, 'Operator tailing', 'Reaktor tegak. Tailing slack, rigger melepas tailing frame… tunggu aba-aba.');
      if (T.released >= 8) {
        T.on = false;
        radio(c, 'Operator tailing', 'Tailing frame lepas, tailing crane menjauh. Silakan angkat penuh: tray superlift harus menggantung.');
      }
    }
    if (L.state === 'air') {
      c.failed = 'tail';
      c.msg = 'Reaktor terangkat penuh saat tailing frame belum dilepas: kaki terseret, tailing crane tertarik. Tunggu aba-aba operator tailing.';
      return;
    }
  } else {
    // released: the head swings away east, clear of the reactor's swing
    const px = TAIL.x + 12;
    const pz = TAIL.z - 22;
    const dx = px - T.x;
    const dz = pz - T.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.01) {
      T.x += (dx / d) * Math.min(d, TAIL.v * dt);
      T.z += (dz / d) * Math.min(d, TAIL.v * dt);
    }
    T.y = Math.min(tailHeadY(T.x, T.z) - 4, T.y + dt * 2);
    T.kg = 0;
    T.deg = 0;
  }
}

/** Points and stars. */
export function score(c: Crane) {
  const coll = c.collisions - kl.coll0;
  let pts = 1000;
  pts -= coll * 60 + kl.windEvents * 80 + kl.backAlarms * 100 + Math.max(0, kl.maxTail - TAIL_WARN) * 40 + (c.lockouts - kl.lock0) * 15;
  pts -= Math.max(0, kl.maxPct - 0.9) * 600;
  pts -= kl.plan.faults * 100 + planDeviations().length * 70;
  const L = reactor(c);
  pts -= L.damage * 5;
  pts = Math.max(0, Math.round(pts));
  const stars = pts >= 850 ? 3 : pts >= 600 ? 2 : 1;
  return { pts, stars, coll };
}

/** What the execution did differently from the signed plan. */
export function planDeviations() {
  const d: string[] = [];
  if (!kl.liftAt) return d;
  if (kl.liftCw !== kl.plan.cw) d.push(`ballast ${kl.liftCw.toLocaleString('id-ID')} t (rencana ${kl.plan.cw.toLocaleString('id-ID')} t)`);
  if (kl.liftAt < kl.plan.hour - 0.25) d.push(`mulai angkat ${fmtH(kl.liftAt)}, sebelum jadwal ${fmtH(kl.plan.hour)}`);
  if (kl.liftAt > kl.plan.hour + LIFT_HOURS) d.push(`mulai angkat ${fmtH(kl.liftAt)}, terlambat dari jadwal ${fmtH(kl.plan.hour)}`);
  return d;
}

export interface PlanAt {
  r: number; // radius (m)
  cap: number; // rated capacity with the tray hanging (kg)
  lmin: number; // hook load from which the tray may hang (kg)
  lmax: number; // most the RCL allows with the tray on its blocks (kg)
}

/** The crane put (for a moment) at the plan's spot with its ballast, the boom over a point: the RCL rating there and
 *  the superlift tray's window, from the same stability and chart the crane runs on. */
function probe(c: Crane, s: (typeof SPOTS)[number], cw: number, px: number, pz: number): PlanAt {
  const keep = { x: c.x, z: c.z, heading: c.heading, slew: c.slew, angle: c.angle, cw: c.cw, cwTarget: c.cwTarget, cwT: c.cwT, hookKg: c.hookKg, hook: { ...c.hook }, pitch: c.pitch, roll: c.roll };
  Object.assign(c, { x: s.x, z: s.z, heading: s.heading, cw, cwTarget: cw, cwT: 1, pitch: 0, roll: 0 });
  c.slew = Math.atan2(px - s.x, pz - s.z) - s.heading;
  const r = Math.hypot(px - s.x, pz - s.z);
  let lo = 0.2;
  let hi = 1.5;
  for (let i = 0; i < 40; i++) {
    c.angle = (lo + hi) / 2;
    if (radius(c) > r) lo = c.angle;
    else hi = c.angle;
  }
  const tip = tipWorld(c);
  c.hook = { x: tip.x, y: 12, z: tip.z, vx: 0, vy: 0, vz: 0 };
  const at = (kg: number, hang: number) => {
    c.hookKg = kg;
    return stabilityMargin(c, hang);
  };
  // first hook load (kg) where test(kg) holds, test turning true once as the load grows
  const first = (test: (kg: number) => boolean) => {
    let a = 0;
    let b = 2e7;
    for (let i = 0; i < 40; i++) {
      const m = (a + b) / 2;
      if (test(m)) b = m;
      else a = m;
    }
    return b;
  };
  const tips = (hang: number) => first((kg) => { const m = at(kg, hang); return !m.back && m.ratio < 1; });
  const out = {
    r,
    cap: Math.min(sanyKg(cw, r), 0.8 * tips(1)),
    lmin: first((kg) => { const m = at(kg, 1); return !m.back || m.ratio >= 1.05; }),
    lmax: Math.min(sanyKg(0, r), 0.8 * tips(0)),
  };
  Object.assign(c, keep);
  return out;
}

export interface PlanCheck {
  label: string;
  text: string;
  ok: boolean;
}
let memo = { key: '', v: { pick: null as unknown as PlanAt, set: null as unknown as PlanAt } };

/** The plan's figures at the pick (the lying top trunnions) and at the set (the foundation). */
export function planFigures(c: Crane) {
  const key = `${kl.plan.spot}/${kl.plan.cw}`;
  if (memo.key !== key) {
    const s = spot();
    const d = c.loads.find((l) => l.def.id === 'reactor')!.def.dest;
    memo = { key, v: { pick: probe(c, s, kl.plan.cw, PICK.x, PICK.z), set: probe(c, s, kl.plan.cw, d.x, d.z) } };
  }
  return memo.v;
}

/** Hook load of the lift: the reactor, its lifting beam and the hook block. */
export const liftKg = (c: Crane) => reactor(c).def.kg + blockOf(c).mass;

/** The plan readiness hour: mats, the boom assembly, raising, walking and ballasting. */
export const readyHour = () => START_HOUR + MATS.find((m) => m.id === kl.plan.mat)!.hours + RAKIT_H + 1.5;

export function planChecks(c: Crane): PlanCheck[] {
  const p = kl.plan;
  const mat = MATS.find((m) => m.id === p.mat)!;
  const { pick, set } = planFigures(c);
  const kg = liftKg(c);
  const worst = Math.max(kg / pick.cap, kg / set.cap);
  const kPa = PEAK_KPA / mat.spread;
  const trayOk = (a: PlanAt) => a.lmin + 100000 <= a.lmax;
  let wmax = 0;
  for (let h = p.hour; h <= p.hour + LIFT_HOURS; h += 0.1) wmax = Math.max(wmax, windAt(h));
  const ready = readyHour();
  return [
    { label: 'Tanah', ok: kPa <= SOIL, text: `±${Math.round(kPa)} kPa di bawah matras (kuat ${SOIL} kPa)` },
    {
      label: 'Kapasitas',
      ok: worst <= PLAN_PCT,
      text: `R ambil ${t1(pick.r)} m (${Math.round((kg / pick.cap) * 100)}%) · R set ${t1(set.r)} m (${Math.round((kg / set.cap) * 100)}%) · batas ${Math.round(PLAN_PCT * 100)}%`,
    },
    {
      label: 'Tray superlift',
      ok: trayOk(pick) && trayOk(set),
      text: trayOk(pick) && trayOk(set)
        ? `digantung pada beban hook ${t(pick.lmin)}–${t(pick.lmax)} t (ambil) dan ${t(set.lmin)}–${t(set.lmax)} t (set)`
        : `tidak ada jendela: tray baru aman digantung pada ${t(Math.max(pick.lmin, set.lmin))} t, padahal tanpa tray RCL maks ${t(Math.min(pick.lmax, set.lmax))} t`,
    },
    { label: 'Jadwal', ok: p.hour >= ready, text: `persiapan selesai paling cepat ±${fmtH(ready)}` },
    { label: 'Angin', ok: wmax <= LIFT_LIMIT, text: `prakiraan maks ${t1(wmax)} m/s jam ${fmtH(p.hour)}–${fmtH(p.hour + LIFT_HOURS)} (batas ${t1(LIFT_LIMIT)})` },
  ];
}
const t = (kg: number) => Math.round(kg / 1000).toLocaleString('id-ID');

/** Sign the lift plan: the crew starts on the mats it calls for. Red items are signed at the player's own risk. */
export function signPlan(c: Crane) {
  if (kl.phase !== 'rencana') return;
  const bad = planChecks(c).filter((x) => !x.ok);
  kl.plan.faults = bad.length;
  chooseMat(c, kl.plan.mat);
  if (bad.length) radio(c, 'HSE', `Lift plan ditandatangani dengan ${bad.length} catatan merah (${bad.map((x) => x.label.toLowerCase()).join(', ')}). Risiko tanggung sendiri.`);
}
