// Tests for src/storage/storage.js and src/storage/migrate.js: saving, loading,
// deleting, upgrading old data and repairing damaged data. Never throws.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, save, deleteAll, KEY } from '../../src/storage/storage.js';
import { migrate, repair, MIGRATIONS } from '../../src/storage/migrate.js';
import * as A from '../../src/state/action.js';
import { derive } from '../../src/state/selector.js';
import { emptyState, VERSION } from '../../src/state/schema.js';
import { sample, memoryStore, throwingStore, noBadValues } from '../state/helper.js';

// ---------- load / save ----------

test('the storage key matches the guide', () => {
  assert.equal(KEY, 'gradepath:v1');
});

test('nothing saved → empty state', () => {
  assert.deepEqual(load(memoryStore()), emptyState());
});

test('save then load gives back the same state and the same screens', () => {
  const store = memoryStore();
  const s = sample();
  assert.equal(save(s, store), true);
  assert.ok(store.raw.has(KEY));
  const back = load(store);
  assert.deepEqual(back, s);
  assert.deepEqual(derive(back), derive(s));
});

test('saving again replaces the old data', () => {
  const store = memoryStore();
  save(sample(), store);
  const s = A.completeSetup(emptyState()).state;
  save(s, store);
  assert.deepEqual(load(store), s);
});

test('a custom scale round-trips', () => {
  const store = memoryStore();
  let s = A.chooseScalePreset(sample(), '4.0').state;
  s = A.updateGrade(s, 'A', { points: 5 }).state;
  save(s, store);
  const back = load(store);
  assert.equal(back.scale.id, 'custom');
  assert.equal(back.scale.top, 5);
  assert.deepEqual(back, s);
});

test('corrupt or unusable data → empty state, no throw', () => {
  for (const raw of ['{not json', '"a string"', 'null', '[1,2]', '42', '']) {
    assert.deepEqual(load(memoryStore({ [KEY]: raw })), emptyState(), `raw = ${raw}`);
  }
});

test('blocked or full storage never throws', () => {
  assert.deepEqual(load(throwingStore), emptyState());
  assert.equal(save(sample(), throwingStore), false);
  assert.deepEqual(deleteAll(throwingStore), emptyState());
});

test('no storage at all (null, or no localStorage here) → still works', () => {
  assert.deepEqual(load(null), emptyState());
  assert.equal(save(sample(), null), false);
  assert.deepEqual(load(), emptyState()); // Node has no localStorage
  assert.equal(save(sample()), false);
  assert.deepEqual(deleteAll(), emptyState());
});

test('a state that cannot be turned into JSON returns false', () => {
  const s = sample();
  const loop = { ...s };
  loop.self = loop;
  assert.equal(save(loop, memoryStore()), false);
});

// ---------- deleteAll ----------

test('deleteAll removes the data and returns an empty state', () => {
  const store = memoryStore();
  save(sample(), store);
  const fresh = deleteAll(store);
  assert.deepEqual(fresh, emptyState());
  assert.equal(store.raw.has(KEY), false);
  assert.deepEqual(load(store), emptyState());
});

test('deleteAll overwrites the data when removing fails', () => {
  const store = memoryStore();
  save(sample(), store);
  store.removeItem = () => { throw new Error('nope'); };
  deleteAll(store);
  assert.deepEqual(load(store), emptyState());
  assert.ok(!store.raw.get(KEY).includes('Maths'));
});

test('deleteAll returns a fresh object each time', () => {
  assert.notEqual(deleteAll(memoryStore()), deleteAll(memoryStore()));
});

// ---------- migrate ----------

test('data with no version is upgraded to the current version', () => {
  const s = sample();
  const { version, ...old } = s;
  const store = memoryStore({ [KEY]: JSON.stringify(old) });
  assert.deepEqual(load(store), s);
  assert.equal(migrate(old).version, VERSION);
});

test('migration steps run in order and stamp each version', () => {
  const steps = { 1: (d) => ({ ...d, a: 1 }), 2: (d) => ({ ...d, b: d.a + 1 }) };
  assert.deepEqual(migrate({ version: 1 }, 3, steps), { version: 3, a: 1, b: 2 });
});

test('current-version data passes through unchanged', () => {
  const s = sample();
  assert.deepEqual(migrate(s), s);
});

test('a missing step means the data cannot be used', () => {
  assert.equal(migrate({ version: 1 }, 3, { 1: (d) => d }), null);
});

test('non-objects cannot be migrated', () => {
  for (const raw of [null, 'x', 3, [1]]) assert.equal(migrate(raw), null);
});

test('data from a newer app version keeps what fits', () => {
  const s = { ...sample(), version: VERSION + 5, futureField: true };
  const out = repair(migrate(s));
  assert.equal(out.version, VERSION);
  assert.equal(out.plan.length, 2);
  assert.equal('futureField' in out, false);
});

test('MIGRATIONS covers every version below the current one', () => {
  for (let v = 0; v < VERSION; v++) assert.equal(typeof MIGRATIONS[v], 'function', `missing step ${v}`);
});

// ---------- repair ----------

test('repair of nothing is an empty state', () => {
  assert.deepEqual(repair(undefined), emptyState());
  assert.deepEqual(repair({}), { ...emptyState() });
});

test('repair fixes wrong types and drops junk entries', () => {
  const s = repair({
    version: 1,
    setupDone: 'yes',
    scale: { grades: [{ letter: 'A', min: 70 }], levels: 'x' },
    past: { quick: { cgpa: '3.8', units: 60 }, courses: [null, { name: 5, units: -2, grade: 'A' }] },
    plan: [{ id: 'p1', units: 2.5, type: 'weird', difficulty: 'extreme', grade: 7 }, 'junk'],
    target: { cgpa: NaN, className: 3 },
    exam: { parts: [{ id: 'e1', weight: '30', score: 'x' }] },
    freeHours: 'lots',
  });
  assert.equal(s.setupDone, false);
  assert.equal(s.scale.id, '5.0'); // unusable scale → default
  assert.deepEqual(s.past.quick, { cgpa: null, units: 60, scaleTop: null });
  assert.equal(s.past.courses.length, 1);
  assert.deepEqual([s.past.courses[0].name, s.past.courses[0].units], ['', 0]);
  assert.equal(typeof s.past.courses[0].id, 'string');
  assert.equal(s.plan.length, 1);
  assert.deepEqual(
    [s.plan[0].id, s.plan[0].units, s.plan[0].type, s.plan[0].difficulty, s.plan[0].grade],
    ['p1', 0, 'core', 'medium', ''],
  );
  assert.deepEqual(s.target, { cgpa: null, className: null, semesterUnits: null });
  assert.deepEqual(s.exam.parts[0], { id: 'e1', name: '', weight: 0, score: null, max: null });
  assert.equal(s.freeHours, null);
  noBadValues(derive(s));
});

test('repair keeps a valid custom scale and recomputes top and lowest pass', () => {
  const s = repair({
    scale: {
      id: 'custom', top: 99, lowestPass: 'Z',
      grades: [{ letter: 'P', min: 50, points: 1 }, { letter: 'H', min: 80, points: 3 }, { letter: 'F', min: 0, points: 0 }],
      levels: [{ name: 'Pass', min: 1 }, { name: 'Honours', min: 2.5 }],
    },
  });
  assert.equal(s.scale.top, 3);
  assert.equal(s.scale.lowestPass, 'P');
  assert.deepEqual(s.scale.grades.map((g) => g.letter), ['H', 'P', 'F']);
  assert.deepEqual(s.scale.levels.map((l) => l.name), ['Honours', 'Pass']);
});

test('a scale with no grade worth points falls back to the default', () => {
  const s = repair({ scale: { id: 'custom', grades: [{ letter: 'F', min: 0, points: 0 }], levels: [] } });
  assert.equal(s.scale.id, '5.0');
});

test('a course with a lost grade loads as flagged, not as an error', () => {
  const store = memoryStore();
  const s = sample();
  save({ ...s, plan: [{ ...s.plan[0], grade: 'Q' }] }, store);
  const v = derive(load(store));
  assert.equal(v.plan.flaggedCount, 1);
  noBadValues(v);
});

// ---------- v1 → v2 (review item 2) ----------

function v1(state) {
  // What a version 1 save looked like: no scaleTop on quick entry.
  const { scaleTop, ...quick } = state.past.quick;
  return { ...state, version: 1, past: { ...state.past, quick } };
}

test('v1 data: quick entry gets the top of the scale it was saved with', () => {
  const s = sample(); // 5.0 scale, CGPA 3.80 over 60 units
  const store = memoryStore({ [KEY]: JSON.stringify(v1(s)) });
  const back = load(store);
  assert.equal(back.version, 2);
  assert.equal(back.past.quick.scaleTop, 5);
  assert.deepEqual(back, s);
  assert.equal(derive(back).home.cgpaText, '3.80');
});

test('v1 data on the 4.0 scale keeps working', () => {
  let s = A.chooseScalePreset(emptyState(), '4.0').state;
  s = A.setQuickPast(s, { cgpa: 3.2, units: 60 }).state;
  const back = load(memoryStore({ [KEY]: JSON.stringify(v1(s)) }));
  assert.equal(back.past.quick.scaleTop, 4);
  assert.equal(derive(back).home.cgpaText, '3.20');
});

test('v1 bug case: 4.35 saved on a 4.0 scale is caught after upgrading', () => {
  // A v1 user who switched 5.0 → 4.0 after typing 4.35: v1 kept it as is.
  let s = A.setQuickPast(emptyState(), { cgpa: 4.35, units: 90 }).state;
  s = A.chooseScalePreset(s, '4.0').state;
  const old = v1(s); // saved on 4.0 with no record of the 5.0 scale
  const v = derive(load(memoryStore({ [KEY]: JSON.stringify(old) })));
  assert.equal(v.home.cgpaText, '–');
  assert.equal(v.home.quickNeedsUpdate, true);
  assert.equal(v.home.quickNeedsUpdateText, 'Your CGPA was entered on a different scale. Enter it again for the 4.0 scale.');
});

test('v1 data with no quick CGPA migrates to scaleTop null', () => {
  const back = load(memoryStore({ [KEY]: JSON.stringify(v1(emptyState())) }));
  assert.deepEqual(back, emptyState());
});
