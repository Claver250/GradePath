// Upgrades saved data to the current schema, then repairs anything that is
// missing or the wrong type, so derive() can never crash on bad saved data.

import { VERSION, emptyState, cloneScale, COURSE_TYPES, DIFFICULTIES } from '../state/schema.js';
import { SCALE_5 } from '../config/scale.js';
import { makeId } from '../state/action.js';

/**
 * One function per version step: MIGRATIONS[n] turns version n data into version n + 1.
 * When the schema changes, bump VERSION in schema.js and add a step here, e.g.
 *   1: (s) => ({ ...s, target: { ...s.target, deadline: null } }),
 * Steps must never throw; repair() fixes anything they leave behind.
 */
export const MIGRATIONS = {
  // 0 → 1: data saved before versioning (pre-release builds). Same shape.
  0: (s) => ({ ...s }),
  // 1 → 2: quick entry records which scale it was typed on. Data saved before this
  // was entered on the scale saved with it, so use that scale's top.
  1: (s) => {
    const quick = s?.past?.quick;
    if (!quick || typeof quick !== 'object' || quick.scaleTop != null) return { ...s };
    const top = Array.isArray(s?.scale?.grades)
      ? Math.max(0, ...s.scale.grades.map((g) => (isNum(g?.points) ? g.points : 0)))
      : null;
    // A CGPA above that top can't have been typed on it (a v1 scale switch kept it):
    // leave scaleTop unknown so it is set aside and the student re-enters it.
    const scaleTop = isNum(quick.cgpa) && top > 0 && quick.cgpa <= top ? top : null;
    return { ...s, past: { ...s.past, quick: { ...quick, scaleTop } } };
  },
};

/**
 * @param {unknown} raw parsed JSON from storage
 * @returns {object|null} data at the current version, or null if it can't be used
 */
export function migrate(raw, target = VERSION, steps = MIGRATIONS) {
  if (!isObj(raw)) return null;
  let data = raw;
  let v = Number.isInteger(raw.version) ? raw.version : 0;
  // Data from a newer app version: keep what fits the current shape (repair does that).
  if (v > target) return { ...data, version: target };
  while (v < target) {
    const step = steps[v];
    if (typeof step !== 'function') return null;
    data = { ...step(data), version: v + 1 };
    v += 1;
  }
  return data;
}

// ---------- repair ----------

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const numOrNull = (x) => (isNum(x) ? x : null);
const str = (x, fallback = '') => (typeof x === 'string' ? x : fallback);
const units = (x) => (isNum(x) && x >= 0 && Number.isInteger(x) ? x : 0);
const id = (x) => (typeof x === 'string' && x !== '' ? x : makeId());

function repairScale(s) {
  if (!isObj(s) || !Array.isArray(s.grades) || !Array.isArray(s.levels)) return cloneScale(SCALE_5);
  const grades = s.grades
    .filter((g) => isObj(g) && typeof g.letter === 'string' && isNum(g.min) && isNum(g.points))
    .map((g) => ({ letter: g.letter, min: g.min, points: g.points }))
    .sort((a, b) => b.min - a.min);
  if (!grades.some((g) => g.points > 0)) return cloneScale(SCALE_5);
  const levels = s.levels
    .filter((l) => isObj(l) && typeof l.name === 'string' && isNum(l.min))
    .map((l) => ({ name: l.name, min: l.min }))
    .sort((a, b) => b.min - a.min);
  const passing = grades.filter((g) => g.points > 0);
  const lowestPass = passing.some((g) => g.letter === s.lowestPass)
    ? s.lowestPass
    : [...passing].sort((a, b) => a.points - b.points)[0].letter;
  return {
    id: ['5.0', '4.0', 'custom'].includes(s.id) ? s.id : 'custom',
    top: Math.max(...grades.map((g) => g.points)),
    lowestPass,
    grades,
    levels,
  };
}

const list = (x) => (Array.isArray(x) ? x.filter(isObj) : []);

/** Returns a complete, valid State built from whatever `data` holds. Never throws. */
export function repair(data) {
  const base = emptyState();
  if (!isObj(data)) return base;
  const past = isObj(data.past) ? data.past : {};
  const quick = isObj(past.quick) ? past.quick : {};
  const target = isObj(data.target) ? data.target : {};
  const exam = isObj(data.exam) ? data.exam : {};

  return {
    version: VERSION,
    setupDone: data.setupDone === true,
    scale: repairScale(data.scale),
    past: {
      quick: { cgpa: numOrNull(quick.cgpa), units: numOrNull(quick.units), scaleTop: numOrNull(quick.scaleTop) },
      courses: list(past.courses).map((c) => ({
        id: id(c.id), name: str(c.name), units: units(c.units), grade: str(c.grade),
      })),
    },
    plan: list(data.plan).map((c) => ({
      id: id(c.id),
      name: str(c.name),
      code: str(c.code),
      units: units(c.units),
      type: COURSE_TYPES.includes(c.type) ? c.type : 'core',
      difficulty: DIFFICULTIES.includes(c.difficulty) ? c.difficulty : 'medium',
      grade: str(c.grade),
    })),
    target: {
      cgpa: numOrNull(target.cgpa),
      className: typeof target.className === 'string' ? target.className : null,
      semesterUnits: numOrNull(target.semesterUnits),
    },
    exam: {
      courseName: str(exam.courseName),
      parts: list(exam.parts).map((p) => ({
        id: id(p.id),
        name: str(p.name),
        weight: isNum(p.weight) ? p.weight : 0,
        score: numOrNull(p.score),
        max: numOrNull(p.max),
      })),
    },
    freeHours: numOrNull(data.freeHours),
  };
}
