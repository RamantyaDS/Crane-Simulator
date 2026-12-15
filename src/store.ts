import { create as createStore } from 'zustand';
import * as sim from './sim/crane';
import { create as createCrane, step, type Crane } from './sim/crane';
import { WEATHER } from './scene/weatherMode';
/** The session's weather sets the mean wind (berangin: strong and gusty). */
const weatherWind = (c: Crane) => {
  if (WEATHER === 'berangin') c.windSet = c.wind = 9;
  else if (WEATHER === 'hujan') c.windSet = c.wind = 5;
  return c;
};
import * as convoy from './sim/convoy';
import { initConvoy, stepConvoy } from './sim/convoy';
import * as kilang from './sim/kilang';
import { initKilang, stepKilang } from './sim/kilang';
import { CITY, KILANG, PUSAT, SIO } from './sim/map';
import * as sioMod from './sim/sio';
import { newExam, stepSio } from './sim/sio';
import * as jobs from './sim/jobs';
import { initJobs, stepJobs } from './sim/jobs';
import { stepTraffic } from './sim/traffic';

// Simulation state, mutated in place every frame; `tick` bumps so React panels refresh at a modest rate.
export const cr: Crane = weatherWind(createCrane());
if (CITY) initConvoy(cr);
if (KILANG) initKilang(cr);
if (PUSAT) initJobs();
if (SIO) newExam();
if (import.meta.env.DEV) Object.assign(globalThis, { cr, sim, convoy, kilang, jobs, sioMod });

export type CamMode = 'orbit' | 'cab' | 'hook' | 'rigger' | 'top';
export type Mode = 'drive' | 'crane';

interface UI {
  tick: number;
  cam: CamMode;
  mode: Mode;
  help: boolean;
  started: boolean;
  panel: boolean;
  chart: boolean;
  toast: string;
  toastUntil: number;
  bump: () => void;
  set: (p: Partial<Omit<UI, 'bump' | 'set'>>) => void;
}

const narrow = typeof innerWidth === 'number' && innerWidth < 760;

export const useUI = createStore<UI>((set) => ({
  tick: 0,
  cam: 'orbit',
  mode: 'drive',
  help: false,
  started: false,
  panel: !narrow,
  chart: false,
  toast: '',
  toastUntil: 0,
  bump: () => set((s) => ({ tick: s.tick + 1 })),
  set: (p) => set(p),
}));

export function toast(msg: string, ms = 5000) {
  useUI.getState().set({ toast: msg, toastUntil: performance.now() + ms });
}

const listeners = new Set<(e: string) => void>();
export function onEvent(f: (e: string) => void) {
  listeners.add(f);
  return () => void listeners.delete(f);
}

/** Advances the simulation with fixed 10 ms steps. */
export function advance(dt: number) {
  const total = Math.min(dt, 0.1);
  if (!(total > 0)) return; // a zero frame time would divide by zero in the hook velocities
  const n = Math.max(1, Math.ceil(total / 0.01));
  for (let i = 0; i < n; i++) {
    step(cr, total / n);
    if (CITY) stepConvoy(cr, total / n);
    if (KILANG) stepKilang(cr, total / n);
  }
  if (SIO) {
    const m = stepSio(cr);
    if (m) toast(m, 4000);
  }
  if (PUSAT) {
    stepTraffic(total, cr);
    const m = stepJobs(cr);
    if (m) toast(m, 6000);
  }
  if (cr.events.length) for (const e of cr.events.splice(0)) for (const f of listeners) f(e);
  if (cr.msg) {
    toast(cr.msg);
    cr.msg = '';
  }
}

export function resetAll() {
  // keep the load objects (the scene holds them) and refresh their state
  const keep = cr.loads;
  const fresh = weatherWind(createCrane());
  fresh.loads.forEach((l, i) => Object.assign(keep[i], l));
  Object.assign(cr, fresh, { loads: keep });
  if (CITY) initConvoy(cr);
  if (KILANG) initKilang(cr);
  useUI.getState().set({ mode: 'drive' });
  useUI.getState().bump();
}
if (import.meta.env.DEV) Object.assign(globalThis, { advance, useUI });
