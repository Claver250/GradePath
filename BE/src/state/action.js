// GradePath actions: every change to the state goes through one of these.
//
// Each action takes the current state plus its arguments and returns { state, errors }.
// - errors is []  → state is a NEW object with the change applied.
// - errors has items → state is the SAME object passed in, unchanged.
// Actions never modify the state they are given.

import { PRESETS, cloneScale } from './schema.js';
import {
  isNum, E, sameText, checkUnits, checkCgpa, checkPlanFields, checkPastFields,
  checkGradeDef, checkLevelDef, checkExamPart,
} from './validate.js';

/** @typedef {import('./schema.js').State} State */
/** @typedef {import('./schema.js').ActionResult} ActionResult */

// ---------- helpers ----------

const ok = (state) => ({ state, errors: [] });
const reject = (state, errors) => ({ state, errors });

let seq = 0;
export function makeId() {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch {
    // fall through
  }
  seq += 1;
  return `id-${Date.now().toString(36)}-${seq}`;
}

/** Keep only the allowed keys that are present in `changes`. */
function pick(changes, keys) {
  const out = {};
  for (const k of keys) if (changes && Object.hasOwn(changes, k)) out[k] = changes[k];
  return out;
}

// ---------- scale helpers ----------

/** Sort grades/levels, recompute top and lowestPass. Edited scales become 'custom'. */
function normalizeScale(scale) {
  const grades = [...scale.grades].sort((a, b) => b.min - a.min);
  const levels = [...scale.levels].sort((a, b) => b.min - a.min);
  const top = grades.length ? Math.max(...grades.map((g) => g.points)) : 0;
  const passing = grades.filter((g) => g.points > 0);
  const lowestPass = passing.some((g) => g.letter === scale.lowestPass)
    ? scale.lowestPass
    : ([...passing].sort((a, b) => a.points - b.points)[0]?.letter ?? null);
  return { ...scale, id: 'custom', grades, levels, top, lowestPass };
}

function checkScaleUsable(scale, errors) {
  if (!scale.grades.some((g) => g.points > 0)) {
    errors.push(E('points', 'Your scale needs at least one grade worth more than 0 points.'));
  }
}

/** Keep a class-based target in step with the class levels. */
function syncTarget(target, levels) {
  if (!target.className) return target;
  const level = levels.find((l) => l.name === target.className);
  return level ? { ...target, cgpa: level.min } : { ...target, className: null };
}

const renameGrade = (from, to) => (c) => (c.grade === from ? { ...c, grade: to } : c);

// ---------- Setup (Story 1) ----------

/** @returns {ActionResult} */
export function chooseScalePreset(state, presetId) {
  const preset = PRESETS[presetId];
  if (!preset) return reject(state, [E('scale', 'Pick the 5.0 or 4.0 scale.')]);
  const scale = cloneScale(preset);
  let target = syncTarget(state.target, scale.levels);
  if (target.cgpa != null && target.cgpa > scale.top) target = { ...target, cgpa: null, className: null };
  return ok({ ...state, scale, target });
}

/** @returns {ActionResult} */
export function addGrade(state, grade) {
  const g = { letter: grade?.letter, min: grade?.min, points: grade?.points };
  const errors = [];
  checkGradeDef(g, state.scale.grades, errors);
  if (errors.length) return reject(state, errors);
  const scale = normalizeScale({ ...state.scale, grades: [...state.scale.grades, { ...g, letter: g.letter.trim() }] });
  return ok({ ...state, scale });
}

/** @returns {ActionResult} */
export function updateGrade(state, letter, changes) {
  const i = state.scale.grades.findIndex((g) => g.letter === letter);
  if (i < 0) return reject(state, [E('letter', 'That grade is not in your scale.')]);
  const current = state.scale.grades[i];
  const next = { ...current, ...pick(changes, ['letter', 'min', 'points']) };
  const others = state.scale.grades.filter((_, j) => j !== i);
  const errors = [];
  checkGradeDef(next, others, errors);
  if (errors.length) return reject(state, errors);
  next.letter = next.letter.trim();

  const grades = state.scale.grades.map((g, j) => (j === i ? next : g));
  const lowestPass = state.scale.lowestPass === letter ? next.letter : state.scale.lowestPass;
  const scale = normalizeScale({ ...state.scale, grades, lowestPass });
  checkScaleUsable(scale, errors);
  if (errors.length) return reject(state, errors);

  const rename = renameGrade(letter, next.letter);
  return ok({
    ...state,
    scale,
    past: { ...state.past, courses: state.past.courses.map(rename) },
    plan: state.plan.map(rename),
  });
}

/** Courses that used the removed grade are kept and show as flagged in derive(). */
export function removeGrade(state, letter) {
  if (!state.scale.grades.some((g) => g.letter === letter)) {
    return reject(state, [E('letter', 'That grade is not in your scale.')]);
  }
  if (state.scale.grades.length <= 1) {
    return reject(state, [E('letter', 'Your scale needs at least one grade.')]);
  }
  const scale = normalizeScale({ ...state.scale, grades: state.scale.grades.filter((g) => g.letter !== letter) });
  const errors = [];
  checkScaleUsable(scale, errors);
  if (errors.length) return reject(state, errors);
  return ok({ ...state, scale });
}

/** @returns {ActionResult} */
export function addClassLevel(state, level) {
  const l = { name: level?.name, min: level?.min };
  const errors = [];
  checkLevelDef(l, state.scale.levels, state.scale.top, errors);
  if (errors.length) return reject(state, errors);
  const scale = normalizeScale({ ...state.scale, levels: [...state.scale.levels, { ...l, name: l.name.trim() }] });
  return ok({ ...state, scale });
}

/** `index` is the position in state.scale.levels (highest class first). */
export function updateClassLevel(state, index, changes) {
  const current = state.scale.levels[index];
  if (!Number.isInteger(index) || !current) return reject(state, [E('index', 'That class of degree was not found.')]);
  const next = { ...current, ...pick(changes, ['name', 'min']) };
  const others = state.scale.levels.filter((_, j) => j !== index);
  const errors = [];
  checkLevelDef(next, others, state.scale.top, errors);
  if (errors.length) return reject(state, errors);
  next.name = next.name.trim();
  const levels = state.scale.levels.map((l, j) => (j === index ? next : l));
  const scale = normalizeScale({ ...state.scale, levels });
  let target = state.target;
  if (target.className === current.name) target = { ...target, className: next.name };
  target = syncTarget(target, scale.levels);
  return ok({ ...state, scale, target });
}

/** @returns {ActionResult} */
export function removeClassLevel(state, index) {
  const current = state.scale.levels[index];
  if (!Number.isInteger(index) || !current) return reject(state, [E('index', 'That class of degree was not found.')]);
  const scale = normalizeScale({ ...state.scale, levels: state.scale.levels.filter((_, j) => j !== index) });
  const target = state.target.className === current.name ? { ...state.target, className: null } : state.target;
  return ok({ ...state, scale, target });
}

/** @returns {ActionResult} */
export function completeSetup(state) {
  return ok({ ...state, setupDone: true });
}

// ---------- Past results (Story 2) ----------

/** Either value may be null while the field is empty. */
export function setQuickPast(state, { cgpa = null, units = null } = {}) {
  const errors = [];
  if (cgpa != null) checkCgpa(cgpa, state.scale, errors, 'cgpa');
  if (units != null && (!isNum(units) || units <= 0 || !Number.isInteger(units))) {
    errors.push(E('units', 'Units completed must be a whole number above 0.'));
  }
  if (errors.length) return reject(state, errors);
  const quick = { cgpa, units, scaleTop: state.scale.top };
  return ok({ ...state, past: { ...state.past, quick } });
}

/** @returns {ActionResult} */

const newPastCourse = (course) => ({
  id: makeId(),
  name: course?.name ?? '',
  units: course?.units,
  grade: course?.grade,
});

export function addPastCourse(state, course) {
  const c = newPastCourse(course);
  const errors = [];
  checkPastFields(c, state.scale, errors);
  if (errors.length) return reject(state, errors);
  return ok({ ...state, past: { ...state.past, courses: [...state.past.courses, c] } });
}

/** @returns {ActionResult} */
export function updatePastCourse(state, id, changes) {
  const i = state.past.courses.findIndex((c) => c.id === id);
  if (i < 0) return reject(state, [E('id', 'That course was not found.')]);
  const fields = pick(changes, ['name', 'units', 'grade']);
  const errors = [];
  checkPastFields(fields, state.scale, errors);
  if (errors.length) return reject(state, errors);
  const courses = state.past.courses.map((c, j) => (j === i ? { ...c, ...fields } : c));
  return ok({ ...state, past: { ...state.past, courses } });
}

/** Removing the last course switches back to quick entry. */
export function removePastCourse(state, id) {
  if (!state.past.courses.some((c) => c.id === id)) return reject(state, [E('id', 'That course was not found.')]);
  return ok({ ...state, past: { ...state.past, courses: state.past.courses.filter((c) => c.id !== id) } });
}

// ---------- Semester plan (Stories 3, 5, 7) ----------

const newPlanCourse = (course) => ({
  id: makeId(),
  name: course?.name ?? '',
  code: course?.code ?? '',
  units: course?.units,
  type: course?.type ?? 'core',
  difficulty: course?.difficulty ?? 'medium',
  grade: course?.grade,
});

/** Defaults: type 'core', difficulty 'medium', code ''. */
export function addPlanCourse(state, course) {
  const c = newPlanCourse(course);
  const errors = [];
  checkPlanFields(c, state.scale, errors);
  if (errors.length) return reject(state, errors);
  return ok({ ...state, plan: [...state.plan, c] });
}

/** Only the fields being changed are checked, so a flagged course can still be edited. */
export function updatePlanCourse(state, id, changes) {
  const i = state.plan.findIndex((c) => c.id === id);
  if (i < 0) return reject(state, [E('id', 'That course was not found.')]);
  const fields = pick(changes, ['name', 'code', 'units', 'type', 'difficulty', 'grade']);
  const errors = [];
  checkPlanFields(fields, state.scale, errors);
  if (errors.length) return reject(state, errors);
  return ok({ ...state, plan: state.plan.map((c, j) => (j === i ? { ...c, ...fields } : c)) });
}

/** @returns {ActionResult} */
export function removePlanCourse(state, id) {
  if (!state.plan.some((c) => c.id === id)) return reject(state, [E('id', 'That course was not found.')]);
  return ok({ ...state, plan: state.plan.filter((c) => c.id !== id) });
}

/** @returns {ActionResult} */
export function setFreeHours(state, hours) {
  if (hours != null && (!isNum(hours) || hours < 0)) {
    return reject(state, [E('freeHours', 'Free hours must be 0 or more.')]);
  }
  return ok({ ...state, freeHours: hours });
}

// ---------- Adding many courses at once (review item 5) ----------

const BATCH_FIELDS = ['name', 'code', 'units', 'grade'];
const isEmptyValue = (v) => v == null || (typeof v === 'string' && v.trim() === '');

/** A row the student left completely empty (spare rows in a table form). */
export function isBlankRow(row) {
  return !row || typeof row !== 'object' || BATCH_FIELDS.every((k) => isEmptyValue(row[k]));
}

/**
 * Shared batch logic: build every non-blank row, check them all, and add all or nothing.
 * Errors carry `row`: the row's index in the list that was passed in (0 = first row).
 */
function addMany(state, rows, build, check) {
  if (!Array.isArray(rows)) {
    return { built: null, errors: [{ row: null, ...E('courses', 'Expected a list of courses.') }] };
  }
  const built = [];
  const errors = [];
  rows.forEach((row, index) => {
    if (isBlankRow(row)) return;
    const course = build(row);
    const rowErrors = [];
    check(course, state.scale, rowErrors);
    for (const e of rowErrors) errors.push({ row: index, ...e });
    built.push(course);
  });
  return { built, errors };
}

/**
 * Add several plan courses in one step (e.g. a table form).
 * All or nothing: if any row is invalid, nothing is added and every error is returned
 * as { row, field, message }. Completely empty rows are skipped.
 */
export function addPlanCourses(state, courses) {
  const { built, errors } = addMany(state, courses, newPlanCourse, checkPlanFields);
  if (errors.length) return reject(state, errors);
  if (built.length === 0) return ok(state);
  return ok({ ...state, plan: [...state.plan, ...built] });
}

/** Add several past courses in one step. Same rules as addPlanCourses. */
export function addPastCourses(state, courses) {
  const { built, errors } = addMany(state, courses, newPastCourse, checkPastFields);
  if (errors.length) return reject(state, errors);
  if (built.length === 0) return ok(state);
  return ok({ ...state, past: { ...state.past, courses: [...state.past.courses, ...built] } });
}

// ---------- Target (Story 4) ----------

/** Clears className. */
export function setTargetCGPA(state, cgpa) {
  const errors = [];
  if (cgpa != null) checkCgpa(cgpa, state.scale, errors, 'cgpa');
  if (errors.length) return reject(state, errors);
  return ok({ ...state, target: { ...state.target, cgpa, className: null } });
}

/** Sets cgpa to that class's minimum. */
export function setTargetClass(state, className) {
  const level = state.scale.levels.find((l) => l.name === className);
  if (!level) return reject(state, [E('className', 'Pick a class of degree from your scale.')]);
  return ok({ ...state, target: { ...state.target, cgpa: level.min, className: level.name } });
}

/** Only used when the plan is empty. */
export function setSemesterUnits(state, units) {
  if (units != null && (!isNum(units) || units <= 0 || !Number.isInteger(units))) {
    return reject(state, [E('semesterUnits', 'Units must be a whole number above 0.')]);
  }
  return ok({ ...state, target: { ...state.target, semesterUnits: units } });
}

// ---------- Exam calculator (Story 6) ----------

/** @returns {ActionResult} */
export function setExamCourseName(state, name) {
  if (typeof name !== 'string') return reject(state, [E('courseName', 'Enter text.')]);
  return ok({ ...state, exam: { ...state.exam, courseName: name } });
}

/** Leave score as null for the exam. */
export function addExamPart(state, part) {
  const p = {
    id: makeId(),
    name: part?.name ?? '',
    weight: part?.weight,
    score: part?.score ?? null,
    max: part?.max ?? null,
  };
  const errors = [];
  checkExamPart(p, errors);
  if (errors.length) return reject(state, errors);
  return ok({ ...state, exam: { ...state.exam, parts: [...state.exam.parts, p] } });
}

/** The merged part is checked as a whole, because score and max depend on each other. */
export function updateExamPart(state, id, changes) {
  const i = state.exam.parts.findIndex((p) => p.id === id);
  if (i < 0) return reject(state, [E('id', 'That part was not found.')]);
  const next = { ...state.exam.parts[i], ...pick(changes, ['name', 'weight', 'score', 'max']) };
  const errors = [];
  checkExamPart(next, errors);
  if (errors.length) return reject(state, errors);
  const parts = state.exam.parts.map((p, j) => (j === i ? next : p));
  return ok({ ...state, exam: { ...state.exam, parts } });
}

/** @returns {ActionResult} */
export function removeExamPart(state, id) {
  if (!state.exam.parts.some((p) => p.id === id)) return reject(state, [E('id', 'That part was not found.')]);
  return ok({ ...state, exam: { ...state.exam, parts: state.exam.parts.filter((p) => p.id !== id) } });
}
