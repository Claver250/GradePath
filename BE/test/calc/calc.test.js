import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCALE_5, SCALE_4 } from '../../src/config/scale.js';
import { fmt, round2 } from '../../src/calc/format.js';
import { pointsOf, semesterGPA, cgpa, courseImpact, quickIsStale, pastTotals } from '../../src/calc/totals.js';
import { requiredGPA, exampleGrades } from '../../src/calc/target.js';
import { electiveImpact } from '../../src/calc/elective.js';
import { examScore } from '../../src/calc/exam.js';
import { studyHours, studyPlan } from '../../src/calc/study.js';
import { classOfDegree } from '../../src/calc/degreeClass.js';
import { validateCourse } from '../../src/state/validate.js';

const S = SCALE_5;
const past = { quick: { cgpa: 3.8, units: 60 } };
const fiveThrees = [1, 2, 3, 4, 5].map((i) => ({ id: `c${i}`, units: 3, grade: 'A' }));

// ---------- The 14 worked examples (spec section 5) ----------

test('Ex 1: CGPA after a semester', () => {
  const plan = [
    { id: 'a', units: 3, grade: 'A' },
    { id: 'b', units: 4, grade: 'B' },
    { id: 'c', units: 2, grade: 'C' },
  ];
  assert.equal(fmt(semesterGPA(plan, S)), '4.11');
  assert.equal(fmt(cgpa(past, plan, S)), '3.84');
});

test('Ex 2: CGPA from full history', () => {
  const history = { courses: [
    { units: 3, grade: 'A' }, { units: 3, grade: 'B' }, { units: 2, grade: 'C' }, { units: 2, grade: 'D' },
  ] };
  assert.equal(fmt(cgpa(history, [], S)), '3.70');
});

test('Ex 3: target out of reach', () => {
  const r = requiredGPA({ target: 4.5, past, semesterUnits: 15, scale: S });
  assert.equal(r.status, 'unreachable');
  assert.equal(fmt(r.needed), '7.30');
  assert.equal(fmt(r.maxCGPA), '4.04');
  assert.equal(r.examples, undefined);
});

test('Ex 4: target reachable, all As works', () => {
  const r = requiredGPA({ target: 4.0, past, plan: fiveThrees, scale: S });
  assert.equal(r.status, 'needed');
  assert.equal(fmt(r.needed), '4.80');
  assert.equal(r.examples[0].label, 'A in every course');
  assert.ok(Object.values(r.examples[0].grades).every((g) => g === 'A'));
});

test('Ex 5: target reachable, easier', () => {
  const r = requiredGPA({ target: 3.5, past, semesterUnits: 15, scale: S });
  assert.equal(r.status, 'needed');
  assert.equal(fmt(r.needed), '2.30');
  assert.deepEqual(r.examples, []); // empty plan: no example grades
});

test('Ex 6: target already secured', () => {
  const r = requiredGPA({ target: 3.0, past, semesterUnits: 15, scale: S });
  assert.equal(r.status, 'secured');
  assert.equal(fmt(r.needed), '-0.20');
});

test('Ex 7: elective helps', () => {
  const r = electiveImpact(past, [{ id: 'e', units: 2, grade: 'A', type: 'elective' }], 'e', S);
  assert.equal(fmt(r.with), '3.84');
  assert.equal(fmt(r.without), '3.80');
  assert.equal(fmt(r.diff), '0.04');
});

test('Ex 8: elective hurts', () => {
  const r = electiveImpact(past, [{ id: 'e', units: 2, grade: 'C', type: 'elective' }], 'e', S);
  assert.equal(fmt(r.with), '3.77');
  assert.equal(fmt(r.without), '3.80');
  assert.equal(fmt(r.diff), '-0.03');
});

test('Ex 9: exam score needed', () => {
  const r = examScore([
    { name: 'Tests', weight: 30, score: 24, max: 30 },
    { name: 'Exam', weight: 70, score: null, max: 70 },
  ], S);
  assert.equal(r.earned, 24);
  assert.equal(r.warning, null);
  const got = r.results.map((x) => [x.letter, round2(x.marksNeeded), x.percentNeeded.toFixed(1)]);
  assert.deepEqual(got, [
    ['A', 46, '65.7'], ['B', 36, '51.4'], ['C', 26, '37.1'], ['D', 21, '30.0'], ['E', 16, '22.9'],
  ]);
});

test('Ex 10: grade out of reach', () => {
  const r = examScore([
    { name: 'Tests', weight: 50, score: 10, max: 50 },
    { name: 'Exam', weight: 50, score: null, max: 100 },
  ], S);
  const [A, B, C] = r.results;
  assert.deepEqual([A.marksNeeded, round2(A.percentNeeded), A.status], [60, 120, 'unreachable']);
  assert.deepEqual([B.marksNeeded, round2(B.percentNeeded), B.status], [50, 100, 'needed']);
  assert.deepEqual([C.marksNeeded, round2(C.percentNeeded), C.status], [40, 80, 'needed']);
});

test('Ex 11: grade already secured', () => {
  const r = examScore([
    { name: 'Coursework', weight: 60, score: 55, max: 60 },
    { name: 'Exam', weight: 40, score: null, max: 100 },
  ], S);
  const E = r.results.find((x) => x.letter === 'E');
  assert.equal(round2(E.marksNeeded), -15);
  assert.equal(E.status, 'secured');
});

test('Ex 12: study hours', () => {
  const plan = [
    { id: 'a', units: 4, difficulty: 'hard' },
    { id: 'b', units: 3, difficulty: 'easy' },
    { id: 'c', units: 3, difficulty: 'medium' },
  ];
  assert.deepEqual(plan.map((c) => round2(studyHours(c))), [13, 6, 7.5]);
  assert.equal(round2(studyPlan(plan).total), 26.5);
});

test('Ex 13: next class of degree', () => {
  const r = classOfDegree(3.84, S.levels);
  assert.equal(r.current.name, 'Second Class Upper');
  assert.equal(r.next.name, 'First Class');
  assert.equal(r.gap, 0.66);
});

test('Ex 14: nothing entered yet', () => {
  assert.equal(fmt(cgpa(undefined, [], S)), '–');
  assert.equal(fmt(cgpa({}, [], S)), '–');
  assert.deepEqual(classOfDegree(null, S.levels), { current: null, next: null, gap: null });
});

// ---------- Decisions made on 5 Dec ----------

test('class boundaries include the minimum', () => {
  const at = (v) => classOfDegree(v, S.levels).current?.name ?? null;
  assert.equal(at(4.5), 'First Class');
  assert.equal(at(4.49), 'Second Class Upper');
  assert.equal(at(3.5), 'Second Class Upper');
  assert.equal(at(3.49), 'Second Class Lower');
  assert.equal(at(2.4), 'Second Class Lower');
  assert.equal(at(2.39), 'Third Class');
  assert.equal(at(1.5), 'Third Class');
  assert.equal(at(1.0), 'Pass');
  assert.equal(at(0.99), null);
});

test('classification uses the 2-decimal value (4.496 shows 4.50, First Class)', () => {
  const r = classOfDegree(4.496, S.levels);
  assert.equal(r.current.name, 'First Class');
  assert.equal(r.next, null);
  assert.equal(r.gap, null);
});

test('below Pass: next class is Pass', () => {
  const r = classOfDegree(0.8, S.levels);
  assert.equal(r.current, null);
  assert.equal(r.next.name, 'Pass');
  assert.equal(r.gap, 0.2);
});

test('example grades start from E (lowest pass)', () => {
  const plan = [
    { id: 'big', units: 4, grade: 'A' },
    { id: 'mid', units: 3, grade: 'A' },
    { id: 'small', units: 2, grade: 'A' },
  ];
  const sets = exampleGrades(plan, 3.0, S);
  assert.equal(sets.length, 3);
  assert.deepEqual(sets[1].grades, { big: 'A', mid: 'D', small: 'E' }); // 20+6+2 = 28 >= 27
  assert.deepEqual(sets[2].grades, { big: 'E', mid: 'A', small: 'A' }); // 4+15+10 = 29 >= 27
  for (const s of sets) {
    const g = semesterGPA(plan.map((c) => ({ ...c, grade: s.grades[c.id] })), S);
    assert.ok(g >= 3.0 - 1e-9, `${s.label} reaches the needed GPA`);
  }
});

test('example grades: identical sets removed when all units are equal', () => {
  const r = requiredGPA({ target: 3.5, past, plan: fiveThrees, scale: S });
  assert.equal(r.examples.length, 2);
  assert.deepEqual(Object.values(r.examples[1].grades), ['A', 'B', 'E', 'E', 'E']);
});

test('Ex 4 detail: A,A,A,A,B also reaches exactly 4.00 (float-safe)', () => {
  const r = requiredGPA({ target: 4.0, past, plan: fiveThrees, scale: S });
  assert.deepEqual(Object.values(r.examples[1].grades), ['A', 'A', 'A', 'A', 'B']);
  const plan = fiveThrees.map((c) => ({ ...c, grade: r.examples[1].grades[c.id] }));
  assert.equal(fmt(cgpa(past, plan, S)), '4.00');
});

test('exam: raw exam score rounded up to whole marks', () => {
  const r = examScore([
    { name: 'CA', weight: 30, score: 17, max: 30 },
    { name: 'Exam', weight: 70, score: null, max: 70 },
  ], S);
  const A = r.results.find((x) => x.letter === 'A');
  assert.equal(A.marksNeeded, 53); // 70 - 17
  assert.equal(A.examMarksNeeded, 53);
  const r2 = examScore([
    { name: 'CA', weight: 30, score: 17.5, max: 30 },
    { name: 'Exam', weight: 70, score: null, max: 70 },
  ], S);
  assert.equal(r2.results[0].examMarksNeeded, 53); // 52.5 rounds up to 53
});

// ---------- Edge cases and rules ----------

test('0-unit courses are ignored', () => {
  assert.equal(fmt(cgpa({}, [{ units: 0, grade: 'F' }, { units: 3, grade: 'A' }], S)), '5.00');
});

test('weight warning when weights do not add to 100', () => {
  const r = examScore([
    { name: 'Tests', weight: 30, score: 20, max: 30 },
    { name: 'Exam', weight: 60, score: null, max: 100 },
  ], S);
  assert.match(r.warning, /90/);
});

test('exam calculator rejects bad input without crashing', () => {
  assert.ok(examScore([{ name: 'T', weight: 30, score: 40, max: 30 }, { name: 'X', weight: 70, score: null }], S).error);
  assert.ok(examScore([{ name: 'T', weight: 100, score: 20, max: 30 }], S).error);
});

test('target with empty plan and no units asks for units', () => {
  assert.equal(requiredGPA({ target: 4, past, scale: S }).status, 'needs-units');
});

test('scale change: missing grade is flagged, data kept, totals still valid', () => {
  const noE = { ...S, grades: S.grades.filter((g) => g.letter !== 'E') };
  const plan = [{ id: 'x', units: 3, grade: 'E' }, { id: 'y', units: 3, grade: 'A' }];
  assert.equal(fmt(semesterGPA(plan, noE)), '5.00');
  assert.equal(validateCourse(plan[0], noE).length, 1);
  assert.equal(plan[0].grade, 'E'); // nothing lost
  assert.equal(pointsOf(S, 'E'), 1);
});

test('per-course A / F impact; bigger course moves CGPA more', () => {
  const plan = [{ id: 'big', units: 4, grade: 'B' }, { id: 'small', units: 2, grade: 'B' }];
  const big = courseImpact(past, plan, 'big', S);
  const small = courseImpact(past, plan, 'small', S);
  assert.ok(big.ifTop - big.ifBottom > small.ifTop - small.ifBottom);
});

test('validation: negative and fractional units', () => {
  assert.equal(validateCourse({ units: -1, grade: 'A' }, S).length, 1);
  assert.equal(validateCourse({ units: 2.5, grade: 'A' }, S).length, 1);
  assert.equal(validateCourse({ units: 3, grade: 'A' }, S).length, 0);
});

test('free-hours warning', () => {
  const plan = [{ id: 'a', units: 4, difficulty: 'hard' }];
  assert.equal(studyPlan(plan, 10).over, true);
  assert.equal(studyPlan(plan, 20).over, false);
  assert.equal(studyPlan(plan).over, false);
});

// ---------- 4.0 scale (7 Dec) ----------
const F4 = SCALE_4;

test('4.0: class boundaries', () => {
  const at = (v) => classOfDegree(v, F4.levels).current?.name ?? null;
  assert.equal(at(4.0), 'First Class');
  assert.equal(at(3.5), 'First Class');
  assert.equal(at(3.49), 'Second Class Upper');
  assert.equal(at(3.0), 'Second Class Upper');
  assert.equal(at(2.99), 'Second Class Lower');
  assert.equal(at(2.0), 'Second Class Lower');
  assert.equal(at(1.99), 'Third Class');
  assert.equal(at(1.0), 'Third Class');
  assert.equal(at(0.99), 'Pass');
  assert.equal(at(0.5), 'Pass');
  assert.equal(at(0.49), null);
});

test('4.0: CGPA and next class', () => {
  const plan = [{ id: 'a', units: 3, grade: 'A' }, { id: 'b', units: 3, grade: 'C' }];
  assert.equal(fmt(semesterGPA(plan, F4)), '3.00'); // (12 + 6) / 6
  const r = classOfDegree(3.0, F4.levels);
  assert.equal(r.next.name, 'First Class');
  assert.equal(r.gap, 0.5);
});

test('4.0: target above 4 is unreachable, max uses top = 4', () => {
  const r = requiredGPA({ target: 3.5, past: { quick: { cgpa: 2.5, units: 60 } }, semesterUnits: 15, scale: F4 });
  assert.equal(r.status, 'unreachable'); // (262.5 - 150) / 15 = 7.5
  assert.equal(fmt(r.maxCGPA), '2.80');  // (150 + 60) / 75
});

test('4.0: example grades start from D (lowest pass)', () => {
  const plan = [{ id: 'x', units: 4, grade: 'A' }, { id: 'y', units: 2, grade: 'A' }];
  const sets = exampleGrades(plan, 2.0, F4); // need 12 points over 6 units
  assert.deepEqual(sets[1].grades, { x: 'B', y: 'D' }); // 12 + 2 = 14
  assert.ok(Object.values(sets[2].grades).every((g) => g !== 'E'));
});

test('4.0: exam results cover A to D, D needs 45', () => {
  const r = examScore([
    { name: 'CA', weight: 30, score: 15, max: 30 },
    { name: 'Exam', weight: 70, score: null, max: 70 },
  ], F4);
  assert.deepEqual(r.results.map((x) => x.letter), ['A', 'B', 'C', 'D']);
  assert.equal(r.results.at(-1).marksNeeded, 30); // 45 - 15
});

// ---------- quick entry and scale changes (review item 2) ----------

test('pastTotals: quick entry counts only on the scale it was typed on', () => {
  const past = { quick: { cgpa: 4.35, units: 90, scaleTop: 5 } };
  assert.deepEqual([pastTotals(past, SCALE_5).units, quickIsStale(past, SCALE_5)], [90, false]);
  assert.deepEqual([pastTotals(past, SCALE_4).units, quickIsStale(past, SCALE_4)], [0, true]);
});

test('pastTotals: without scaleTop, a CGPA above the top is never counted', () => {
  assert.equal(quickIsStale({ quick: { cgpa: 4.35, units: 90 } }, SCALE_4), true);
  assert.equal(quickIsStale({ quick: { cgpa: 3.5, units: 90 } }, SCALE_4), false);
});

test('quickIsStale: empty or half-filled quick entry is never stale', () => {
  assert.equal(quickIsStale({ quick: { cgpa: null, units: null, scaleTop: 5 } }, SCALE_4), false);
  assert.equal(quickIsStale({ quick: { cgpa: 4.35, units: null, scaleTop: 5 } }, SCALE_4), false);
  assert.equal(quickIsStale(undefined, SCALE_4), false);
});
