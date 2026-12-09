// The escorted drive and the job at the flyover: escort vehicles that lead and follow along the route, the escort's
// radio, the convoy rules (speed, gap, lane, busway), the counterweight trucks, the KRL trains on the two tracks and the
// score. Pure logic, stepped with the crane; the scene draws the vehicles from `cv`.
import { EMBED, type Solid } from '../embed';
import { CITY_DATA, KRL_CLEAR, SWING_ANGLE, TRACKS, WORK_SPOT, routeLengths } from './city';
import { RULES, boomPoints, craneHits, tipWorld, type Crane } from './crane';
import { SPEC } from './spec';

export type Phase = 'konvoi' | 'tiba' | 'setup' | 'angkat' | 'selesai';
export type CarKind = 'patwal' | 'pilot' | 'rear' | 'cw';
export interface Car {
  kind: CarKind;
  gap: number; // wanted distance ahead (+) or behind (−) the crane along the route
  lane: number; // lateral offset, + to the right
  s: number;
  v: number;
  x: number;
  z: number;
  heading: number;
  hx: number;
  hz: number;
  park: { x: number; z: number; heading: number } | null;
  beacon: boolean;
}
export interface Train {
  id: number;
  track: number;
  dir: 1 | -1; // +1 west → east
  head: number; // arc length of the leading end along the track
  v: number;
  cars: number;
}
export interface Radio {
  t: number;
  from: string;
  text: string;
}

export const SPEED_LIMIT = 25 / 3.6; // the escort's convoy speed
const CAR_LEN = 20; // KRL car
const TRAIN_EVERY = 140; // s between trains (compressed: the real headway is ~10 min)

export interface Convoy {
  phase: Phase;
  s: number; // crane progress along the route
  cars: Car[];
  trains: Train[];
  nextTrain: number;
  gate: boolean; // level crossing barriers down
  warnAt: number; // a train is near: time it reaches the span
  radio: Radio[];
  said: Set<string>;
  // score
  speeding: number;
  close: number;
  offRoute: number;
  busway: number;
  krl: number;
  trailersIn: boolean; // the girder trailers have driven in behind the crane
  swingDir: number; // the lift plan's swing sector from the trailers to the span: +1 left, −1 right (0 unknown)
  coll0: number;
  lock0: number; // lockouts before the lifts (the RCL locks out on tyres while driving: not a fault)
  start: number;
  end: number;
  cooldown: Record<string, number>;
}

let S: number[] = [];
let route: [number, number][] = [];
let widths: number[] = [];
let busways: [number, number][][] = [];
let callouts: { s: number; key: string; from: string; text: string }[] = [];
let trackLen: number[][] = [];

export const cv: Convoy = {
  phase: 'konvoi',
  s: 0,
  cars: [],
  trains: [],
  nextTrain: 60,
  gate: false,
  warnAt: -1,
  radio: [],
  said: new Set(),
  speeding: 0,
  close: 0,
  offRoute: 0,
  busway: 0,
  krl: 0,
  trailersIn: false,
  swingDir: 0,
  coll0: 0,
  lock0: 0,
  start: 0,
  end: 0,
  cooldown: {},
};

/** Point and direction on the route at arc length s. */
export function routeAt(s: number) {
  s = Math.max(0, Math.min(S[S.length - 1], s));
  let i = 1;
  while (i < S.length - 1 && S[i] < s) i++;
  const [ax, az] = route[i - 1];
  const [bx, bz] = route[i];
  const L = S[i] - S[i - 1] || 1;
  const t = (s - S[i - 1]) / L;
  const dx = (bx - ax) / L;
  const dz = (bz - az) / L;
  return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx, dz, w: widths[i], heading: Math.atan2(dx, dz) };
}
export const routeLength = () => S[S.length - 1];

/** Arc length of the route point nearest (x, z), searched near `hint`. */
function project(x: number, z: number, hint: number) {
  let best = hint;
  let bd = Infinity;
  for (let i = 1; i < route.length; i++) {
    if (Math.abs(S[i] - hint) > 160 && Math.abs(S[i - 1] - hint) > 160) continue;
    const [ax, az] = route[i - 1];
    const [bx, bz] = route[i];
    const dx = bx - ax;
    const dz = bz - az;
    const L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (d < bd) (bd = d), (best = S[i - 1] + t * (S[i] - S[i - 1]));
  }
  return { s: best, d: bd };
}

function segDist(px: number, pz: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / L2));
  return Math.hypot(a[0] + dx * t - px, a[1] + dz * t - pz);
}

/** Track centre line point at arc length s (and its direction). */
function trackAt(k: number, s: number) {
  const t = TRACKS[k];
  const L = trackLen[k];
  s = Math.max(0, Math.min(L[L.length - 1], s));
  let i = 1;
  while (i < L.length - 1 && L[i] < s) i++;
  const f = (s - L[i - 1]) / (L[i] - L[i - 1] || 1);
  const dx = (t[i][0] - t[i - 1][0]) / (L[i] - L[i - 1] || 1);
  const dz = (t[i][1] - t[i - 1][1]) / (L[i] - L[i - 1] || 1);
  return { x: t[i - 1][0] + (t[i][0] - t[i - 1][0]) * f, z: t[i - 1][1] + (t[i][1] - t[i - 1][1]) * f, dx, dz };
}
export { trackAt };
/** Arc length along track k of the flyover crossing (x ≈ 60). */
export const crossingS = (k: number) => {
  const t = TRACKS[k];
  const L = trackLen[k];
  for (let i = 1; i < t.length; i++) if (t[i][0] >= 60) return L[i - 1] + ((60 - t[i - 1][0]) / (t[i][0] - t[i - 1][0])) * (L[i] - L[i - 1]);
  return 0;
};

function say(from: string, text: string, key?: string) {
  if (key) {
    if (cv.said.has(key)) return;
    cv.said.add(key);
  }
  cv.radio.push({ t: performance.now(), from, text });
  if (cv.radio.length > 6) cv.radio.shift();
}
function warn(key: string, c: Crane, from: string, text: string, every = 6) {
  if ((cv.cooldown[key] ?? -1e9) > c.time) return false;
  cv.cooldown[key] = c.time + every;
  say(from, text);
  return true;
}

/** Set up the route, the escort and the call-outs (after the city data is in). */
export function initConvoy(c: Crane) {
  route = CITY_DATA.route.slice();
  widths = CITY_DATA.routeW.slice();
  S = routeLengths(route);
  busways = CITY_DATA.roads.filter((r) => r.k === 'busway' && !r.b).map((r) => r.p.map(([x, z]) => [x, z] as [number, number]));
  trackLen = TRACKS.map(routeLengths);
  callouts = makeCallouts();
  WORK_SPOT.heading = routeAt(S[S.length - 1]).heading;
  const h = WORK_SPOT.heading;
  // the escort parks ahead and behind on the closed lane; the counterweight trucks behind the crane
  const at = (back: number, side: number) => ({ x: WORK_SPOT.x - Math.sin(h) * back + Math.cos(h) * side, z: WORK_SPOT.z - Math.cos(h) * back - Math.sin(h) * side, heading: h });
  Object.assign(PARKS, { patwal: at(-17, 3), pilot: at(-12, -4), rear: at(68, -3), cw: [at(28, -1), at(44, -1)], away: [routePose(110), routePose(128)] });
  RULES.assist = false; // on once the girders are here
  RULES.rig = () => (cv.trailersIn ? null : 'Girder belum datang: trailer masuk setelah crane berdiri di outrigger dan counterweight terpasang.');
  RULES.counterweight = (cr) => {
    if (cv.phase === 'konvoi') return 'Counterweight dibawa truk pengawal terpisah: dipasang nanti di lokasi kerja.';
    if (cr.onTyres || cr.beam < SPEC.outrigger.full.x - 0.05) return 'Pasang outrigger penuh dan angkat crane dari roda dulu, baru counterweight dari truk.';
    const parked = cv.cars.filter((k) => k.kind === 'cw').every((k) => Math.hypot(k.x - (k === cv.cars[3] ? PARKS.cw[0].x : PARKS.cw[1].x), k.z - (k === cv.cars[3] ? PARKS.cw[0].z : PARKS.cw[1].z)) < 1.5);
    if (!parked) return 'Truk counterweight belum merapat, tunggu sebentar.';
    return null;
  };
  Object.assign(cv, { phase: 'konvoi', s: 0, trains: [], nextTrain: 60, gate: false, warnAt: -1, radio: [], said: new Set(), speeding: 0, close: 0, offRoute: 0, busway: 0, krl: 0, trailersIn: false, coll0: c.collisions, lock0: 0, start: c.time, end: 0, cooldown: {} });
  const mk = (kind: CarKind, gap: number, hx: number, hz: number): Car => ({ kind, gap, lane: 0, s: 0, v: 0, x: 0, z: 0, heading: 0, hx, hz, park: null, beacon: true });
  cv.cars = [mk('patwal', 75, 0.45, 1.1), mk('pilot', 42, 1.0, 2.4), mk('rear', -34, 1.0, 2.4), mk('cw', -58, 1.3, 6.2), mk('cw', -78, 1.3, 6.2)];
  // the counterweight travels on the trucks
  // the counterweight travels on the trucks; a light block for 64 t girders
  Object.assign(c, { cw: 0, cwTarget: 0, block: 'b1', parts: 2, hookStowed: true });
  c.drum = SPEC.boomMin + SPEC.headLen + 2 + 2.4 * c.parts; // the lashed block sits just under the head sheaves
  const s0 = 110; // room behind for the rear car and the counterweight trucks
  const p = routeAt(s0);
  Object.assign(c, { x: p.x, z: p.z, heading: p.heading });
  cv.s = s0;
  for (const car of cv.cars) {
    car.s = Math.max(0, s0 + car.gap);
    place(car);
  }
  say('Patwal', 'Konvoi siap di Jl. Pangeran Tubagus Angke. Ikuti mobil pilot, maksimal 25 km/jam, jangan masuk jalur busway. Tujuan: flyover Latumenten, perlintasan rel Grogol.');
}

/** Which way to swing from over the trailers to over the span without the boom or the counterweight touching a house
 *  or a pier (checked with the 57.6 m boom at 45°): +1 left, −1 right. */
function sector(c: Crane) {
  const norm = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));
  const t = c.loads[0].def.start;
  const d = c.loads[1].def.dest;
  const sT = norm(Math.atan2(t.x - c.x, t.z - c.z) - c.heading);
  const sD = norm(Math.atan2(d.x - c.x, d.z - c.z) - c.heading);
  const probe = { ...c, length: 57.6, angle: SWING_ANGLE } as Crane;
  for (const dir of [1, -1]) {
    const span = dir > 0 ? (((sD - sT) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) : -((((sT - sD) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
    let ok = true;
    for (let k = 0; k <= 1 && ok; k += 0.02) {
      probe.slew = sT + span * k;
      if (craneHits(probe)) ok = false;
    }
    if (ok) return dir;
  }
  return 0;
}

/** A pose on the route this far back from its end (escort parking behind the work zone). */
function routePose(back: number): Pose {
  const p = routeAt(S[S.length - 1] - back);
  return { x: p.x, z: p.z, heading: p.heading };
}

function place(car: Car) {
  const p = routeAt(car.s);
  car.x = p.x - p.dz * car.lane;
  car.z = p.z + p.dx * car.lane;
  car.heading = p.heading;
}

/** Radio call-outs along the route, found from its shape and from what crosses it. */
function makeCallouts() {
  const out: { s: number; key: string; from: string; text: string }[] = [];
  // turns: heading change over 40 m
  let last = -1e9;
  for (let s = 40; s < S[S.length - 1] - 40; s += 5) {
    const a = routeAt(s - 20);
    const b = routeAt(s + 20);
    const turn = Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz);
    if (Math.abs(turn) > 0.45 && s - last > 120) {
      last = s;
      // x east, z south: a positive cross product turns the heading to the right (clockwise seen from above)
      const right = turn > 0;
      out.push({ s: s - 70, key: `turn${s}`, from: 'Pilot', text: `Persimpangan sudah kami amankan. Siap belok ${right ? 'kanan' : 'kiri'} ${Math.abs(turn) > 1.2 ? 'tajam ' : ''}di depan: pelan, pakai setir semua roda (all-wheel), awasi buritan counterweight.` });
    }
  }
  // things over the route: pedestrian bridges and elevated roads
  const over = (pts: [number, number][], key: string, text: string, from = 'Pilot') => {
    for (let i = 1; i < pts.length; i++) {
      for (let s = 0; s < S[S.length - 1]; s += 4) {
        const p = routeAt(s);
        if (segDist(p.x, p.z, pts[i - 1], pts[i]) < 2.5) {
          if (!out.some((o) => Math.abs(o.s - (s - 50)) < 60 && o.key.startsWith(key.slice(0, 3)))) out.push({ s: s - 50, key: `${key}${Math.round(s)}`, from, text });
          return;
        }
      }
    }
  };
  for (const j of CITY_DATA.jpo) if (j.k === 'footway') over(j.p, 'jpo', `JPO di depan, tinggi bebas 8,6 m, crane 7,8 m: aman kalau boom tetap rata. Tetap di tengah lajur.`);
  for (const r of CITY_DATA.roads) if (r.b && Math.max(...r.p.map((q) => q[2])) > 5) over(r.p.map(([x, z]) => [x, z] as [number, number]), r.k === 'motorway' ? 'tol' : 'fly', r.k === 'motorway' ? 'Masuk kolong Tol Cawang–Pluit. Awas tiang tol di median, jaga jarak kanan.' : `Kolong ${r.n ? r.n.replace('Jalan ', 'Jl. ') : 'flyover'}: tinggi bebas ±8,7 m, aman kalau boom tetap rata.`);
  out.push({ s: S[S.length - 1] - 260, key: 'near', from: 'Pengawas', text: 'Area kerja flyover Latumenten 250 m lagi. Jalur sudah ditutup. Lewati pier-pier flyover pelan, berhenti di kotak kuning LIFT PLAN.' });
  return out.sort((a, b) => a.s - b.s);
}

/** Car boxes for the crane's collision checks. */
function solids(): Solid[] {
  return cv.cars.map((car) => ({ id: car.kind === 'cw' ? 'truk counterweight' : car.kind === 'patwal' ? 'motor patwal' : 'mobil pengawal', x: car.x, z: car.z, hx: car.hx, hz: car.hz, yaw: car.heading, y0: 0, y1: car.kind === 'cw' ? 3.2 : 1.8 }));
}

/** Where the escort waits at the site: blocking the road ahead, behind, and the counterweight trucks by the crane. */
type Pose = { x: number; z: number; heading: number };
const PARKS: { patwal: Pose; pilot: Pose; rear: Pose; cw: Pose[]; away: Pose[] } = { patwal: { x: 0, z: 0, heading: 0 }, pilot: { x: 0, z: 0, heading: 0 }, rear: { x: 0, z: 0, heading: 0 }, cw: [], away: [] };

export function stepConvoy(c: Crane, dt: number) {
  const end = S[S.length - 1];
  const pr = project(c.x, c.z, cv.s);
  cv.s = pr.s;
  const atWork = Math.hypot(c.x - WORK_SPOT.x, c.z - WORK_SPOT.z) < WORK_SPOT.r;

  // escort vehicles
  let cwIdx = 0;
  for (const car of cv.cars) {
    // the leading cars go on to their places past the lift-plan spot as the crane comes near; everyone parks on arrival
    const lead = car.gap > 0 && cv.s + car.gap > end - 2;
    // the counterweight trucks leave once their slabs are on the crane, making room for the girder trailers
    const gone = car.kind === 'cw' && (cv.phase === 'angkat' || cv.phase === 'selesai');
    const park = cv.phase === 'konvoi' && !lead ? null : car.kind === 'cw' ? (gone ? PARKS.away[cwIdx++] : PARKS.cw[cwIdx++]) : PARKS[car.kind as 'patwal' | 'pilot' | 'rear'];
    if (park) {
      // drive to the parking spot along the road end, then straight in
      const dx = park.x - car.x;
      const dz = park.z - car.z;
      const d = Math.hypot(dx, dz);
      const v = Math.min(4, d * 0.5);
      if (d > 0.2) {
        const h = Math.atan2(dx, dz);
        car.heading += Math.atan2(Math.sin(h - car.heading), Math.cos(h - car.heading)) * Math.min(1, dt * 2);
        car.x += Math.sin(car.heading) * v * dt;
        car.z += Math.cos(car.heading) * v * dt;
      } else car.heading += Math.atan2(Math.sin(park.heading - car.heading), Math.cos(park.heading - car.heading)) * Math.min(1, dt);
      car.v = v;
      car.beacon = car.kind !== 'cw';
      continue;
    }
    const want = Math.min(end, cv.s + car.gap);
    const err = want - car.s;
    const vmax = car.gap > 0 ? SPEED_LIMIT * 1.15 : SPEED_LIMIT * 1.4;
    const target = Math.max(0, Math.min(vmax, err * 0.5));
    car.v += Math.sign(target - car.v) * Math.min(Math.abs(target - car.v), (target < car.v ? 4 : 1.8) * dt);
    car.s = Math.min(end, car.s + car.v * dt);
    place(car);
  }
  EMBED.solids.splice(0, EMBED.solids.length, ...solids());

  // rules on the road
  if (cv.phase === 'konvoi') {
    for (const co of callouts) if (cv.s > co.s && cv.s < co.s + 200) say(co.from, co.text, co.key);
    const kmh = Math.abs(c.v) * 3.6;
    if (Math.abs(c.v) > SPEED_LIMIT + 0.8 && warn('speed', c, 'Patwal', `Kecepatan ${Math.round(kmh)} km/jam! Konvoi maksimal 25 km/jam, kurangi.`)) cv.speeding++;
    const pilot = cv.cars[1];
    if (pilot.s - cv.s < 16 && Math.abs(c.v) > 1 && warn('close', c, 'Pilot', 'Terlalu dekat dengan mobil pilot! Jaga jarak minimal 20 m.')) cv.close++;
    const p = routeAt(cv.s);
    if (pr.d > p.w / 2 + 2 && warn('lane', c, 'Pilot', pr.d > 30 ? 'Salah jalan! Kembali ke rute konvoi, ikuti mobil pilot.' : 'Crane keluar lajur, kembali ke tengah jalur.', 8)) cv.offRoute++;
    if (busways.some((b) => b.some((q, i) => i > 0 && segDist(c.x, c.z, b[i - 1], q) < 1.6)) && warn('busway', c, 'Patwal', 'Crane masuk jalur busway TransJakarta! Kembali ke lajur umum.', 8)) cv.busway++;
    if (atWork && Math.abs(c.v) < 0.2) {
      cv.phase = 'tiba';
      say('Pengawas', 'Posisi crane sudah di titik LIFT PLAN. Rem parkir, pasang outrigger penuh 16 × 16 m dan auto-level. Truk counterweight merapat.');
    } else if (cv.s > end - 6 && !atWork) warn('spot', c, 'Pengawas', 'Maju sedikit ke kotak kuning LIFT PLAN.', 10);
  }
  if (cv.phase === 'tiba' && !c.onTyres && c.beam > SPEC.outrigger.full.x - 0.05) {
    cv.phase = 'setup';
    say('Pengawas', 'Outrigger terpasang. Sekarang counterweight dari truk (tab Setup): crane memasangnya sendiri dengan upper menghadap belakang.');
  }
  if (cv.phase === 'setup' && c.cw > 0 && c.cwTarget === c.cw) {
    cv.phase = 'angkat';
    cv.lock0 = c.lockouts;
    say('Pengawas', 'Counterweight terpasang. Girder ada di trailer di Jl. Dr. Makaliwe I. Pakai hook block 250 t, boom ±57,6 m, sling girder 18 m, angkat satu per satu ke bentang rel. Pantau jadwal KRL!');
  }
  // the trailers drive in once both counterweight trucks are well clear
  if (cv.phase === 'angkat' && !cv.trailersIn && cv.cars.filter((k) => k.kind === 'cw').every((k) => Math.hypot(k.x - WORK_SPOT.x, k.z - WORK_SPOT.z) > 75)) {
    cv.trailersIn = true;
    RULES.assist = true;
    cv.swingDir = sector(c);
    say('Pengawas', `Trailer girder sudah masuk di belakang crane. Lift plan: boom 57,6 m; swing dengan boom tegak ±57°, ke ${cv.swingDir < 0 ? 'KANAN (D)' : 'KIRI (A)'} dari trailer ke bentang rel (arah sebaliknya menyapu rumah), baru turunkan boom ke ±40° di atas bentang.`);
  }
  if (cv.phase === 'angkat' && c.loads.every((l) => l.placed)) {
    cv.phase = 'selesai';
    cv.end = c.time;
    say('Pengawas', 'Keempat girder bentang rel terpasang. Terima kasih, misi selesai!');
  }

  trains(c, dt);
}

/** KRL: a train every few minutes, alternating tracks and directions; the level crossing barriers come down; nothing
 *  may hang low over a track while one passes. */
function trains(c: Crane, dt: number) {
  if (c.time > cv.nextTrain && cv.trains.length === 0) {
    const k = Math.floor(c.time / TRAIN_EVERY) % 2;
    const dir: 1 | -1 = k === 0 ? 1 : -1;
    const L = trackLen[k][trackLen[k].length - 1];
    const cs = crossingS(k);
    // start 45 s out at 40 km/h
    const v = 40 / 3.6;
    cv.trains.push({ id: Math.round(c.time), track: k, dir, head: cs - dir * v * 45, v, cars: 10 });
    void L;
    cv.nextTrain = c.time + TRAIN_EVERY;
  }
  cv.gate = false;
  cv.warnAt = -1;
  for (const t of cv.trains) {
    t.head += t.dir * t.v * dt;
    const cs = crossingS(t.track);
    const tail = t.head - t.dir * t.cars * CAR_LEN;
    const toArrive = (cs - t.head) * t.dir;
    const past = (tail - cs) * t.dir > 30;
    if (toArrive < 40 * t.v && !past) {
      cv.gate = toArrive < 25 * t.v || (t.head - cs) * t.dir > 0;
      cv.warnAt = Math.max(0, toArrive / t.v);
      if (cv.phase !== 'konvoi') say('KAI', `KRL ${t.dir > 0 ? 'dari Duri arah Tangerang' : 'dari Tangerang arah Duri'} ±${Math.round(toArrive / t.v)} detik lagi di jalur ${t.track + 1}. Bebaskan ruang di atas rel (di bawah ${KRL_CLEAR.toString().replace('.', ',')} m)!`, `krl${t.id}`);
    }
    // the train is on the crossing: check the space over its track
    const onSpan = (t.head - cs) * t.dir > -15 && (tail - cs) * t.dir < 15;
    if (onSpan && !c.failed && intrudes(c, t.track)) {
      cv.krl++;
      c.failed = 'krl';
      c.events.push('crash');
      c.msg = 'KRL menabrak beban/boom yang menggantung di atas rel! Ruang bebas rel harus kosong saat kereta lewat.';
    }
    if (past && Math.abs(tail - cs) > 600) t.cars = 0;
  }
  cv.trains = cv.trains.filter((t) => t.cars > 0);
}

/** Anything of the crane low over track k near the crossing: boom points, the rope and hook, the hanging load. */
function intrudes(c: Crane, k: number) {
  const pts = [...boomPoints(c)];
  const tip = tipWorld(c);
  for (let f = 0; f <= 1; f += 0.2) pts.push({ x: tip.x + (c.hook.x - tip.x) * f, y: tip.y + (c.hook.y - tip.y) * f, z: tip.z + (c.hook.z - tip.z) * f });
  if (c.attached >= 0) {
    const L = c.loads[c.attached];
    const [sx] = L.def.size;
    for (let f = -0.5; f <= 0.5; f += 0.1) pts.push({ x: L.x + Math.cos(L.yaw) * sx * f, y: L.y, z: L.z - Math.sin(L.yaw) * sx * f });
  }
  const t = TRACKS[k];
  for (const p of pts) {
    if (p.y > KRL_CLEAR || Math.abs(p.x - 60) > 220) continue;
    for (let i = 1; i < t.length; i++) if (segDist(p.x, p.z, t[i - 1], t[i]) < 2.4) return true;
  }
  return false;
}

/** Points lost and stars. */
export function score(c: Crane) {
  const coll = c.collisions - cv.coll0;
  const pts = Math.max(0, 100 - coll * 10 - cv.speeding * 3 - cv.close * 2 - cv.offRoute * 4 - cv.busway * 5 - (cv.phase === 'angkat' || cv.phase === 'selesai' ? c.lockouts - cv.lock0 : 0) * 3);
  return { pts, stars: pts >= 85 ? 3 : pts >= 60 ? 2 : 1, coll };
}

/** Skip the drive: the crane and the escort at the site (for a quick go at the lifts). */
export function skipDrive(c: Crane) {
  Object.assign(c, { x: WORK_SPOT.x, z: WORK_SPOT.z, heading: WORK_SPOT.heading, v: 0, park: true });
  cv.s = S[S.length - 1];
  // the escort is already in place
  let k = 0;
  for (const car of cv.cars) {
    car.s = Math.max(0, cv.s + car.gap);
    const p = car.kind === 'cw' ? PARKS.cw[k++] : PARKS[car.kind as 'patwal' | 'pilot' | 'rear'];
    Object.assign(car, { x: p.x, z: p.z, heading: p.heading, v: 0 });
  }
  cv.phase = 'tiba';
  cv.trailersIn = false;
  RULES.assist = false;
  say('Pengawas', 'Konvoi dilewati. Crane di titik LIFT PLAN: pasang outrigger penuh dan auto-level.');
}
