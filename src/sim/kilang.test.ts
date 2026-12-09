import { describe, expect, it } from 'vitest';
import { SPEC, setModel } from './spec';
setModel('sany');
import { create, radius, resetHook, setCounterweight, startEngine, step, tipWorld, type Crane } from './crane';
import { LIFT_LIMIT, MATS, RAISE_LIMIT, SOIL, SPOTS, applyKilang, groundCheck, initKilang, kl, planChecks, planDeviations, signPlan, skipCrew, stepKilang, toggleTray, waitWind, windAt } from './kilang';

const PLAN_CW = 2000;
/** Fill in and sign the lift plan (the good one by default). */
function plan(c: Crane, mat: (typeof MATS)[number]['id'], over: Partial<typeof kl.plan> = {}) {
  Object.assign(kl.plan, { mat, spot: 1, cw: PLAN_CW, hour: 14 }, over);
  signPlan(c);
}

applyKilang();

const run = (c: Crane, s: number, each?: (c: Crane) => void) => {
  for (let t = 0; t < s && !c.failed; t += 0.01) {
    each?.(c);
    step(c, 0.01);
    stepKilang(c, 0.01);
    c.msg = '';
  }
};
const reactor = (c: Crane) => c.loads.find((l) => l.def.id === 'reactor')!;

function setRadius(c: Crane, r: number) {
  let lo = SPEC.angleMin;
  let hi = SPEC.angleMax;
  for (let i = 0; i < 40; i++) {
    c.angle = (lo + hi) / 2;
    if (radius(c) > r) lo = c.angle;
    else hi = c.angle;
  }
}

/** Move slew and radius to a target over time (as the operator would), the hook following. */
function moveTo(c: Crane, slew: number, r: number, s = 60) {
  const s0 = c.slew;
  const a0 = c.angle;
  setRadius(c, r);
  const a1 = c.angle;
  c.angle = a0;
  const n = Math.round(s / 0.01);
  for (let i = 1; i <= n && !c.failed; i++) {
    const k = i / n;
    c.slew = s0 + (slew - s0) * k;
    c.angle = a0 + (a1 - a0) * k;
    step(c, 0.01);
    stepKilang(c, 0.01);
    c.msg = '';
  }
  run(c, 20);
}

/** Mats laid, boom built and raised, at the lift spot with the plan's ballast, hook over the lying top trunnions. */
function atPad(mat: (typeof MATS)[number]['id'] = 'baja2', cw = PLAN_CW) {
  const c = create();
  initKilang(c);
  startEngine(c);
  run(c, 3);
  plan(c, mat);
  skipCrew(c);
  run(c, 0.1);
  skipCrew(c);
  run(c, 0.1);
  kl.clock = 14;
  c.angle = (72 * Math.PI) / 180;
  run(c, 0.1);
  Object.assign(c, SPOTS[1], { slew: 0 });
  run(c, 0.5);
  setCounterweight(c, cw);
  run(c, 30);
  const R = reactor(c);
  const top = { x: R.x + Math.sin(R.yaw) * 39, z: R.z + Math.cos(R.yaw) * 39 };
  c.slew = Math.atan2(top.x - c.x, top.z - c.z) - c.heading;
  setRadius(c, Math.hypot(top.x - c.x, top.z - c.z));
  run(c, 1);
  const tip = tipWorld(c);
  c.drum = c.length + SPEC.headLen + 2 + (tip.y - (R.y + 10.5) - 2) * c.parts;
  resetHook(c);
  run(c, 4); // the riggers fit the lifting beam
  return c;
}

describe('Misi Kilang', () => {
  it('starts with the boom on its cribbing behind the crane, the reactor alone', () => {
    const c = create();
    initKilang(c);
    expect(kl.phase).toBe('rencana');
    expect(c.loads.map((l) => l.def.id)).toEqual(['reactor']);
    expect(tipWorld(c).y).toBeLessThan(6);
    expect(tipWorld(c).z).toBeLessThan(c.z - 90);
    expect(windAt(12.2)).toBeGreaterThan(LIFT_LIMIT + 2);
    expect(windAt(8)).toBeLessThan(RAISE_LIMIT - 3);
  });

  it('the lift plan: only the right mats, spot, ballast and hour pass every check', () => {
    const c = create();
    initKilang(c);
    const fails = (over: Partial<typeof kl.plan>) => {
      Object.assign(kl.plan, { mat: 'baja2', spot: 1, cw: PLAN_CW, hour: 14 }, over);
      return planChecks(c).filter((x) => !x.ok).map((x) => x.label);
    };
    expect(fails({})).toEqual([]);
    expect(fails({ mat: 'baja1' })).toEqual(['Tanah']);
    expect(fails({ spot: 0 })).toEqual(['Kapasitas']); // the pick at 29 m
    expect(fails({ spot: 2 })).toEqual(['Kapasitas']); // the set at 28 m
    expect(fails({ cw: 1500 })).toEqual(['Kapasitas']);
    expect(fails({ cw: 3000 })).toEqual(['Tray superlift']);
    expect(fails({ hour: 11 })).toEqual(['Jadwal', 'Angin']);
    // the crane is left where it was
    expect(c.x).toBe(0);
    expect(c.z).toBe(-160);
    // signed with red items: counted against the score
    fails({ cw: 3000 });
    signPlan(c);
    expect(kl.plan.faults).toBe(1);
    expect(kl.phase).toBe('pasang');
  });

  it('without mats the soft fill gives way', () => {
    const c = create();
    initKilang(c);
    startEngine(c);
    run(c, 3);
    plan(c, 'none');
    run(c, 120);
    expect(c.failed).toBe('ground');
  });

  it('raising the boom: held back in strong wind, fine on mats, then walks', () => {
    const c = create();
    initKilang(c);
    startEngine(c);
    run(c, 3);
    plan(c, 'kayu');
    skipCrew(c);
    run(c, 0.1);
    skipCrew(c);
    run(c, 0.1);
    expect(kl.phase).toBe('naik');
    kl.clock = 12.2;
    c.wind = windAt(12.2);
    const a0 = c.angle;
    run(c, 5, (c) => (c.luffLever = 1));
    expect(c.angle).toBe(a0);
    waitWind(c);
    expect(c.wind).toBeLessThan(RAISE_LIMIT);
    run(c, 600, (c) => (c.luffLever = kl.phase === 'naik' ? 1 : 0));
    expect(c.failed).toBe('');
    expect(kl.phase).toBe('jalan');
    expect(groundCheck(c).soil).toBeLessThan(SOIL);
  });

  it('the superlift tray: refused with too little on the hook, and with more ballast than the plan', () => {
    const c = atPad('baja2', 3000);
    expect(c.attached).toBe(0);
    run(c, 30, (c) => (c.hoistLever = 0.3));
    c.hoistLever = 0;
    toggleTray(c);
    expect(kl.trayCmd).toBe(0);
  });

  function liftToFoundation() {
    const c = atPad();
    const R = reactor(c);
    expect(c.attached).toBe(0);
    // take up the weight
    run(c, 30, (c) => (c.hoistLever = c.take < 0.49 ? 0.3 : 0));
    c.hoistLever = 0;
    toggleTray(c);
    expect(kl.trayCmd).toBe(1);
    run(c, 11);
    expect(kl.trayH).toBe(1);
    // upend, slowing near vertical
    let t = 0;
    while ((R.up ?? 1) < 1 && t < 900 && !c.failed) {
      const up = R.up ?? 1;
      run(c, 0.5, (c) => (c.hoistLever = up < 0.6 ? 0.6 : up < 0.85 ? 0.25 : 0.08));
      t += 0.5;
    }
    c.hoistLever = 0;
    expect(c.failed).toBe('');
    expect(R.up).toBe(1);
    expect(kl.tail.on).toBe(true);
    run(c, 9);
    expect(kl.tail.on).toBe(false);
    // lift it clear, swing to the foundation, land it
    run(c, 40, (c) => (c.hoistLever = R.state !== 'air' || R.y < 2.5 ? 0.5 : 0));
    c.hoistLever = 0;
    expect(R.state).toBe('air');
    const d = R.def.dest;
    moveTo(c, Math.atan2(d.x - c.x, d.z - c.z) - c.heading, Math.hypot(d.x - c.x, d.z - c.z), 120);
    expect(c.failed).toBe('');
    run(c, 200, (c) => (c.hoistLever = R.state === 'air' ? -0.2 : 0));
    expect(R.placed).toBe(true);
    return c;
  }
  it('tandem upending: a steady hoist keeps the tailing rope plumb; the full lift needs the tray hung; set it down before the load comes off', () => {
    const c = liftToFoundation();
    const R = reactor(c);
    // slack off to about half, set the tray on its blocks, then slack off fully
    run(c, 60, (c) => (c.hoistLever = c.hookKg > 2200000 ? -0.05 : 0));
    toggleTray(c);
    run(c, 11);
    expect(kl.trayH).toBe(0);
    run(c, 60, (c) => (c.hoistLever = c.take > 0.01 ? -0.1 : 0));
    expect(c.failed).toBe('');
    // the riggers unhook: the mission is done
    run(c, 1);
    expect(R.placed).toBe(true);
    expect(kl.phase).toBe('selesai');
    expect(kl.plan.faults).toBe(0);
    expect(planDeviations()).toEqual([]);
  });

  it('slacking off with the tray still hanging tips the crane over backwards', () => {
    const c = liftToFoundation();
    run(c, 60, (c) => (c.hoistLever = -0.1));
    expect(c.failed).toBe('tipped');
  });

  it('a fast hoist near vertical leaves the tailing crane behind', () => {
    const c = atPad();
    const R = reactor(c);
    run(c, 30, (c) => (c.hoistLever = c.take < 0.49 ? 0.3 : 0));
    toggleTray(c);
    run(c, 11);
    run(c, 600, (c) => (c.hoistLever = (R.up ?? 1) < 1 ? 1 : 0));
    expect(c.failed).toBe('tail');
  });
});
