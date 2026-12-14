import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { setModel } from './spec';
setModel('zoomlion');
import { applyPusat, JOBS, PUSAT_START, type PusatData } from './pusat';
import { LOADS, OBSTACLES, surfaceAt } from './site';
import { routeTo, spawnCars, stepTraffic, traffic, edgePose } from './traffic';
import { craneHits, create, step } from './crane';

const d = JSON.parse(fs.readFileSync('public/city/pusat.json', 'utf8')) as PusatData;
applyPusat(d);

describe('Jakarta Pusat', () => {
  it('has the map, the five jobs and their loads', () => {
    expect(d.roads.length).toBeGreaterThan(3000);
    expect(JOBS.map((j) => j.id)).toEqual(['chiller', 'tower', 'jpo', 'girder', 'kecelakaan']);
    expect(LOADS.length).toBe(11);
    expect(OBSTACLES.length).toBeGreaterThan(500);
  });
  it('every load starts on something and its place has a support (the tower crane pieces after the one below)', () => {
    for (const L of LOADS) {
      expect(Math.abs(surfaceAt(L.start.x, L.start.z) - L.start.y), `${L.id} start`).toBeLessThan(0.05);
      if (/^mast[23]|tslew|tjib/.test(L.id)) continue;
      // as the crane sets it down: its four corners (90 % out) must all bear at the place's height
      const [sx, , sz] = L.size;
      const c = Math.cos(L.dest.yaw);
      const s = Math.sin(L.dest.yaw);
      for (const fx of [-0.45, 0.45])
        for (const fz of [-0.45, 0.45]) {
          const x = L.dest.x + fx * sx * c + fz * sz * s;
          const z = L.dest.z - fx * sx * s + fz * sz * c;
          expect(Math.abs(surfaceAt(x, z) - L.dest.y), `${L.id} dest corner`).toBeLessThan(0.05);
        }
    }
  });
  it('the job sites and the start are clear of buildings, and the GPS finds a way to every job', () => {
    const blocked = (x: number, z: number) => OBSTACLES.some((o) => o.id.startsWith('gedung') && Math.abs(o.x - x) < o.hx + o.hz && Math.abs(o.z - z) < o.hx + o.hz && Math.hypot(o.x - x, o.z - z) < Math.min(o.hx, o.hz));
    expect(blocked(PUSAT_START.x, PUSAT_START.z)).toBe(false);
    for (const j of JOBS) {
      expect(blocked(j.zone.x, j.zone.z), j.id).toBe(false);
      const r = routeTo(PUSAT_START.x, PUSAT_START.z, j.zone.x, j.zone.z);
      expect(r.length, `route to ${j.id}`).toBeGreaterThan(2);
      const end = r[r.length - 1];
      expect(Math.hypot(end[0] - j.zone.x, end[1] - j.zone.z), `route end ${j.id}`).toBeLessThan(150);
    }
  });
  it('the crane can stand in every job zone (along its road) without touching anything', () => {
    const heading: Record<string, number> = { chiller: 3.078, tower: Math.PI - 0.046, jpo: -0.899, girder: -2.858, kecelakaan: -2.454 };
    for (const j of JOBS) {
      const c = create();
      Object.assign(c, { x: j.zone.x, z: j.zone.z, heading: heading[j.id] });
      step(c, 0.02);
      expect(craneHits(c), j.id).toBeNull();
    }
    const c = create();
    expect(c.x).toBeCloseTo(PUSAT_START.x);
    expect(craneHits(c)).toBeNull();
  });
  it('no job prop stands inside a building', () => {
    const inside = (o: { x: number; z: number; hx: number; hz: number; yaw: number }, x: number, z: number) => {
      const c = Math.cos(o.yaw);
      const s = Math.sin(o.yaw);
      const dx = x - o.x;
      const dz = z - o.z;
      return Math.abs(dx * c - dz * s) < o.hx && Math.abs(dx * s + dz * c) < o.hz;
    };
    const blds = OBSTACLES.filter((o) => o.id.startsWith('gedung'));
    for (const j of JOBS)
      for (const p of j.props) {
        if (p.k === 'cone' || p.k === 'hoarding') continue;
        const hit = blds.find((b) => inside(b, p.x, p.z));
        expect(hit, `${j.id} ${p.k} at ${p.x.toFixed(0)},${p.z.toFixed(0)}`).toBeUndefined();
      }
  });
  it('traffic keeps left, moves, and stops for the crane in its lane', () => {
    spawnCars(60);
    const c0 = traffic.cars[0];
    const s0 = c0.s;
    const e0 = c0.e;
    for (let i = 0; i < 100; i++) stepTraffic(0.05, { x: 1e6, z: 1e6 });
    expect(c0.s !== s0 || c0.e !== e0).toBe(true);
    // left: on a two-way edge the lane is left of the centreline
    const two = traffic.edges.find((e) => traffic.edges.some((f) => f.way === e.way && f !== e) && e.len > 40)!;
    const p = edgePose(two, 10, 0);
    const a = two.pts[0];
    const b = two.pts[1];
    const cross = (b[0] - a[0]) * (p.z - a[1]) - (b[1] - a[1]) * (p.x - a[0]);
    expect(cross).toBeLessThan(0); // x east, z south: left of travel has a negative cross
    // a crane parked 10 m in front of a car stops it
    const car = traffic.cars[1];
    const E = traffic.edges[car.e];
    car.s = Math.min(car.s, E.len - 30);
    car.v = 8;
    const ahead = edgePose(E, car.s + 12, car.k);
    for (let i = 0; i < 80; i++) stepTraffic(0.05, { x: ahead.x, z: ahead.z });
    expect(car.v).toBeLessThan(0.5);
  });
});
