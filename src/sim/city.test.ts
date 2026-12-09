// The Latumenten convoy mission: city data into the site tables, the escort rules, the lift plan's reach and the KRL.
import { describe, expect, it } from 'vitest';
import cityJson from '../../public/city/latumenten.json?raw';
import { CAP_Y, DECK_YAW, GIRDER, SWING_ANGLE, TRACKS, TRAILERS, TRAILER_LEN, WORK_SPOT, setCityData } from './city';
import { overlaps } from './geom';
import { cv, initConvoy, routeAt, routeLength, stepConvoy } from './convoy';
import { craneHits, create, radius, resetHook, setBeams, setCounterweight, setDir, startEngine, step, tipWorld, toggleHookStow, type Crane } from './crane';
import { plan } from './rigging';
import { LOADS, OBSTACLES, RIGGING, surfaceAt } from './site';
import { SPEC, setModel } from './spec';

setModel('zoomlion');
setCityData(JSON.parse(cityJson));

const run = (c: Crane, s: number) => {
  for (let t = 0; t < s; t += 0.01) {
    step(c, 0.01);
    stepConvoy(c, 0.01);
    c.msg = '';
  }
};
/** Engine on, outriggers full and the crane up on its jacks, counterweight on (as the player sets it up). */
function standUp(c: Crane) {
  startEngine(c);
  run(c, 3);
  setBeams(c, 'full');
  run(c, 40);
  c.autoLevel = true;
  c.jackCmd = 1;
  for (let i = 0; i < 120 && c.onTyres; i++) run(c, 0.5);
  run(c, 5);
  c.jackCmd = 0;
  Object.assign(c, { cw: 360, cwTarget: 360, swingLock: false, swingPark: false, hookStowed: false });
}
function setRadius(c: Crane, r: number) {
  let lo = SPEC.angleMin;
  let hi = SPEC.angleMax;
  for (let i = 0; i < 40; i++) {
    c.angle = (lo + hi) / 2;
    if (radius(c) > r) lo = c.angle;
    else hi = c.angle;
  }
}

describe('Konvoi Latumenten', () => {
  it('puts four PCU girders, the city obstacles and the route in place', () => {
    expect(LOADS.map((l) => l.look)).toEqual(['girder', 'girder', 'girder', 'girder']);
    expect(OBSTACLES.some((o) => o.id?.startsWith('bld'))).toBe(true);
    expect(OBSTACLES.some((o) => o.id?.startsWith('krl'))).toBe(true);
    const c = create();
    initConvoy(c);
    expect(routeLength()).toBeGreaterThan(3000);
    expect(c.cw).toBe(0); // the counterweight rides on the trucks
    const end = routeAt(routeLength());
    expect(Math.hypot(end.x - WORK_SPOT.x, end.z - WORK_SPOT.z)).toBeLessThan(0.5);
  });

  it('each girder lands level on the bearings of both piers, along the span', () => {
    for (const d of LOADS) {
      const [len, , w] = d.size;
      for (const fx of [-0.45, 0.45])
        for (const fz of [-0.45, 0.45]) {
          const x = d.dest.x + Math.cos(DECK_YAW) * fx * len + Math.sin(DECK_YAW) * fz * w;
          const z = d.dest.z - Math.sin(DECK_YAW) * fx * len + Math.cos(DECK_YAW) * fz * w;
          expect(surfaceAt(x, z)).toBeCloseTo(CAP_Y, 5);
        }
      expect(d.dest.y).toBe(CAP_Y);
      expect(d.kg).toBe(GIRDER.kg);
    }
  });

  it('the girder trailers and their prime movers stand clear of the houses', () => {
    for (const t of TRAILERS) {
      const ux = Math.cos(t.yaw);
      const uz = -Math.sin(t.yaw);
      const boxes = [
        { x: t.x, z: t.z, hx: TRAILER_LEN / 2, hz: 2.2, yaw: t.yaw, y0: 0, y1: 3 },
        { x: t.x + ux * (TRAILER_LEN / 2 + 3.5), z: t.z + uz * (TRAILER_LEN / 2 + 3.5), hx: 3.6, hz: 1.3, yaw: t.yaw, y0: 0, y1: 3 },
      ];
      for (const b of boxes) expect(OBSTACLES.filter((o) => o.id?.startsWith('bld') && overlaps(b, o))).toEqual([]);
    }
  });

  it('the riggers fit the sling when the hook comes down near the girder', () => {
    const c = create();
    initConvoy(c);
    Object.assign(c, { x: WORK_SPOT.x, z: WORK_SPOT.z, heading: WORK_SPOT.heading, park: true });
    standUp(c);
    const L = c.loads[0];
    // boom over a point 3 m off the girder, hook lowered there
    const tx = L.x + 3;
    const tz = L.z + 1;
    c.length = 57.6;
    const sl = Math.atan2(tx - c.x, tz - c.z) - c.heading;
    c.slew = Math.atan2(Math.sin(sl), Math.cos(sl));
    setRadius(c, Math.hypot(tx - c.x, tz - c.z));
    step(c, 0.01);
    resetHook(c);
    c.hoistLever = -1;
    for (let i = 0; i < 400 && c.attached < 0; i++) run(c, 0.1);
    c.hoistLever = 0;
    expect(c.attached).toBe(0);
    expect(c.rig).toBe('g2-18');
  });

  it('the girder sling works within its limits', () => {
    const p = plan(LOADS[0], RIGGING.find((r) => r.id === 'g2-18')!);
    expect(p.ok).toBe(true);
    expect(p.legTension).toBeLessThan(p.legWll);
  });

  it('from the lift-plan spot, boom 57.6 m: every girder within the rating, at pick-up and set-down', () => {
    const c = create();
    initConvoy(c);
    Object.assign(c, { x: WORK_SPOT.x, z: WORK_SPOT.z, heading: WORK_SPOT.heading, park: true });
    standUp(c);
    Object.assign(c, { length: 57.6, block: 'b1', parts: 2 });
    const hookKg = GIRDER.kg + 1900 + 4500; // girder, sling, 250 t block
    for (const d of LOADS) {
      for (const [x, z] of [
        [d.start.x, d.start.z],
        [d.dest.x, d.dest.z],
      ]) {
        setRadius(c, Math.hypot(x - c.x, z - c.z));
        step(c, 0.01);
        expect(c.rating.kg).toBeGreaterThan(hookKg);
      }
    }
  });

  it('the hook rides tied down on the bumper: it does not swing when the crane brakes hard', () => {
    const c = create();
    initConvoy(c);
    expect(c.hookStowed).toBe(true);
    startEngine(c);
    run(c, 3);
    c.park = false;
    setDir(c, 'F');
    c.pedal = 1;
    run(c, 8);
    c.pedal = 0;
    c.brake = 1;
    const before = { ...c.hook };
    run(c, 0.5);
    const tip = tipWorld(c);
    // the block stays at the tie-down in front of the bumper, below the head, without velocity
    expect(Math.hypot(c.hook.vx, c.hook.vy, c.hook.vz)).toBe(0);
    expect(c.hook.y).toBeLessThan(tip.y);
    expect(Math.hypot(c.hook.x - before.x, c.hook.z - before.z)).toBeLessThan(5);
    // freed, it hangs under the head again
    c.brake = 1;
    run(c, 3);
    toggleHookStow(c);
    expect(c.hookStowed).toBe(false);
  });

  it('at the lift-plan spot the boom goes up and swings from the trailers to the span without touching anything', () => {
    const c = create();
    initConvoy(c);
    Object.assign(c, { x: WORK_SPOT.x, z: WORK_SPOT.z, heading: WORK_SPOT.heading, park: true });
    standUp(c);
    c.hand = 1;
    c.events.length = 0;
    // raise the short boom (it reaches over the rails: telescoping it out low would touch the catenary), then extend it
    c.luffLever = 1;
    for (let i = 0; i < 400 && c.angle < SWING_ANGLE; i++) run(c, 0.5);
    c.luffLever = 0;
    expect(c.angle).toBeGreaterThan(SWING_ANGLE - 0.05);
    expect(c.events).not.toContain('boomHit');
    c.length = 57.6;
    c.angle = SWING_ANGLE;
    run(c, 0.5);
    expect(c.events).not.toContain('boomHit');
    // swing from over the trailers round to over the span, one way or the other (the lift plan's sector)
    const norm = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));
    const sT = norm(Math.atan2(TRAILERS[0].x - c.x, TRAILERS[0].z - c.z) - c.heading);
    const d = LOADS[1].dest;
    const sD = norm(Math.atan2(d.x - c.x, d.z - c.z) - c.heading);
    const clear = (dir: number) => {
      const span = dir > 0 ? (((sD - sT) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) : -((((sT - sD) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
      for (let k = 0; k <= 1; k += 0.01) {
        c.slew = sT + span * k;
        if (craneHits(c)) return false;
      }
      return true;
    };
    expect(clear(1) || clear(-1)).toBe(true);
  });

  it('counterweight only at the site, on the outriggers', () => {
    const c = create();
    initConvoy(c);
    setCounterweight(c, 360);
    expect(c.cwTarget).toBe(0);
    expect(c.msg).toContain('truk');
  });

  it('a train meeting a load hanging low over its track is an accident', () => {
    const c = create();
    initConvoy(c);
    cv.phase = 'angkat';
    // the crane by the tracks, boom out over track 1 with the hook low there
    const [ax, az] = TRACKS[0][3];
    Object.assign(c, { x: ax, z: az - 30, heading: 0, park: true });
    standUp(c);
    Object.assign(c, { length: 32.4, slew: 0 });
    setRadius(c, 30);
    step(c, 0.01);
    resetHook(c);
    c.drum += 60 * c.parts; // hook down near the rails
    cv.nextTrain = 0;
    run(c, 90);
    expect(c.failed).toBe('krl');
  });
});
