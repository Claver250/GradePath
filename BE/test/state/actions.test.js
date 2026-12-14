// Tests for src/state/action.js (and schema.js): what each action does to the
// state, what it rejects, and that it never mutates its input.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../../src/state/action.js';
import { emptyState } from '../../src/state/schema.js';
import { freeze, apply, rejects, withPast } from './helper.js';

// ---------- schema ----------

test('emptyState is fresh each time and matches the contract', () => {
  const a = emptyState();
  const b = emptyState();
  assert.notEqual(a, b);
  assert.notEqual(a.scale, b.scale);
  assert.deepEqual(Object.keys(a), ['version', 'setupDone', 'scale', 'past', 'plan', 'target', 'exam', 'freeHours']);
  assert.equal(a.scale.id, '5.0');
  assert.equal(a.setupDone, false);
});

test('makeId gives unique strings', () => {
  const ids = new Set(Array.from({ length: 200 }, () => A.makeId()));
  assert.equal(ids.size, 200);
});

// ---------- immutability ----------

test('no action mutates the state it is given', () => {
  // apply() freezes the input, so any mutation would throw.
  let s = withPast();
  s = apply(s, A.addPlanCourse, { name: 'X', units: 3, grade: 'A' });
  s = apply(s, A.updatePlanCourse, s.plan[0].id, { grade: 'B' });
  s = apply(s, A.chooseScalePreset, '4.0');
  s = apply(s, A.addGrade, { letter: 'A+', min: 85, points: 5 });
  s = apply(s, A.updateClassLevel, 0, { min: 3.6 });
  s = apply(s, A.removePlanCourse, s.plan[0].id);
  assert.equal(s.plan.length, 0);
});

test('a successful action returns a new object', () => {
  const s = freeze(emptyState());
  const r = A.completeSetup(s);
  assert.notEqual(r.state, s);
  assert.equal(s.setupDone, false);
});

// ---------- Setup ----------

test('chooseScalePreset loads a copy of the preset', () => {
  const s = apply(emptyState(), A.chooseScalePreset, '4.0');
  assert.equal(s.scale.id, '4.0');
  assert.equal(s.scale.top, 4);
  assert.equal(s.scale.lowestPass, 'D');
  rejects(emptyState(), A.chooseScalePreset, '7.0');
});

test('switching scale keeps courses and re-syncs a class target', () => {
  let s = apply(withPast(), A.addPlanCourse, { name: 'E course', units: 3, grade: 'E' });
  s = apply(s, A.setTargetClass, 'First Class');
  s = apply(s, A.chooseScalePreset, '4.0');
  assert.equal(s.plan[0].grade, 'E'); // kept, even though 4.0 has no E
  assert.deepEqual([s.target.className, s.target.cgpa], ['First Class', 3.5]);
});

test('a target above the new top is cleared on scale switch', () => {
  let s = apply(emptyState(), A.setTargetCGPA, 4.8);
  s = apply(s, A.chooseScalePreset, '4.0');
  assert.equal(s.target.cgpa, null);
});

test('addGrade adds, sorts and makes the scale custom', () => {
  const s = apply(emptyState(), A.addGrade, { letter: ' A+ ', min: 80, points: 6 });
  assert.equal(s.scale.id, 'custom');
  assert.equal(s.scale.grades[0].letter, 'A+');
  assert.equal(s.scale.top, 6);
});

test('addGrade rejects bad grades', () => {
  const s = emptyState();
  assert.equal(rejects(s, A.addGrade, { letter: 'a', min: 80, points: 6 })[0].field, 'letter');
  assert.equal(rejects(s, A.addGrade, { letter: '', min: 80, points: 6 })[0].field, 'letter');
  assert.equal(rejects(s, A.addGrade, { letter: 'A+', min: 70, points: 6 })[0].field, 'min');
  assert.equal(rejects(s, A.addGrade, { letter: 'A+', min: 120, points: 6 })[0].field, 'min');
  assert.equal(rejects(s, A.addGrade, { letter: 'A+', min: 80, points: 5.5 })[0].field, 'points');
});

test('renaming a grade renames it in every saved course', () => {
  let s = apply(emptyState(), A.addPastCourse, { name: 'P', units: 3, grade: 'B' });
  s = apply(s, A.addPlanCourse, { name: 'Q', units: 3, grade: 'B' });
  s = apply(s, A.updateGrade, 'B', { letter: 'B+' });
  assert.equal(s.past.courses[0].grade, 'B+');
  assert.equal(s.plan[0].grade, 'B+');
  assert.ok(s.scale.grades.some((g) => g.letter === 'B+'));
});

test('renaming the lowest pass keeps it the lowest pass', () => {
  const s = apply(emptyState(), A.updateGrade, 'E', { letter: 'P' });
  assert.equal(s.scale.lowestPass, 'P');
});

test('updateGrade: points change recomputes top; unknown grade is rejected', () => {
  const s = apply(emptyState(), A.updateGrade, 'A', { points: 6 });
  assert.equal(s.scale.top, 6);
  assert.equal(rejects(emptyState(), A.updateGrade, 'Z', { points: 1 })[0].field, 'letter');
});

test('removeGrade keeps courses that used it', () => {
  let s = apply(emptyState(), A.addPastCourse, { name: 'P', units: 3, grade: 'C' });
  s = apply(s, A.removeGrade, 'C');
  assert.equal(s.past.courses[0].grade, 'C');
  assert.equal(s.scale.grades.some((g) => g.letter === 'C'), false);
});

test('removing the lowest pass picks the next lowest passing grade', () => {
  assert.equal(apply(emptyState(), A.removeGrade, 'E').scale.lowestPass, 'D');
});

test('a scale must keep a grade worth more than 0', () => {
  let s = emptyState();
  for (const l of ['A', 'B', 'C', 'D']) s = apply(s, A.removeGrade, l);
  assert.equal(rejects(s, A.removeGrade, 'E')[0].field, 'points');
  assert.equal(rejects(s, A.updateGrade, 'E', { points: 0 })[0].field, 'points');
});

test('class level add / update / remove keep the target in step', () => {
  let s = apply(withPast(), A.setTargetClass, 'First Class');
  s = apply(s, A.updateClassLevel, 0, { name: 'First', min: 4.4 });
  assert.deepEqual([s.target.className, s.target.cgpa], ['First', 4.4]);
  s = apply(s, A.removeClassLevel, 0);
  assert.equal(s.target.className, null);
  s = apply(s, A.addClassLevel, { name: 'Distinction', min: 4.8 });
  assert.equal(s.scale.levels[0].name, 'Distinction');
});

test('class level rules', () => {
  const s = emptyState();
  assert.equal(rejects(s, A.addClassLevel, { name: 'Distinction', min: 5.5 })[0].field, 'min');
  assert.equal(rejects(s, A.addClassLevel, { name: 'first class', min: 4.6 })[0].field, 'name');
  assert.equal(rejects(s, A.updateClassLevel, 9, { min: 1 })[0].field, 'index');
  assert.equal(rejects(s, A.removeClassLevel, -1)[0].field, 'index');
});

test('completeSetup sets setupDone', () => {
  assert.equal(apply(emptyState(), A.completeSetup).setupDone, true);
});

// ---------- Past results ----------

test('setQuickPast stores values; nulls allowed while empty', () => {
  let s = apply(emptyState(), A.setQuickPast, { cgpa: 3.8, units: 60 });
  assert.deepEqual(s.past.quick, { cgpa: 3.8, units: 60, scaleTop: 5 });
  s = apply(s, A.setQuickPast, { cgpa: null, units: 60 });
  assert.deepEqual(s.past.quick, { cgpa: null, units: 60, scaleTop: 5 });
  assert.equal(rejects(s, A.setQuickPast, { cgpa: 5.2, units: 60 })[0].field, 'cgpa');
  assert.equal(rejects(s, A.setQuickPast, { cgpa: 3, units: 0 })[0].field, 'units');
  assert.equal(rejects(s, A.setQuickPast, { cgpa: 3, units: 12.5 })[0].field, 'units');
});

test('past courses: add, update, remove', () => {
  let s = apply(emptyState(), A.addPastCourse, { name: 'GST 101', units: 2, grade: 'A' });
  const id = s.past.courses[0].id;
  assert.equal(typeof id, 'string');
  s = apply(s, A.updatePastCourse, id, { grade: 'B', id: 'hacked' });
  assert.deepEqual(s.past.courses[0], { id, name: 'GST 101', units: 2, grade: 'B' });
  s = apply(s, A.removePastCourse, id);
  assert.equal(s.past.courses.length, 0);
  assert.equal(rejects(s, A.removePastCourse, id)[0].field, 'id');
  assert.equal(rejects(s, A.addPastCourse, { name: 'X', units: 3, grade: 'Z' })[0].field, 'grade');
});

// ---------- Semester plan ----------

test('addPlanCourse applies defaults', () => {
  const s = apply(emptyState(), A.addPlanCourse, { name: 'Maths', units: 3, grade: 'A' });
  const c = s.plan[0];
  assert.deepEqual(
    { ...c, id: 'x' },
    { id: 'x', name: 'Maths', code: '', units: 3, type: 'core', difficulty: 'medium', grade: 'A' },
  );
});

test('updatePlanCourse changes only allowed fields, and only checks what changes', () => {
  let s = apply(emptyState(), A.addPlanCourse, { name: 'M', units: 3, grade: 'E' });
  s = apply(s, A.chooseScalePreset, '4.0'); // E no longer exists: course is flagged
  const id = s.plan[0].id;
  s = apply(s, A.updatePlanCourse, id, { units: 4, id: 'nope', extra: true }); // still editable
  assert.equal(s.plan[0].units, 4);
  assert.equal(s.plan[0].id, id);
  assert.equal('extra' in s.plan[0], false);
  s = apply(s, A.updatePlanCourse, id, { grade: 'D', difficulty: 'hard', type: 'elective' });
  assert.deepEqual([s.plan[0].grade, s.plan[0].difficulty, s.plan[0].type], ['D', 'hard', 'elective']);
});

test('plan course validation', () => {
  const s = emptyState();
  const bad = [
    [{ name: 'X', units: -1, grade: 'A' }, 'units'],
    [{ name: 'X', units: 2.5, grade: 'A' }, 'units'],
    [{ name: 'X', units: NaN, grade: 'A' }, 'units'],
    [{ name: 'X', units: '3', grade: 'A' }, 'units'],
    [{ name: 'X', units: 3, grade: 'Z' }, 'grade'],
    [{ name: 'X', units: 3, grade: 'A', type: 'other' }, 'type'],
    [{ name: 'X', units: 3, grade: 'A', difficulty: 'extreme' }, 'difficulty'],
    [{ name: 5, units: 3, grade: 'A' }, 'name'],
  ];
  for (const [course, field] of bad) assert.equal(rejects(s, A.addPlanCourse, course)[0].field, field);
  assert.equal(rejects(s, A.updatePlanCourse, 'missing', { units: 3 })[0].field, 'id');
  assert.equal(rejects(s, A.removePlanCourse, 'missing')[0].field, 'id');
});

test('0-unit courses are allowed', () => {
  const s = apply(emptyState(), A.addPlanCourse, { name: 'Seminar', units: 0, grade: 'A' });
  assert.equal(s.plan[0].units, 0);
});

test('setFreeHours', () => {
  assert.equal(apply(emptyState(), A.setFreeHours, 20).freeHours, 20);
  assert.equal(apply(emptyState(), A.setFreeHours, null).freeHours, null);
  assert.equal(rejects(emptyState(), A.setFreeHours, -2)[0].field, 'freeHours');
});

// ---------- Target ----------

test('setTargetClass fills in the minimum; setTargetCGPA clears the class', () => {
  let s = apply(withPast(), A.setTargetClass, 'First Class');
  assert.deepEqual([s.target.cgpa, s.target.className], [4.5, 'First Class']);
  s = apply(s, A.setTargetCGPA, 4.2);
  assert.deepEqual([s.target.cgpa, s.target.className], [4.2, null]);
  s = apply(s, A.setTargetCGPA, null);
  assert.equal(s.target.cgpa, null);
  assert.equal(rejects(s, A.setTargetCGPA, 6)[0].field, 'cgpa');
  assert.equal(rejects(s, A.setTargetClass, 'Distinction')[0].field, 'className');
});

test('setSemesterUnits', () => {
  assert.equal(apply(emptyState(), A.setSemesterUnits, 15).target.semesterUnits, 15);
  assert.equal(apply(emptyState(), A.setSemesterUnits, null).target.semesterUnits, null);
  assert.equal(rejects(emptyState(), A.setSemesterUnits, 0)[0].field, 'semesterUnits');
});

// ---------- Exam ----------

test('exam parts: add, update, remove', () => {
  let s = apply(emptyState(), A.setExamCourseName, 'MTH 201');
  s = apply(s, A.addExamPart, { name: 'Test', weight: 30, score: 24, max: 30 });
  s = apply(s, A.addExamPart, { name: 'Exam', weight: 70 });
  assert.equal(s.exam.courseName, 'MTH 201');
  assert.deepEqual([s.exam.parts[1].score, s.exam.parts[1].max], [null, null]);
  const id = s.exam.parts[0].id;
  s = apply(s, A.updateExamPart, id, { score: 27 });
  assert.equal(s.exam.parts[0].score, 27);
  s = apply(s, A.removeExamPart, id);
  assert.equal(s.exam.parts.length, 1);
});

test('exam part validation', () => {
  const s = emptyState();
  const bad = [
    [{ name: 'T', weight: 30, score: 40, max: 30 }, 'score'],
    [{ name: 'T', weight: 30, score: 12.5, max: 30 }, 'score'],
    [{ name: 'T', weight: 30, score: -1, max: 30 }, 'score'],
    [{ name: 'T', weight: 30, score: 10 }, 'max'],
    [{ name: 'T', weight: 30, score: null, max: 0 }, 'max'],
    [{ name: 'T', weight: 130 }, 'weight'],
    [{ name: 'T', weight: -5 }, 'weight'],
  ];
  for (const [part, field] of bad) assert.equal(rejects(s, A.addExamPart, part)[0].field, field);
  assert.equal(rejects(s, A.setExamCourseName, 5)[0].field, 'courseName');
});

test('updateExamPart checks score against the max as a whole', () => {
  const s = apply(emptyState(), A.addExamPart, { name: 'T', weight: 30, score: 20, max: 30 });
  const id = s.exam.parts[0].id;
  assert.equal(rejects(s, A.updateExamPart, id, { max: 10 })[0].field, 'score');
  assert.equal(rejects(s, A.updateExamPart, 'missing', { score: 1 })[0].field, 'id');
});

// ---------- Scale switch and quick entry ----------

test('setQuickPast records the scale the CGPA was typed on', () => {
  let s = apply(emptyState(), A.chooseScalePreset, '4.0');
  s = apply(s, A.setQuickPast, { cgpa: 3.2, units: 60 });
  assert.equal(s.past.quick.scaleTop, 4);
});

test('switching scale keeps the typed CGPA (it is only set aside, not deleted)', () => {
  let s = apply(emptyState(), A.setQuickPast, { cgpa: 4.35, units: 90 });
  s = apply(s, A.chooseScalePreset, '4.0');
  assert.deepEqual(s.past.quick, { cgpa: 4.35, units: 90, scaleTop: 5 });
});

test('on the 4.0 scale, a CGPA above 4.00 is rejected', () => {
  const s = apply(emptyState(), A.chooseScalePreset, '4.0');
  assert.equal(rejects(s, A.setQuickPast, { cgpa: 4.35, units: 90 })[0].field, 'cgpa');
});

// ---------- Adding many courses at once ----------

const rows = [
  { name: 'CSC 303', units: 3, grade: 'A' },
  { name: 'MTH 201', units: 2, grade: 'B', difficulty: 'hard' },
  { name: 'GST 211', units: 2, grade: 'C', type: 'elective', code: 'GST211' },
];

test('addPlanCourses adds every row, in order, with the usual defaults', () => {
  let s = apply(emptyState(), A.addPlanCourse, { name: 'Existing', units: 1, grade: 'A' });
  s = apply(s, A.addPlanCourses, rows);
  assert.deepEqual(s.plan.map((c) => c.name), ['Existing', 'CSC 303', 'MTH 201', 'GST 211']);
  const [, csc, mth, gst] = s.plan;
  assert.deepEqual([csc.type, csc.difficulty, csc.code], ['core', 'medium', '']);
  assert.equal(mth.difficulty, 'hard');
  assert.deepEqual([gst.type, gst.code], ['elective', 'GST211']);
  assert.equal(new Set(s.plan.map((c) => c.id)).size, 4);
});

test('addPlanCourses is all or nothing, with an error per bad row', () => {
  const s = apply(emptyState(), A.addPlanCourse, { name: 'Existing', units: 1, grade: 'A' });
  const errors = rejects(s, A.addPlanCourses, [
    { name: 'OK', units: 3, grade: 'A' },
    { name: 'Bad units', units: -1, grade: 'A' },
    { name: 'OK too', units: 2, grade: 'B' },
    { name: 'Bad both', units: 2.5, grade: 'Z' },
  ]);
  assert.deepEqual(
    errors.map((e) => [e.row, e.field]),
    [[1, 'units'], [3, 'units'], [3, 'grade']],
  );
  for (const e of errors) assert.equal(typeof e.message, 'string');
});

test('addPlanCourses skips completely empty rows (spare rows in a table)', () => {
  const s = apply(emptyState(), A.addPlanCourses, [
    { name: 'CSC 303', units: 3, grade: 'A' },
    { name: '', units: null, grade: '' },
    {},
    { name: '   ', code: '', units: undefined, grade: null },
    null,
    { name: 'MTH 201', units: 2, grade: 'B' },
  ]);
  assert.deepEqual(s.plan.map((c) => c.name), ['CSC 303', 'MTH 201']);
});

test('a partly filled row is not blank: it must be completed', () => {
  const errors = rejects(emptyState(), A.addPlanCourses, [{ name: 'CSC 303', units: null, grade: '' }]);
  assert.deepEqual(errors.map((e) => [e.row, e.field]), [[0, 'units'], [0, 'grade']]);
});

test('row numbers count blank rows, so they match the table the student sees', () => {
  const errors = rejects(emptyState(), A.addPlanCourses, [{}, {}, { name: 'X', units: 3, grade: 'Q' }]);
  assert.equal(errors[0].row, 2);
});

test('an empty list, or only blank rows, changes nothing', () => {
  const s = freeze(emptyState());
  for (const input of [[], [{}, { name: '' }]]) {
    const r = A.addPlanCourses(s, input);
    assert.deepEqual(r.errors, []);
    assert.equal(r.state, s);
  }
});

test('addPlanCourses rejects something that is not a list', () => {
  for (const input of [undefined, null, 'CSC 303', { name: 'X', units: 3, grade: 'A' }]) {
    const errors = rejects(emptyState(), A.addPlanCourses, input);
    assert.deepEqual([errors[0].row, errors[0].field], [null, 'courses']);
  }
});

test('addPastCourses adds past courses all at once and switches to full entry', () => {
  let s = apply(emptyState(), A.setQuickPast, { cgpa: 3.8, units: 60 });
  s = apply(s, A.addPastCourses, [
    { name: 'P1', units: 3, grade: 'A' },
    { name: 'P2', units: 3, grade: 'B' },
    {},
    { name: 'P3', units: 2, grade: 'C' },
    { name: 'P4', units: 2, grade: 'D' },
  ]);
  assert.deepEqual(s.past.courses.map((c) => c.name), ['P1', 'P2', 'P3', 'P4']);
  assert.deepEqual(Object.keys(s.past.courses[0]), ['id', 'name', 'units', 'grade']);
});

test('addPastCourses is all or nothing too', () => {
  const errors = rejects(emptyState(), A.addPastCourses, [
    { name: 'P1', units: 3, grade: 'A' },
    { name: 'P2', units: 3, grade: 'Z' },
  ]);
  assert.deepEqual(errors.map((e) => [e.row, e.field]), [[1, 'grade']]);
});

test('batch and single add give the same course (apart from the id)', () => {
  const one = apply(emptyState(), A.addPlanCourse, rows[1]).plan[0];
  const many = apply(emptyState(), A.addPlanCourses, [rows[1]]).plan[0];
  assert.deepEqual({ ...one, id: 'x' }, { ...many, id: 'x' });
});

test('isBlankRow', () => {
  assert.equal(A.isBlankRow({}), true);
  assert.equal(A.isBlankRow({ name: ' ', units: '', grade: null }), true);
  assert.equal(A.isBlankRow({ units: 0 }), false); // 0 units was typed on purpose
  assert.equal(A.isBlankRow({ name: 'X' }), false);
});
