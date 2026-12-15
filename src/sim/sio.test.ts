import { describe, expect, it } from 'vitest';
import { setModel } from './spec';
setModel('linkbelt');
import { BLOCK, COURSE, P2H_ITEMS, QUIZ, applySio, newExam, p2hScore, praktikScore, quizScore, sio, startPraktik, stepSio, total } from './sio';
import { create } from './crane';
import { LOADS, OBSTACLES } from './site';

applySio();

describe('SIO practice exam', () => {
  it('puts the test block, the gates and the crane on the course', () => {
    expect(LOADS).toEqual([BLOCK]);
    expect(OBSTACLES.filter((o) => o.id?.startsWith('palang')).length).toBe(2);
    const c = create();
    expect(c.x).toBeCloseTo(COURSE.crane.x);
    expect(c.loads[0].def.id).toBe('ujiblok');
  });
  it('P2H: every exam has a critical defect; finding all and refusing the crane scores 100', () => {
    for (let i = 0; i < 20; i++) {
      newExam();
      expect([...sio.defects].some((id) => P2H_ITEMS.find((p) => p.id === id)!.critical)).toBe(true);
    }
    for (const p of P2H_ITEMS) sio.marks.set(p.id, sio.defects.has(p.id));
    sio.fit = false;
    expect(p2hScore()).toBe(100);
    sio.fit = true; // working a crane with a critical defect
    expect(p2hScore()).toBe(80);
  });
  it('theory: answers scored against the key', () => {
    sio.answers = QUIZ.map((q) => q.ok);
    expect(quizScore()).toBe(100);
    sio.answers = QUIZ.map((q) => (q.ok + 1) % q.a.length);
    expect(quizScore()).toBe(0);
  });
  it('practical: gates passed low and between the posts count; over the bar is missed; the set block finishes', () => {
    newExam();
    const c = create();
    startPraktik(c);
    const L = c.loads[0];
    Object.assign(c.hook, { x: COURSE.gates[0].x, y: 6, z: COURSE.gates[0].z });
    Object.assign(L, { state: 'air', x: COURSE.gates[0].x, z: COURSE.gates[0].z, y: 1.5 });
    expect(stepSio(c)).toMatch(/Gerbang 1 dilewati/);
    Object.assign(L, { x: COURSE.gates[1].x, y: 6 });
    expect(stepSio(c)).toMatch(/TIDAK/);
    expect(sio.gate).toBe(2);
    expect(sio.missed).toBe(1);
    Object.assign(L, { state: 'rest', placed: true });
    c.attached = -1;
    stepSio(c);
    expect(sio.stage).toBe('hasil');
    expect(praktikScore(c)).toBeLessThan(100);
    sio.answers = QUIZ.map((q) => q.ok);
    expect(total(c)).toBeGreaterThan(0);
  });
});
