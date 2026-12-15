// A scripted operator does whole Central Jakarta jobs: stand in the zone, outriggers and counterweight, rig the load
// on its trailer (or the wreck on the road), lift, swing to its place, set it down, unhook — the board pays.
import { describe, expect, it } from 'vitest';
import raw from '../../public/city/pusat.json';
import { setModel, SPEC } from './spec';
setModel('zoomlion');
import { applyPusat, JOBS, ROLL, type PusatData } from './pusat';
import { toWorld } from './geom';
import { rated } from './chart';
import { attachRig, craneHits, create, detachRig, radius, resetHook, setBlock, startEngine, step, tipWorld, type Crane } from './crane';
import { career, initJobs, job, stepJobs, takeJob } from './jobs';

applyPusat(raw as unknown as PusatData);
initJobs();

const heading: Record<string, number> = { chiller: 3.078, tower: Math.PI - 0.046, jpo: -0.899, girder: -2.858, kecelakaan: -2.454 };
const hits: string[] = [];
const run = (c: Crane, s: number, each?: (c: Crane) => void) => {
  for (let t = 0; t < s; t += 0.01) {
    each?.(c);
    step(c, 0.01);
    stepJobs(c);
    const h = craneHits(c);
    if (h && !hits.includes(h)) hits.push(h);
    c.msg = '';
  }
};
function setRadius(c: Crane, r: number) {
  let lo = SPEC.angleMin;
  let hi = SPEC.angleMax;
  for (let i = 0; i < 40; i++) {
    c.angle = (lo + hi) / 2;
    if (radius(c) > r) lo = c.angle;
    else hi = c.angle;
  }
}
const slewTo = (c: Crane, x: number, z: number) => Math.atan2(x - c.x, z - c.z) - c.heading;
/** Swing and luff together over s seconds (shortest way round), the hook following. */
function moveTo(c: Crane, x: number, z: number, s = 40) {
  const s0 = c.slew;
  let s1 = slewTo(c, x, z);
  s1 = s0 + Math.atan2(Math.sin(s1 - s0), Math.cos(s1 - s0));
  const a0 = c.angle;
  setRadius(c, Math.hypot(x - c.x, z - c.z));
  const a1 = c.angle;
  c.angle = a0;
  const n = Math.round(s / 0.01);
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    c.slew = s0 + (s1 - s0) * k;
    c.angle = a0 + (a1 - a0) * k;
    step(c, 0.01);
    stepJobs(c);
    c.msg = '';
  }
  run(c, 15);
}

function doJob(id: string, rigOf: string | ((loadId: string) => string), boom: number, extra = 1.5) {
  const j = JOBS.find((x) => x.id === id)!;
  const c = create();
  Object.assign(c, { x: j.zone.x, z: j.zone.z, heading: heading[id] });
  takeJob(c, id);
  startEngine(c);
  run(c, 2);
  c.beam = SPEC.outrigger.full.x;
  c.beamSet = 'full';
  c.autoLevel = true;
  run(c, 40);
  c.cw = c.cwTarget = SPEC.counterweights[SPEC.counterweights.length - 1];
  c.swingLock = c.swingPark = false;
  setBlock(c, 'b1', 2);
  c.length = SPEC.stops.reduce((a, b) => (Math.abs(b - boom) < Math.abs(a - boom) ? b : a));
  for (const d of j.loads) {
    const i = c.loads.findIndex((L) => L.def.id === d.id);
    const L = c.loads[i];
    c.target = i;
    // up high first, then over the load, then down to it
    setRadius(c, Math.max(14, radius(c)));
    // hook block up under the head while swinging over
    c.drum = c.length + SPEC.headLen + 2 + 3 * c.parts;
    resetHook(c);
    // over its centre of mass (where the slings' meeting point hangs)
    const [gx, gz] = toWorld(L.x, L.z, L.yaw, L.def.cg[0], L.def.cg[2]);
    moveTo(c, gx, gz, 30);
    const tip = tipWorld(c);
    c.drum = c.length + SPEC.headLen + 2 + (tip.y - (L.y + L.def.size[1]) - (/g2-14/.test(typeof rigOf === 'string' ? rigOf : rigOf(d.id)) ? 13.5 : 7.5)) * c.parts;
    resetHook(c);
    attachRig(c, typeof rigOf === 'string' ? rigOf : rigOf(d.id));
    expect(c.rigPlan?.ok, `${d.id} rig: ${c.msg} hook ${c.hook.x.toFixed(1)},${c.hook.y.toFixed(1)},${c.hook.z.toFixed(1)} load ${L.x.toFixed(1)},${L.y},${L.z.toFixed(1)}`).toBe(true);
    run(c, 60, (c) => (c.hoistLever = c.loads[i].state === 'air' && c.loads[i].y > Math.max(L.def.dest.y, 2) + extra ? 0 : 1));
    expect(c.loads[i].state, `${d.id} lifted`).toBe('air');
    moveTo(c, L.def.dest.x, L.def.dest.z, 60);
    // fine corrections, as the signalman guides: where the load hangs vs its place
    for (let k = 0; k < 4; k++) {
      const ex = L.def.dest.x - L.x;
      const ez = L.def.dest.z - L.z;
      if (Math.hypot(ex, ez) < 0.15) break;
      const t = tipWorld(c);
      moveTo(c, t.x + ex, t.z + ez, 8);
    }
    // turn it to its place's heading (the riggers' tag lines)
    L.yaw = L.def.dest.yaw;
    run(c, 120, (c) => (c.hoistLever = c.loads[i].state === 'air' ? -0.15 : c.take > 0.02 ? -0.15 : 0));
    expect(c.loads[i].placed, `${d.id} placed (${c.loads[i].x.toFixed(1)}, ${c.loads[i].y.toFixed(1)}, ${c.loads[i].z.toFixed(1)}) vs ${d.dest.x.toFixed(1)}, ${d.dest.y}, ${d.dest.z.toFixed(1)}`).toBe(true);
    detachRig(c);
    run(c, 1);
    expect(c.failed, d.id).toBe('');
  }
  return c;
}

describe('Central Jakarta jobs, done by a scripted operator', () => {
  it('the overturned container: rights itself as it is lifted, goes onto the lowbed, the job pays', () => {
    const cash = career.cash;
    doJob('kecelakaan', 's4-6-22', 45);
    expect(ROLL.get('wreckbox')).toBe(0);
    expect(job.done.has('kecelakaan')).toBe(true);
    expect(career.cash).toBeGreaterThan(cash);
  });
  it('the chiller to the 47 m roof', () => {
    doJob('chiller', 'sp6', 76, 50);
    expect(job.done.has('chiller')).toBe(true);
  });
  it('every load of the other jobs is within reach and capacity from its zone (some boom length, full outriggers)', () => {
    const cw = SPEC.counterweights[SPEC.counterweights.length - 1];
    for (const j of JOBS.filter((x) => ['jpo', 'girder', 'tower'].includes(x.id)))
      for (const d of j.loads) {
        const pts = [
          [d.start.x, d.start.z, d.start.y],
          [d.dest.x, d.dest.z, d.dest.y],
        ];
        const ok = SPEC.stops.some((len) =>
          pts.every(([x, z, y]) => {
            const r = Math.hypot(x - j.zone.x, z - j.zone.z);
            const angle = Math.acos(Math.min(1, (r - 1) / (len + SPEC.headLen)));
            const head = SPEC.pin.y + (len + SPEC.headLen) * Math.sin(angle);
            const room = head - (y + d.size[1] + 14 + 3); // slings, block and a margin above the load
            const kg = rated({ cw, support: 'full', length: len, radius: r, fly: 0, offset: 0, slew: 0 }).kg;
            return angle >= SPEC.angleMin && room > 0 && kg > 0 && (d.kg + 12000) / kg < 0.9;
          }),
        );
        expect(ok, `${j.id} ${d.id}`).toBe(true);
      }
  });
  it('touched no building on the way', () => {
    expect(hits.filter((h) => /gedung/.test(h))).toEqual([]);
  });
});
