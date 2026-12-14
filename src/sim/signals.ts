// The signalman's hand signals (ASME B30.5 style): from where the hook and the load are and where they must go he
// shows the next move (hoist, lower, swing left/right, boom up/down, stop, emergency stop, done). The operator's
// levers are checked against it: moving while he shows STOP, or the hoist against his signal, counts as ignored.
import { radius, tipWorld, type Crane } from './crane';

export type Sign = 'hoist' | 'lower' | 'swingL' | 'swingR' | 'boomUp' | 'boomDown' | 'stop' | 'estop' | 'done' | 'none';
export const SIGN_TEXT: Record<Sign, string> = {
  hoist: 'NAIK',
  lower: 'TURUN',
  swingL: 'SWING KIRI',
  swingR: 'SWING KANAN',
  boomUp: 'BOOM NAIK',
  boomDown: 'BOOM TURUN',
  stop: 'STOP',
  estop: 'STOP DARURAT!',
  done: 'SELESAI 👍',
  none: '',
};

export const sig = { cur: 'none' as Sign, bad: 0, ignored: 0, target: { x: 0, y: 0, z: 0 } };

/** Where the hook should go next, and whether that is the load to pick up (false) or its destination (true). */
function goal(c: Crane) {
  if (c.attached >= 0) {
    const L = c.loads[c.attached];
    const d = L.def.dest;
    return { x: d.x, z: d.z, y: d.y + L.def.size[1] + 2.5, carrying: true, L };
  }
  const L = c.loads[c.target];
  if (!L) return null;
  return { x: L.x, z: L.z, y: L.y + L.def.size[1] + 2.5, carrying: false, L };
}

/** The signal the operator should be shown now. */
export function signalFor(c: Crane): Sign {
  if (c.failed) return 'estop';
  if (c.pct >= 0.97 || c.lockout) return 'estop';
  const g = goal(c);
  if (!g) return 'none';
  const L = g.L;
  if (c.attached >= 0 && L.placed) return c.take > 0.05 ? 'lower' : 'done';
  if (c.attached >= 0 && L.state === 'rest' && !L.placed) return 'hoist';
  const hx = c.hook.x;
  const hz = c.hook.z;
  const off = Math.hypot(g.x - hx, g.z - hz);
  // a carried load first goes up clear of things before it travels
  if (g.carrying && L.y < g.y - 2.5 + 1.5 && off > 1.5) return 'hoist';
  if (off > 0.8) {
    // which way: radius in or out first (boom), then swing
    const rNow = radius(c);
    const rWant = Math.hypot(g.x - c.x, g.z - c.z);
    if (Math.abs(rWant - rNow) > 0.8) return rWant < rNow ? 'boomUp' : 'boomDown';
    // operator faces the boom: right is (−dz, dx) of the boom's direction on the ground
    const t = tipWorld(c);
    const dx = t.x - c.x;
    const dz = t.z - c.z;
    const side = (g.x - hx) * -dz + (g.z - hz) * dx;
    return side > 0 ? 'swingR' : 'swingL';
  }
  // over the spot: down to it, then stop
  if (g.carrying) return L.y - L.def.dest.y > 0.25 ? 'lower' : 'stop';
  return c.hook.y > g.y - 1 ? 'lower' : 'stop';
}

/** Update the signal and check the levers against it (dt in s). */
export function stepSignals(c: Crane, dt: number) {
  const s = signalFor(c);
  sig.cur = s;
  const moving = Math.max(Math.abs(c.swingLever), Math.abs(c.luffLever), Math.abs(c.teleLever), Math.abs(c.hoistLever)) > 0.3;
  const against = (s === 'stop' || s === 'estop') ? moving : s === 'hoist' ? c.hoistLever < -0.3 : s === 'lower' ? c.hoistLever > 0.3 : false;
  sig.bad = against ? sig.bad + dt : 0;
  if (sig.bad > 1.2) {
    sig.ignored++;
    sig.bad = -3; // one count per offence, then a pause
    return true;
  }
  return false;
}
