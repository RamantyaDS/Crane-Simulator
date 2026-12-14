// The order board of Central Jakarta: which job is taken, whether the crane stands in its zone, the order of the
// tower crane's pieces, the overturned container righting itself as it is lifted, the job's clock and pay, and the
// career saved in the browser (money and stars per job).
import { RULES, type Crane } from './crane';
import { JOBS, ROLL, type Job } from './pusat';
import { sig } from './signals';
import { SURFACES } from './site';

const KEY = 'crane-karier';
export interface Career {
  cash: number; // Rp juta
  stars: Record<string, number>;
}
function readCareer(): Career {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '') as Career;
    if (typeof s.cash === 'number') return s;
  } catch {
    /* fresh */
  }
  return { cash: 0, stars: {} };
}
export const career: Career = readCareer();
function saveCareer() {
  try {
    localStorage.setItem(KEY, JSON.stringify(career));
  } catch {
    /* private mode */
  }
}

export const job = {
  active: '' as string,
  t0: 0, // crane time when the job was taken
  coll0: 0,
  ign0: 0,
  arrived: false,
  done: new Set<string>(),
  last: null as null | { id: string; stars: number; pay: number; secs: number; coll: number; ign: number },
};

export const activeJob = (): Job | undefined => JOBS.find((j) => j.id === job.active);
export const inZone = (c: Crane, j: Job) => Math.hypot(c.x - j.zone.x, c.z - j.zone.z) < j.zone.r;
const loadsOf = (c: Crane, j: Job) => j.loads.map((d) => c.loads.find((L) => L.def.id === d.id)!).filter(Boolean);

export function takeJob(c: Crane, id: string) {
  job.active = id;
  job.t0 = c.time;
  job.coll0 = c.collisions;
  job.ign0 = sig.ignored;
  job.arrived = false;
  // the hook goes for the job's first unplaced load
  const j = activeJob();
  if (j) {
    const next = loadsOf(c, j).find((L) => !L.placed);
    if (next) c.target = c.loads.indexOf(next);
  }
}

/** Rules while in Central Jakarta: the counterweight trucks wait only at a job site. */
export function initJobs() {
  RULES.counterweight = (c) => (JOBS.some((j) => inZone(c, j)) ? null : 'Truk counterweight menunggu di lokasi proyek. Bawa crane ke lokasi (lingkaran kuning) dulu.');
}

/** Each step: the zone, the order of pieces, the wreck righting, the finish. Returns a message when something happens. */
export function stepJobs(c: Crane): string | null {
  // the wreck stands up as the slings take its weight
  const w = c.loads.find((L) => L.def.id === 'wreckbox');
  if (w) {
    const r = ROLL.get('wreckbox') ?? 0;
    if (w.state === 'air' || w.placed) ROLL.set('wreckbox', 0);
    else if (c.attached === c.loads.indexOf(w)) ROLL.set('wreckbox', Math.min(r, (Math.PI / 2) * Math.max(0, 1 - c.take * 1.25)));
  }
  const j = activeJob();
  if (!j) return null;
  let msg: string | null = null;
  if (!job.arrived && inZone(c, j) && Math.abs(c.v) < 0.1) {
    job.arrived = true;
    msg = `Tiba di lokasi: ${j.name}. Pasang outrigger, lalu counterweight dari truk pengawal (tab Setup).`;
  }
  const Ls = loadsOf(c, j);
  // the tower crane goes up in order: a piece set before the one under it is refused
  if (j.ordered)
    Ls.forEach((L, i) => {
      if (L.placed && Ls.slice(0, i).some((p) => !p.placed)) {
        L.placed = false;
        msg = `Urutan salah: ${Ls[Ls.slice(0, i).findIndex((p) => !p.placed)].def.name} harus dipasang dulu.`;
      }
    });
  // a placed tower crane piece carries the next one: its top becomes a surface
  if (j.ordered)
    for (const L of Ls)
      if (L.placed && !SURFACES.some((x) => x.id === `top:${L.def.id}`)) {
        const [sx, sy, sz] = L.def.size;
        SURFACES.push({ id: `top:${L.def.id}`, b: { id: `top:${L.def.id}`, x: L.x, z: L.z, hx: Math.max(1.8, sx / 2), hz: Math.max(1.8, sz / 2), yaw: L.yaw, y0: 0, y1: L.y + sy }, y: L.y + sy });
      }
  // aim the hook at the next piece
  const next = Ls.find((L) => !L.placed);
  if (next && c.attached < 0) c.target = c.loads.indexOf(next);
  if (Ls.every((L) => L.placed) && c.attached < 0 && !job.done.has(j.id)) {
    job.done.add(j.id);
    const secs = c.time - job.t0;
    const coll = c.collisions - job.coll0;
    const ign = sig.ignored - job.ign0;
    const stars = Math.max(1, 3 - (coll > 0 ? 1 : 0) - (ign > 1 ? 1 : 0) - (secs > 1500 ? 1 : 0));
    const pay = Math.round(j.pay * (0.6 + stars * 0.15));
    career.cash += pay;
    career.stars[j.id] = Math.max(career.stars[j.id] ?? 0, stars);
    saveCareer();
    job.last = { id: j.id, stars, pay, secs, coll, ign };
    job.active = '';
    msg = `${j.name} selesai! ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} · dibayar Rp ${pay} jt.`;
  }
  return msg;
}
