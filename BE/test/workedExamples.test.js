// Runs every worked example from the spec through the same path the app uses:
// student inputs → actions → derive(state) → the text each screen shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../src/state/action.js';
import { derive } from '../src/state/selector.js';
import { emptyState } from '../src/state/schema.js';
import { round2 } from '../src/calc/format.js';
import { workedExamples } from './fixtures/example.js';
import { apply, noBadValues } from './state/helper.js';

/** Turn an example's `given` into a state, using only actions. */
function build(given) {
  let s = emptyState();
  if (given.quickPast) s = apply(s, A.setQuickPast, given.quickPast);
  for (const c of given.pastCourses ?? []) s = apply(s, A.addPastCourse, c);
  for (const c of given.plan ?? []) s = apply(s, A.addPlanCourse, c);
  if (given.semesterUnits != null) s = apply(s, A.setSemesterUnits, given.semesterUnits);
  if (given.targetCGPA != null) s = apply(s, A.setTargetCGPA, given.targetCGPA);
  for (const p of given.examParts ?? []) s = apply(s, A.addExamPart, p);
  return s;
}

/** Compare the parts of the view each example's `expect` mentions. */
function check({ given, expect }, v) {
  const e = expect;
  // Home
  if ('cgpa' in e) assert.equal(v.home.cgpaText, e.cgpa, 'CGPA');
  if ('units' in e) assert.equal(v.home.units, e.units, 'units');
  if ('pastMode' in e) assert.equal(v.home.pastMode, e.pastMode, 'past mode');
  if ('hasPast' in e) assert.equal(v.home.hasPast, e.hasPast, 'hasPast');
  if ('nextClass' in e) assert.equal(v.home.nextClass, e.nextClass, 'next class');
  if ('gap' in e) assert.equal(v.home.gapText, e.gap, 'gap');
  // Plan
  if ('semesterGPA' in e) assert.equal(v.plan.semesterGPAText, e.semesterGPA, 'semester GPA');
  if ('projectedCGPA' in e) assert.equal(v.plan.projectedCGPAText, e.projectedCGPA, 'projected CGPA');
  if ('totalUnits' in e) assert.equal(v.plan.totalUnits, e.totalUnits, 'total units');
  if ('hours' in e) assert.deepEqual(v.plan.courses.map((c) => c.hoursText), e.hours, 'study hours');
  if ('totalHours' in e) assert.equal(v.plan.study.totalText, e.totalHours, 'total hours');
  // Elective
  if ('diff' in e) {
    const el = v.plan.courses[0].elective;
    assert.deepEqual([el.withText, el.withoutText, el.diffText], [e.with, e.without, e.diff], 'elective');
  }
  // Target
  if ('status' in e) assert.equal(v.target.status, e.status, 'target status');
  if ('neededGPA' in e) assert.equal(v.target.neededText, e.neededGPA, 'needed GPA');
  if ('maxCGPA' in e) assert.equal(v.target.maxCGPAText, e.maxCGPA, 'highest possible CGPA');
  if ('exampleSets' in e) assert.equal(v.target.examples.length, e.exampleSets, 'example sets');
  if ('firstExample' in e) {
    assert.deepEqual(v.target.examples[0].grades.map((g) => g.grade), e.firstExample, 'first example set');
  }
  // Exam
  if ('earned' in e) assert.equal(v.exam.earnedText, e.earned, 'marks earned');
  for (const [grade, want] of Object.entries(e.grades ?? {})) {
    const got = v.exam.results.find((r) => r.grade === grade);
    assert.ok(got, `grade ${grade} missing`);
    assert.equal(got.status, want.status, `${grade} status`);
    if ('marks' in want) assert.equal(round2(got.marksNeeded), want.marks, `${grade} marks needed`);
    if ('percent' in want) assert.equal(got.percentText, want.percent, `${grade} % needed`);
  }
  assert.ok(given, 'example has a starting point');
}

test('there are 14 worked examples, numbered 1 to 14', () => {
  assert.deepEqual(workedExamples.map((x) => x.n), Array.from({ length: 14 }, (_, i) => i + 1));
});

for (const example of workedExamples) {
  test(`Ex ${example.n}: ${example.checks}`, () => {
    const v = derive(build(example.given));
    noBadValues(v);
    check(example, v);
  });
}
