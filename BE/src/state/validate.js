// Input checks used by the actions. Each check pushes { field, message } errors
// onto the array it is given; actions reject the change if any were pushed.

import { pointsOf } from '../calc/totals.js';
import { COURSE_TYPES, DIFFICULTIES } from './schema.js';

export const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
export const E = (field, message) => ({ field, message });
export const sameText = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();


export function checkUnits(x, errors, field = 'units') {
  if (!isNum(x) || x < 0 || !Number.isInteger(x)) {
    errors.push(E(field, 'Units must be a whole number, 0 or more.'));
  }
}

export function checkGrade(x, scale, errors) {
  if (pointsOf(scale, x) === undefined) {
    errors.push(E('grade', `Pick a grade from your scale: ${scale.grades.map((g) => g.letter).join(', ')}.`));
  }
}

export function checkCgpa(x, scale, errors, field) {
  if (!isNum(x) || x < 0 || x > scale.top) {
    errors.push(E(field, `Enter a CGPA between 0 and ${scale.top.toFixed(2)}.`));
  }
}

export function checkText(x, errors, field) {
  if (typeof x !== 'string') errors.push(E(field, 'Enter text.'));
}

export function checkOneOf(x, list, errors, field) {
  if (!list.includes(x)) errors.push(E(field, `Choose one of: ${list.join(', ')}.`));
}

export function checkPlanFields(fields, scale, errors) {
  if ('name' in fields) checkText(fields.name, errors, 'name');
  if ('code' in fields) checkText(fields.code, errors, 'code');
  if ('units' in fields) checkUnits(fields.units, errors);
  if ('type' in fields) checkOneOf(fields.type, COURSE_TYPES, errors, 'type');
  if ('difficulty' in fields) checkOneOf(fields.difficulty, DIFFICULTIES, errors, 'difficulty');
  if ('grade' in fields) checkGrade(fields.grade, scale, errors);
}

export function checkPastFields(fields, scale, errors) {
  if ('name' in fields) checkText(fields.name, errors, 'name');
  if ('units' in fields) checkUnits(fields.units, errors);
  if ('grade' in fields) checkGrade(fields.grade, scale, errors);
}

export function checkGradeDef(g, others, errors) {
  if (typeof g.letter !== 'string' || g.letter.trim() === '') {
    errors.push(E('letter', 'Enter a letter for the grade.'));
  } else if (others.some((o) => sameText(o.letter, g.letter))) {
    errors.push(E('letter', `There is already a grade "${g.letter.trim()}".`));
  }
  if (!isNum(g.min) || g.min < 0 || g.min > 100) {
    errors.push(E('min', 'Minimum % must be between 0 and 100.'));
  } else if (others.some((o) => o.min === g.min)) {
    errors.push(E('min', 'Each grade needs a different minimum %.'));
  }
  if (!isNum(g.points) || g.points < 0 || !Number.isInteger(g.points)) {
    errors.push(E('points', 'Points must be a whole number, 0 or more.'));
  }
}

export function checkLevelDef(l, others, top, errors) {
  if (typeof l.name !== 'string' || l.name.trim() === '') {
    errors.push(E('name', 'Enter a name for the class of degree.'));
  } else if (others.some((o) => sameText(o.name, l.name))) {
    errors.push(E('name', `There is already a class called "${l.name.trim()}".`));
  }
  if (!isNum(l.min) || l.min < 0 || l.min > top) {
    errors.push(E('min', `Minimum CGPA must be between 0 and ${top.toFixed(2)}.`));
  }
}

export function checkExamPart(p, errors) {
  checkText(p.name, errors, 'name');
  if (!isNum(p.weight) || p.weight < 0 || p.weight > 100) {
    errors.push(E('weight', 'Weight must be between 0 and 100.'));
  }
  const maxOk = isNum(p.max) && p.max > 0;
  if (p.score != null) {
    if (!maxOk) errors.push(E('max', 'Enter a maximum score above 0.'));
    if (!isNum(p.score) || p.score < 0) {
      errors.push(E('score', 'Score must be 0 or more.'));
    } else if (!Number.isInteger(p.score)) {
      errors.push(E('score', 'Scores must be whole numbers.'));
    } else if (maxOk && p.score > p.max) {
      errors.push(E('score', "Score can't be more than the maximum."));
    }
  } else if (p.max != null && !maxOk) {
    errors.push(E('max', 'Enter a maximum score above 0.'));
  }
}

// Single-course check, returning messages only (handy for forms).
export function validateCourse(c, scale) {
  const errors = [];
  if (!Number.isFinite(c.units) || c.units < 0) errors.push('Units must be 0 or more.');
  else if (!Number.isInteger(c.units)) errors.push('Units must be a whole number.');
  if (c.grade != null && pointsOf(scale, c.grade) === undefined) {
    errors.push(`Grade "${c.grade}" is not in your grading scale. Pick a new grade.`);
  }
  return errors;
}
