// Tests for src/state/selector.js: everything derive(state) returns for each
// screen, checked against the spec's worked examples, plus the text formatters.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../src/state/action.js';
import { derive, fmt1, signed2 } from '../../src/state/selector.js';
import { emptyState } from '../../src/state/schema.js';
import { apply, noBadValues, withPast, sample } from './helper.js';

// ---------- shape and safety ----------

test('derive returns one section per screen', () => {
  assert.deepEqual(Object.keys(derive(emptyState())), ['setupDone', 'home', 'past', 'plan', 'target', 'exam']);
});

test('Ex 14: an empty state shows "–" and no NaN anywhere', () => {
  const v = derive(emptyState());
  noBadValues(v);
  assert.equal(v.setupDone, false);
  assert.equal(v.home.cgpaText, '–');
  assert.equal(v.home.hasPast, false);
  assert.equal(v.home.pastMode, 'none');
  assert.equal(v.plan.needsPast, true);
  assert.equal(v.plan.isEmpty, true);
  assert.equal(v.plan.semesterGPAText, '–');
  assert.equal(v.target.status, 'needs-past');
  assert.equal(v.exam.status, 'empty');
});

test('a full sample state has no bad values', () => {
  noBadValues(derive(sample()));
});

test('derive does not change the state', () => {
  const s = sample();
  const before = JSON.stringify(s);
  derive(s);
  assert.equal(JSON.stringify(s), before);
});

// ---------- view.home ----------

test('home: CGPA, units, class and gap (Ex 13 style)', () => {
  const v = derive(withPast()).home;
  assert.deepEqual(
    [v.cgpaText, v.unitsText, v.pastMode, v.currentClass, v.nextClass, v.gapText],
    ['3.80', '60', 'quick', 'Second Class Upper', 'First Class', '0.70'],
  );
});

test('home: top class has no next class or gap', () => {
  const v = derive(apply(emptyState(), A.setQuickPast, { cgpa: 4.7, units: 30 })).home;
  assert.deepEqual([v.currentClass, v.nextClass, v.gap, v.gapText], ['First Class', null, null, '–']);
});

test('home: below Pass, next class is Pass', () => {
  const v = derive(apply(emptyState(), A.setQuickPast, { cgpa: 0.8, units: 30 })).home;
  assert.deepEqual([v.currentClass, v.nextClass, v.gapText], [null, 'Pass', '0.20']);
});

test('home: half-filled quick entry is not counted', () => {
  const v = derive(apply(emptyState(), A.setQuickPast, { cgpa: 3.2, units: null })).home;
  assert.deepEqual([v.hasPast, v.pastMode, v.cgpaText], [false, 'none', '–']);
});

// ---------- view.past ----------

test('Ex 2: full entry overrides quick; removing the last course switches back', () => {
  let s = withPast();
  for (const [units, grade] of [[3, 'A'], [3, 'B'], [2, 'C'], [2, 'D']]) {
    s = apply(s, A.addPastCourse, { name: 'X', units, grade });
  }
  let v = derive(s);
  assert.deepEqual([v.home.pastMode, v.past.mode, v.home.cgpaText], ['full', 'full', '3.70']);
  for (const c of s.past.courses) s = apply(s, A.removePastCourse, c.id);
  v = derive(s);
  assert.deepEqual([v.home.pastMode, v.home.cgpaText], ['quick', '3.80']);
  assert.deepEqual(v.past.quick, { cgpa: 3.8, units: 60, scaleTop: 5 });
});

test('past: a course whose grade was removed is flagged and left out', () => {
  let s = apply(emptyState(), A.addPastCourse, { name: 'P', units: 3, grade: 'C' });
  s = apply(s, A.addPastCourse, { name: 'Q', units: 3, grade: 'A' });
  s = apply(s, A.removeGrade, 'C');
  const v = derive(s);
  assert.equal(v.past.flaggedCount, 1);
  assert.deepEqual(v.past.courses.map((c) => c.flagged), [true, false]);
  assert.equal(v.home.cgpaText, '5.00');
});

// ---------- view.plan ----------

test('Ex 1: semester GPA and projected CGPA', () => {
  let s = withPast();
  s = apply(s, A.addPlanCourse, { name: 'Maths', units: 3, grade: 'A' });
  s = apply(s, A.addPlanCourse, { name: 'Physics', units: 4, grade: 'B' });
  s = apply(s, A.addPlanCourse, { name: 'Chem', units: 2, grade: 'C' });
  const v = derive(s).plan;
  assert.deepEqual([v.semesterGPAText, v.projectedCGPAText, v.totalUnits], ['4.11', '3.84', 9]);
  assert.deepEqual([v.needsPast, v.isEmpty], [false, false]);
  assert.equal(v.courses[0].name, 'Maths');
  assert.equal(v.courses[0].elective, null);
});

test('plan: per-course A / F impact; a bigger course moves CGPA more', () => {
  let s = withPast();
  s = apply(s, A.addPlanCourse, { name: 'Big', units: 4, grade: 'B' });
  s = apply(s, A.addPlanCourse, { name: 'Small', units: 2, grade: 'B' });
  const [big, small] = derive(s).plan.courses;
  assert.ok(big.ifA - big.ifF > small.ifA - small.ifF);
  assert.equal(big.ifAText, '3.88'); // (228 + 20 + 8) / 66
  assert.equal(big.ifFText, '3.58'); // (228 + 0 + 8) / 66
});

test('Ex 7 and 8: elective with / without', () => {
  let s = apply(withPast(), A.addPlanCourse, { name: 'Elective', units: 2, grade: 'A', type: 'elective' });
  let e = derive(s).plan.courses[0].elective;
  assert.deepEqual([e.withText, e.withoutText, e.diffText], ['3.84', '3.80', '+0.04']);
  s = apply(s, A.updatePlanCourse, s.plan[0].id, { grade: 'C' });
  e = derive(s).plan.courses[0].elective;
  assert.deepEqual([e.withText, e.withoutText, e.diffText], ['3.77', '3.80', '−0.03']);
  assert.match(derive(s).plan.electiveRule, /higher than your current CGPA/);
});

test('Ex 12: study hours and the free-hours warning', () => {
  let s = withPast();
  s = apply(s, A.addPlanCourse, { name: 'H', units: 4, grade: 'B', difficulty: 'hard' });
  s = apply(s, A.addPlanCourse, { name: 'E', units: 3, grade: 'B', difficulty: 'easy' });
  s = apply(s, A.addPlanCourse, { name: 'M', units: 3, grade: 'B', difficulty: 'medium' });
  let v = derive(s).plan;
  assert.deepEqual(v.courses.map((c) => c.hoursText), ['13.0', '6.0', '7.5']);
  assert.deepEqual([v.study.totalText, v.study.over, v.study.freeHours], ['26.5', false, null]);
  v = derive(apply(s, A.setFreeHours, 20)).plan;
  assert.equal(v.study.over, true);
  v = derive(apply(s, A.setFreeHours, 30)).plan;
  assert.equal(v.study.over, false);
});

test('plan: flagged courses after a scale switch, fixed by picking a grade', () => {
  let s = apply(withPast(), A.addPlanCourse, { name: 'Keep', units: 3, grade: 'A' });
  s = apply(s, A.addPlanCourse, { name: 'Lost E', units: 3, grade: 'E' });
  s = apply(s, A.chooseScalePreset, '4.0');
  let v = derive(s).plan;
  assert.equal(v.flaggedCount, 1);
  assert.deepEqual(v.courses.map((c) => c.flagged), [false, true]);
  noBadValues(v);
  s = apply(s, A.updatePlanCourse, s.plan[1].id, { grade: 'D' });
  assert.equal(derive(s).plan.flaggedCount, 0);
});

test('plan: needsPast with courses but no past results', () => {
  const s = apply(emptyState(), A.addPlanCourse, { name: 'M', units: 3, grade: 'A' });
  const v = derive(s).plan;
  assert.deepEqual([v.needsPast, v.semesterGPAText], [true, '5.00']);
});

// ---------- view.target ----------

test('target: needs-past, then no-target, then needs-units', () => {
  assert.equal(derive(apply(emptyState(), A.setTargetCGPA, 4)).target.status, 'needs-past');
  let s = withPast();
  assert.equal(derive(s).target.status, 'no-target');
  s = apply(s, A.setTargetCGPA, 4.5);
  const t = derive(s).target;
  assert.deepEqual([t.status, t.unitsFromPlan, t.semesterUnits, t.neededText], ['needs-units', false, null, '–']);
});

test('Ex 3: unreachable with typed units shows the highest possible CGPA', () => {
  const s = apply(apply(withPast(), A.setTargetCGPA, 4.5), A.setSemesterUnits, 15);
  const t = derive(s).target;
  assert.deepEqual(
    [t.status, t.neededText, t.maxCGPAText, t.semesterUnits, t.examples.length],
    ['unreachable', '7.30', '4.04', 15, 0],
  );
});

test('Ex 4: reachable with a plan gives example sets with course details', () => {
  let s = apply(withPast(), A.setTargetCGPA, 4.0);
  for (let i = 1; i <= 5; i++) s = apply(s, A.addPlanCourse, { name: `C${i}`, units: 3, grade: 'B' });
  const t = derive(s).target;
  assert.deepEqual([t.status, t.neededText, t.unitsFromPlan, t.semesterUnits], ['needed', '4.80', true, 15]);
  assert.equal(t.examples.length, 2); // equal units: big-first and small-first are identical
  assert.equal(t.examples[0].label, 'A in every course');
  assert.deepEqual(t.examples[0].grades.map((g) => g.grade), ['A', 'A', 'A', 'A', 'A']);
  assert.deepEqual(t.examples[1].grades.map((g) => g.grade), ['A', 'A', 'A', 'A', 'B']);
  assert.deepEqual(Object.keys(t.examples[0].grades[0]), ['courseId', 'name', 'units', 'grade']);
  assert.equal(t.examples[0].grades[0].name, 'C1');
});

test('Ex 5 and 6: needed 2.30, then already secured', () => {
  let s = apply(apply(withPast(), A.setSemesterUnits, 15), A.setTargetCGPA, 3.5);
  let t = derive(s).target;
  assert.deepEqual([t.status, t.neededText, t.examples.length], ['needed', '2.30', 0]);
  s = apply(s, A.setTargetCGPA, 3.0);
  t = derive(s).target;
  assert.equal(t.status, 'secured');
});

test('target: picking a class shows its name and minimum', () => {
  const t = derive(apply(withPast(), A.setTargetClass, 'First Class')).target;
  assert.deepEqual([t.className, t.targetText], ['First Class', '4.50']);
});

test('target: plan units win over typed units', () => {
  let s = apply(apply(withPast(), A.setSemesterUnits, 15), A.setTargetCGPA, 4);
  s = apply(s, A.addPlanCourse, { name: 'M', units: 3, grade: 'A' });
  const t = derive(s).target;
  assert.deepEqual([t.unitsFromPlan, t.semesterUnits], [true, 3]);
});

// ---------- view.exam ----------

function exam(...parts) {
  let s = emptyState();
  for (const p of parts) s = apply(s, A.addExamPart, p);
  return derive(s).exam;
}

test('Ex 9: earned marks and, per grade, marks, % and exam score', () => {
  const x = exam({ name: 'Tests', weight: 30, score: 24, max: 30 }, { name: 'Exam', weight: 70, max: 70 });
  assert.deepEqual([x.status, x.earnedText, x.warning, x.error], ['ready', '24.00', null, null]);
  assert.deepEqual(
    x.results.map((r) => [r.grade, r.status, r.marksNeededText, r.percentText, r.examScoreText]),
    [
      ['A', 'needed', '46.00', '65.7%', '46 / 70'],
      ['B', 'needed', '36.00', '51.4%', '36 / 70'],
      ['C', 'needed', '26.00', '37.1%', '26 / 70'],
      ['D', 'needed', '21.00', '30.0%', '21 / 70'],
      ['E', 'needed', '16.00', '22.9%', '16 / 70'],
    ],
  );
});

test('Ex 10: a grade out of reach shows its % but no exam score', () => {
  const [a, b, c] = exam({ name: 'Tests', weight: 50, score: 10, max: 50 }, { name: 'Exam', weight: 50, max: 100 }).results;
  assert.deepEqual([a.status, a.marksNeededText, a.percentText, a.examScoreText], ['unreachable', '60.00', '120.0%', '–']);
  assert.deepEqual([b.status, b.percentText, b.examScoreText], ['needed', '100.0%', '100 / 100']);
  assert.deepEqual([c.status, c.percentText, c.examScoreText], ['needed', '80.0%', '80 / 100']);
});

test('Ex 11: a secured grade shows "–" for marks, % and score', () => {
  const x = exam({ name: 'CW', weight: 60, score: 55, max: 60 }, { name: 'Exam', weight: 40, max: 100 });
  const e = x.results.find((r) => r.grade === 'E');
  assert.deepEqual([e.status, e.marksNeededText, e.percentText, e.examScoreText], ['secured', '–', '–', '–']);
});

test('exam: weight warning still shows results; no exam max shows "–"', () => {
  const x = exam({ name: 'Tests', weight: 30, score: 20, max: 30 }, { name: 'Exam', weight: 60 });
  assert.equal(x.status, 'ready');
  assert.match(x.warning, /90/);
  assert.equal(x.results[0].examScoreText, '–');
  assert.notEqual(x.results[0].percentText, '–');
});

test('exam: two parts without a score is an error, not a crash', () => {
  const x = exam({ name: 'Exam', weight: 60 }, { name: 'Project', weight: 40 });
  assert.equal(x.status, 'error');
  assert.match(x.error, /Only one part/);
  assert.deepEqual(x.results, []);
  noBadValues(x);
});

test('exam: every part scored is an error asking to leave the exam empty', () => {
  const x = exam({ name: 'T', weight: 100, score: 20, max: 30 });
  assert.equal(x.status, 'error');
  assert.match(x.error, /Leave the exam score empty/);
});

test('exam: 4.0 scale lists A to D', () => {
  let s = apply(emptyState(), A.chooseScalePreset, '4.0');
  s = apply(s, A.addExamPart, { name: 'CA', weight: 30, score: 15, max: 30 });
  s = apply(s, A.addExamPart, { name: 'Exam', weight: 70, max: 70 });
  assert.deepEqual(derive(s).exam.results.map((r) => r.grade), ['A', 'B', 'C', 'D']);
});

// ---------- formatters ----------

test('fmt1: 1 decimal or "–"', () => {
  assert.equal(fmt1(65.714), '65.7');
  assert.equal(fmt1(7.5), '7.5');
  assert.equal(fmt1(13), '13.0');
  assert.equal(fmt1(-15), '-15.0');
  assert.equal(fmt1(null), '–');
  assert.equal(fmt1(NaN), '–');
});

test('signed2: always a sign unless zero', () => {
  assert.equal(signed2(0.0387), '+0.04');
  assert.equal(signed2(-0.0258), '−0.03');
  assert.equal(signed2(0.001), '0.00');
  assert.equal(signed2(-0.001), '0.00');
  assert.equal(signed2(undefined), '–');
  assert.equal(signed2(Infinity), '–');
});

// ---------- Scale switch and quick entry (review item 2) ----------

function quickThenSwitch(cgpaValue, units, to) {
  let s = apply(emptyState(), A.setQuickPast, { cgpa: cgpaValue, units });
  return apply(s, A.chooseScalePreset, to);
}

test('review item 2: CGPA 4.35 on 5.0, then switch to 4.0 → not shown, student asked to re-enter', () => {
  const v = derive(quickThenSwitch(4.35, 90, '4.0'));
  assert.equal(v.home.cgpaText, '–');
  assert.equal(v.home.hasPast, false);
  assert.equal(v.home.quickNeedsUpdate, true);
  assert.equal(v.home.quickNeedsUpdateText, 'Your CGPA was entered on the 5.0 scale. Enter it again for the 4.0 scale.');
  assert.equal(v.past.quickNeedsUpdate, true);
  assert.equal(v.past.quickNeedsUpdateText, v.home.quickNeedsUpdateText);
  assert.equal(v.plan.needsPast, true);
  assert.equal(v.target.status, 'needs-past');
  noBadValues(v);
});

test('a CGPA that would fit the new scale is still set aside (scales do not convert)', () => {
  const v = derive(quickThenSwitch(3.2, 60, '4.0'));
  assert.equal(v.home.quickNeedsUpdate, true);
  assert.equal(v.home.cgpaText, '–');
});

test('switching 4.0 → 5.0 also asks to re-enter', () => {
  let s = apply(emptyState(), A.chooseScalePreset, '4.0');
  s = apply(s, A.setQuickPast, { cgpa: 3.6, units: 60 });
  s = apply(s, A.chooseScalePreset, '5.0');
  assert.equal(derive(s).home.quickNeedsUpdateText, 'Your CGPA was entered on the 4.0 scale. Enter it again for the 5.0 scale.');
});

test('re-entering the CGPA on the new scale clears the notice', () => {
  let s = quickThenSwitch(4.35, 90, '4.0');
  s = apply(s, A.setQuickPast, { cgpa: 3.48, units: 90 });
  const v = derive(s).home;
  assert.deepEqual([v.quickNeedsUpdate, v.quickNeedsUpdateText, v.cgpaText], [false, null, '3.48']);
  assert.equal(v.currentClass, 'Second Class Upper'); // 4.0 scale: 3.00–3.49
});

test('switching back to the original scale restores the typed CGPA', () => {
  let s = quickThenSwitch(4.35, 90, '4.0');
  s = apply(s, A.chooseScalePreset, '5.0');
  const v = derive(s).home;
  assert.deepEqual([v.quickNeedsUpdate, v.cgpaText, v.currentClass], [false, '4.35', 'Second Class Upper']);
});

test('the CGPA shown never exceeds the scale top after a switch', () => {
  for (const [value, to] of [[4.35, '4.0'], [5, '4.0'], [4.9, '4.0'], [3.99, '5.0']]) {
    let s = apply(emptyState(), A.chooseScalePreset, to === '4.0' ? '5.0' : '4.0');
    s = apply(s, A.setQuickPast, { cgpa: value > s.scale.top ? s.scale.top : value, units: 30 });
    s = apply(s, A.addPlanCourse, { name: 'M', units: 3, grade: 'A' });
    s = apply(s, A.chooseScalePreset, to);
    const v = derive(s);
    for (const n of [v.home.cgpa, v.plan.projectedCGPA, v.plan.courses[0].ifA]) {
      if (n != null) assert.ok(n <= s.scale.top + 1e-9, `${n} > ${s.scale.top}`);
    }
  }
});

test('full entry is not affected: courses re-map by letter (A = 5 → A = 4)', () => {
  let s = apply(emptyState(), A.addPastCourse, { name: 'P1', units: 3, grade: 'A' });
  s = apply(s, A.addPastCourse, { name: 'P2', units: 3, grade: 'B' });
  assert.equal(derive(s).home.cgpaText, '4.50');
  s = apply(s, A.chooseScalePreset, '4.0');
  const v = derive(s).home;
  assert.deepEqual([v.cgpaText, v.quickNeedsUpdate, v.quickNeedsUpdateText], ['3.50', false, null]);
});

test('full entry with a quick CGPA left over from before shows no notice', () => {
  let s = apply(emptyState(), A.setQuickPast, { cgpa: 4.35, units: 90 });
  s = apply(s, A.addPastCourse, { name: 'P1', units: 3, grade: 'A' });
  s = apply(s, A.chooseScalePreset, '4.0');
  assert.equal(derive(s).home.quickNeedsUpdate, false);
});

test('editing grade points so the top changes also sets the CGPA aside', () => {
  let s = apply(emptyState(), A.setQuickPast, { cgpa: 4.2, units: 60 });
  s = apply(s, A.updateGrade, 'A', { points: 6 });
  assert.match(derive(s).home.quickNeedsUpdateText, /5\.0 scale.*6\.0 scale/);
});

test('no notice when nothing is entered', () => {
  const v = derive(apply(emptyState(), A.chooseScalePreset, '4.0'));
  assert.deepEqual([v.home.quickNeedsUpdate, v.home.quickNeedsUpdateText], [false, null]);
});

// ---------- Adding many courses at once ----------

test('Ex 1 entered as one batch gives the same results as one by one', () => {
  let s = withPast();
  s = apply(s, A.addPlanCourses, [
    { name: 'Maths', units: 3, grade: 'A' },
    { name: 'Physics', units: 4, grade: 'B' },
    { name: 'Chem', units: 2, grade: 'C' },
  ]);
  const v = derive(s).plan;
  assert.deepEqual([v.semesterGPAText, v.projectedCGPAText, v.totalUnits], ['4.11', '3.84', 9]);
});

test('Ex 2 entered as one batch of past courses', () => {
  const s = apply(emptyState(), A.addPastCourses, [
    { name: 'P1', units: 3, grade: 'A' },
    { name: 'P2', units: 3, grade: 'B' },
    { name: 'P3', units: 2, grade: 'C' },
    { name: 'P4', units: 2, grade: 'D' },
  ]);
  const v = derive(s).home;
  assert.deepEqual([v.pastMode, v.cgpaText, v.units], ['full', '3.70', 10]);
});
