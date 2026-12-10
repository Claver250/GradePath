// Shared test helpers. Not a test file (no .test.js suffix).
import assert from 'node:assert/strict';
import * as A from '../../src/state/action.js';
import { emptyState } from '../../src/state/schema.js';

/** Freeze deeply, so any action that mutates its input throws. */
export function freeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) freeze(v);
  }
  return o;
}

/** Run an action on a frozen state; fail the test if it returned errors. */
export function apply(state, fn, ...args) {
  const r = fn(freeze(state), ...args);
  assert.deepEqual(r.errors, [], `${fn.name} returned errors`);
  return r.state;
}

/** Run an action that must fail; returns its errors. */
export function rejects(state, fn, ...args) {
  const s = freeze(state);
  const r = fn(s, ...args);
  assert.equal(r.state, s, `${fn.name} must return the same state when it fails`);
  assert.ok(r.errors.length > 0, `${fn.name}(${JSON.stringify(args)}) should fail`);
  for (const e of r.errors) {
    assert.equal(typeof e.field, 'string');
    assert.equal(typeof e.message, 'string');
  }
  return r.errors;
}

/** Walk a value and fail on NaN, Infinity, or "NaN"/"undefined" text. */
export function noBadValues(value, path = 'view') {
  if (typeof value === 'string') {
    assert.ok(!/NaN|undefined|Infinity/.test(value), `${path} = "${value}"`);
  } else if (typeof value === 'number') {
    assert.ok(Number.isFinite(value), `${path} = ${value}`);
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) noBadValues(v, `${path}.${k}`);
  }
}

/** Past results from the spec's worked examples: CGPA 3.80 over 60 units. */
export const withPast = () => apply(emptyState(), A.setQuickPast, { cgpa: 3.8, units: 60 });

/** A state with something in every part. */
export function sample() {
  let s = withPast();
  s = apply(s, A.addPlanCourse, { name: 'Maths', units: 3, grade: 'A' });
  s = apply(s, A.addPlanCourse, { name: 'Elective', units: 2, grade: 'C', type: 'elective' });
  s = apply(s, A.setTargetClass, 'First Class');
  s = apply(s, A.addExamPart, { name: 'Tests', weight: 30, score: 24, max: 30 });
  s = apply(s, A.addExamPart, { name: 'Exam', weight: 70, max: 70 });
  s = apply(s, A.setFreeHours, 20);
  s = apply(s, A.completeSetup);
  return s;
}

/** In-memory stand-in for localStorage. */
export function memoryStore(initial = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    raw: m,
  };
}

/** A storage that throws on every call, like blocked or full storage. */
export const throwingStore = {
  getItem() { throw new Error('SecurityError'); },
  setItem() { throw new Error('QuotaExceededError'); },
  removeItem() { throw new Error('SecurityError'); },
};
