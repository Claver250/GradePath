// GradePath state: the shape of everything the student enters (schema version 1).
// Results (CGPA, needed GPA, exam scores) are never stored here: derive() computes them.

import { SCALE_5, SCALE_4 } from '../config/scale.js';

export const VERSION = 2;

export const PRESETS = { '5.0': SCALE_5, '4.0': SCALE_4 };

export const COURSE_TYPES = ['core', 'elective'];
export const DIFFICULTIES = ['easy', 'medium', 'hard'];

/**
 * @typedef {{ letter: string, min: number, points: number }} Grade
 * @typedef {{ name: string, min: number }} ClassLevel
 * @typedef {{ id: '5.0'|'4.0'|'custom', top: number, lowestPass: string|null,
 *             grades: Grade[], levels: ClassLevel[] }} Scale
 * @typedef {{ id: string, name: string, units: number, grade: string }} PastCourse
 * @typedef {{ id: string, name: string, code: string, units: number,
 *             type: 'core'|'elective', difficulty: 'easy'|'medium'|'hard',
 *             grade: string }} PlanCourse
 * @typedef {{ id: string, name: string, weight: number,
 *             score: number|null, max: number|null }} ExamPart
 * @typedef {{
 *   version: number,
 *   setupDone: boolean,
 *   scale: Scale,
 *   past: { quick: { cgpa: number|null, units: number|null }, courses: PastCourse[] },
 *   plan: PlanCourse[],
 *   target: { cgpa: number|null, className: string|null, semesterUnits: number|null },
 *   exam: { courseName: string, parts: ExamPart[] },
 *   freeHours: number|null,
 * }} State
 * @typedef {{ field: string, message: string }} FieldError
 * @typedef {{ state: State, errors: FieldError[] }} ActionResult
 */

/** A deep copy of a scale, so presets are never changed by edits. */
export function cloneScale(scale) {
  return {
    ...scale,
    grades: scale.grades.map((g) => ({ ...g })),
    levels: scale.levels.map((l) => ({ ...l })),
  };
}

/** A fresh, empty state. Always a new object. @returns {State} */
export function emptyState() {
  return {
    version: VERSION,
    setupDone: false,
    scale: cloneScale(SCALE_5),
    past: { quick: { cgpa: null, units: null, scaleTop: null }, courses: [] },
    plan: [],
    target: { cgpa: null, className: null, semesterUnits: null },
    exam: { courseName: '', parts: [] },
    freeHours: null,
  };
}
