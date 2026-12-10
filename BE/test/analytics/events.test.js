// Tests for src/analytics/events.js and the public API in src/app.js.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { track, setAnalyticsSender, cleanProps, umamiSender, EVENTS } from '../../src/analytics/events.js';
import * as core from '../../src/app.js';

afterEach(() => setAnalyticsSender(null));

function collect() {
  const sent = [];
  setAnalyticsSender((name, props) => sent.push([name, props]));
  return sent;
}

test('the five events from the guide, with their allowed props', () => {
  assert.deepEqual(Object.keys(EVENTS), ['setup_completed', 'history_saved', 'plan_created', 'target_solved', 'exam_calculated']);
  assert.ok(Object.isFrozen(EVENTS));
});

test('nothing is sent until a sender is connected', () => {
  assert.equal(track('plan_created'), false);
});

test('allowed events go through with allowed props only', () => {
  const sent = collect();
  assert.equal(track('setup_completed', { scale: '5.0', cgpa: 3.8 }), true);
  track('history_saved', { mode: 'full', grades: ['A', 'B'] });
  track('target_solved', { status: 'needed', needed: 4.8 });
  track('plan_created', { courseName: 'Maths' });
  track('exam_calculated');
  assert.deepEqual(sent, [
    ['setup_completed', { scale: '5.0' }],
    ['history_saved', { mode: 'full' }],
    ['target_solved', { status: 'needed' }],
    ['plan_created', {}],
    ['exam_calculated', {}],
  ]);
});

test('unknown events are ignored, including object built-ins', () => {
  const sent = collect();
  for (const name of ['grade_entered', 'toString', '__proto__', 'constructor', '']) {
    assert.equal(track(name, { grade: 'A' }), false);
  }
  assert.deepEqual(sent, []);
});

test('a prop with a value outside its list is dropped', () => {
  const sent = collect();
  track('target_solved', { status: '4.80' });
  track('setup_completed', { scale: 5 });
  assert.deepEqual(sent, [['target_solved', {}], ['setup_completed', {}]]);
});

test('cleanProps never lets anything else through', () => {
  for (const [name, allowed] of Object.entries(EVENTS)) {
    const bad = Object.fromEntries(Object.keys(allowed).map((k) => [k, 'bad']));
    assert.deepEqual(cleanProps(name, { anything: 1, ...bad }), {});
  }
  assert.deepEqual(cleanProps('target_solved', null), {});
  assert.deepEqual(cleanProps('target_solved', 'secured'), {});
});

test('a failing sender never breaks the app', () => {
  setAnalyticsSender(() => { throw new Error('network'); });
  assert.equal(track('plan_created'), false);
});

test('setAnalyticsSender(null) or a non-function disconnects', () => {
  const sent = collect();
  setAnalyticsSender('not a function');
  assert.equal(track('plan_created'), false);
  assert.deepEqual(sent, []);
});

test('umamiSender calls window.umami when present, and does nothing otherwise', () => {
  const calls = [];
  umamiSender('plan_created', {}); // no Umami loaded: no throw
  globalThis.umami = { track: (...a) => calls.push(a) };
  try {
    umamiSender('plan_created', {});
    umamiSender('target_solved', { status: 'secured' });
  } finally {
    delete globalThis.umami;
  }
  assert.deepEqual(calls, [['plan_created'], ['target_solved', { status: 'secured' }]]);
});

test('track + umamiSender end to end', () => {
  const calls = [];
  globalThis.umami = { track: (...a) => calls.push(a) };
  try {
    setAnalyticsSender(umamiSender);
    track('history_saved', { mode: 'quick', cgpa: 3.8 });
  } finally {
    delete globalThis.umami;
  }
  assert.deepEqual(calls, [['history_saved', { mode: 'quick' }]]);
});

// ---------- public API ----------

test('index exports the full contract from the guide', () => {
  for (const name of ['load', 'save', 'deleteAll', 'derive', 'track', 'setAnalyticsSender', 'umamiSender', 'emptyState', 'SCALE_5', 'SCALE_4', 'fmt']) {
    assert.ok(name in core, `missing export ${name}`);
  }
  for (const name of ['addPlanCourse', 'setQuickPast', 'chooseScalePreset', 'setTargetClass', 'addExamPart', 'completeSetup']) {
    assert.equal(typeof core.actions[name], 'function', `missing action ${name}`);
  }
});
