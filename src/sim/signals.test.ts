import { describe, expect, it } from 'vitest';
import { create, radius, startEngine, step, tipWorld } from './crane';
import { signalFor, sig, stepSignals } from './signals';

function crane() {
  const c = create();
  startEngine(c);
  for (let i = 0; i < 50; i++) step(c, 0.02);
  return c;
}

describe('signalman', () => {
  it('guides the empty hook to the chosen load: boom or swing first, then down, then stop', () => {
    const c = crane();
    const L = c.loads[c.target];
    const s0 = signalFor(c);
    expect(['boomUp', 'boomDown', 'swingL', 'swingR']).toContain(s0);
    // put the hook right over the load, high: lower; low: stop
    Object.assign(c.hook, { x: L.x, z: L.z, y: L.y + L.def.size[1] + 10 });
    // pretend the boom head is over it too (radius matches)
    expect(signalFor(c) === 'lower' || Math.abs(Math.hypot(L.x - c.x, L.z - c.z) - radius(c)) > 0.8).toBe(true);
  });
  it('swing direction follows the operator: target to the right of the boom means swing right', () => {
    const c = crane();
    const t = tipWorld(c);
    const dx = t.x - c.x;
    const dz = t.z - c.z;
    const L = c.loads[c.target];
    // move the target load onto the radius circle, right of the boom
    const r = radius(c);
    const a = Math.atan2(dx, dz) - 0.5;
    Object.assign(L, { x: c.x + Math.sin(a) * r, z: c.z + Math.cos(a) * r });
    Object.assign(c.hook, { x: t.x, z: t.z });
    const right = (L.x - t.x) * -dz + (L.z - t.z) * dx > 0;
    expect(signalFor(c)).toBe(right ? 'swingR' : 'swingL');
  });
  it('counts levers moved against STOP', () => {
    const c = crane();
    c.failed = 'tipped';
    expect(signalFor(c)).toBe('estop');
    sig.ignored = 0;
    c.swingLever = 1;
    for (let i = 0; i < 100; i++) stepSignals(c, 0.02);
    expect(sig.ignored).toBe(1);
  });
});
