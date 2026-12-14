// GradePath selectors: derive(state) returns every value each screen shows.
// Every number comes with a ...Text version, already formatted. The UI renders
// the Text version and never does maths. No result is ever "NaN" or "undefined".

import { fmt, round2 } from '../calc/format.js';
import { pointsOf, pastTotals, semesterGPA, cgpa, courseImpact, quickIsStale } from '../calc/totals.js';
import { requiredGPA } from '../calc/target.js';
import { electiveImpact, ELECTIVE_RULE } from '../calc/elective.js';
import { examScore } from '../calc/exam.js';
import { studyPlan } from '../calc/study.js';
import { classOfDegree } from '../calc/degreeClass.js';

/** @typedef {import('./schema.js').State} State */

// ---------- formatting ----------

const valid = (n) => n != null && Number.isFinite(n);

/** 1 decimal ("7.5"), or "–". */
export function fmt1(n) {
  if (!valid(n)) return '–';
  const r = Math.round(Math.abs(n) * 10 + 1e-7) / 10;
  return (n < 0 && r > 0 ? '-' : '') + r.toFixed(1);
}

/** 2 decimals with a sign: "+0.04", "−0.03", "0.00", or "–". */
export function signed2(n) {
  if (!valid(n)) return '–';
  const r = round2(n);
  const sign = r > 0 ? '+' : r < 0 ? '−' : '';
  return sign + Math.abs(r).toFixed(2);
}

const sumUnits = (courses) => courses.reduce((s, c) => s + (c.units > 0 ? c.units : 0), 0);
const isFlagged = (scale, c) => pointsOf(scale, c.grade) === undefined;

/** Message for a quick-entry CGPA typed on another scale, or null. */
function quickNotice(state) {
  if (state.past.courses.length || !quickIsStale(state.past, state.scale)) return null;
  const was = state.past.quick.scaleTop;
  const from = was != null ? `the ${was.toFixed(1)} scale` : 'a different scale';
  return `Your CGPA was entered on ${from}. Enter it again for the ${state.scale.top.toFixed(1)} scale.`;
}

function pastMode(past) {
  if (past.courses.length) return 'full';
  const q = past.quick;
  return q && q.units > 0 && valid(q.cgpa) ? 'quick' : 'none';
}

// ---------- screens ----------

function homeView(state, totals, hasPast) {
  const current = hasPast ? totals.qp / totals.units : null;
  const cls = classOfDegree(current, state.scale.levels);
  return {
    hasPast,
    pastMode: pastMode(state.past),
    cgpa: current,
    cgpaText: fmt(current),
    units: totals.units,
    unitsText: String(totals.units),
    currentClass: cls.current?.name ?? null,
    nextClass: cls.next?.name ?? null,
    gap: cls.gap,
    gapText: fmt(cls.gap),
    quickNeedsUpdate: quickNotice(state) !== null,
    quickNeedsUpdateText: quickNotice(state),
  };
}

function pastView(state) {
  const courses = state.past.courses.map((c) => ({ ...c, flagged: isFlagged(state.scale, c) }));
  return {
    mode: pastMode(state.past),
    quick: state.past.quick,
    quickNeedsUpdate: quickNotice(state) !== null,
    quickNeedsUpdateText: quickNotice(state),
    courses,
    flaggedCount: courses.filter((c) => c.flagged).length,
  };
}

function planView(state, hasPast) {
  const { scale, plan, past } = state;
  const semGPA = semesterGPA(plan, scale);
  const projected = cgpa(past, plan, scale);
  const study = studyPlan(plan, state.freeHours ?? undefined);

  const courses = plan.map((c, i) => {
    const impact = courseImpact(past, plan, c.id, scale);
    const hours = study.perCourse[i].hours;
    let elective = null;
    if (c.type === 'elective') {
      const e = electiveImpact(past, plan, c.id, scale);
      elective = {
        with: e.with, without: e.without, diff: e.diff,
        withText: fmt(e.with), withoutText: fmt(e.without), diffText: signed2(e.diff),
      };
    }
    return {
      ...c,
      ifA: impact.ifTop, ifAText: fmt(impact.ifTop),
      ifF: impact.ifBottom, ifFText: fmt(impact.ifBottom),
      hours, hoursText: fmt1(hours),
      flagged: isFlagged(scale, c),
      elective,
    };
  });

  return {
    needsPast: !hasPast,
    isEmpty: plan.length === 0,
    semesterGPA: semGPA, semesterGPAText: fmt(semGPA),
    projectedCGPA: projected, projectedCGPAText: fmt(projected),
    totalUnits: sumUnits(plan),
    courses,
    flaggedCount: courses.filter((c) => c.flagged).length,
    study: { total: study.total, totalText: fmt1(study.total), freeHours: state.freeHours, over: study.over },
    electiveRule: ELECTIVE_RULE,
  };
}

function targetView(state, hasPast) {
  const { target, plan, scale } = state;
  const fromPlan = sumUnits(plan);
  const base = {
    status: 'no-target',
    target: target.cgpa, targetText: fmt(target.cgpa),
    className: target.className,
    needed: null, neededText: '–',
    maxCGPA: null, maxCGPAText: '–',
    semesterUnits: fromPlan > 0 ? fromPlan : target.semesterUnits,
    unitsFromPlan: fromPlan > 0,
    examples: [],
  };
  if (!hasPast) return { ...base, status: 'needs-past' };
  if (target.cgpa == null) return base;

  const r = requiredGPA({ target: target.cgpa, past: state.past, plan, semesterUnits: target.semesterUnits, scale });
  if (r.status === 'needs-units') return { ...base, status: 'needs-units' };

  const counted = plan.filter((c) => c.units > 0);
  const examples = (r.examples ?? []).map((set) => ({
    label: set.label,
    grades: counted.map((c) => ({ courseId: c.id, name: c.name, units: c.units, grade: set.grades[c.id] })),
  }));
  return {
    ...base,
    status: r.status,
    needed: r.needed, neededText: fmt(r.needed),
    maxCGPA: r.maxCGPA, maxCGPAText: fmt(r.maxCGPA),
    examples,
  };
}

function examView(state) {
  const { parts, courseName } = state.exam;
  const base = { courseName, status: 'empty', error: null, warning: null, earned: null, earnedText: '–', results: [] };
  if (!parts.length) return base;

  const r = examScore(parts, state.scale);
  if (r.error) return { ...base, status: 'error', error: r.error };

  const exam = parts.find((p) => p.score == null || p.score === '');
  const results = r.results.map((x) => {
    const secured = x.status === 'secured';
    const showScore = x.status === 'needed' && x.examMarksNeeded != null;
    return {
      grade: x.letter,
      status: x.status,
      marksNeeded: x.marksNeeded,
      marksNeededText: secured ? '–' : fmt(x.marksNeeded),
      percentNeeded: x.percentNeeded,
      percentText: secured ? '–' : `${fmt1(x.percentNeeded)}%`,
      examScoreNeeded: x.examMarksNeeded,
      examScoreText: showScore ? `${x.examMarksNeeded} / ${exam.max}` : '–',
    };
  });
  return { ...base, status: 'ready', warning: r.warning, earned: r.earned, earnedText: fmt(r.earned), results };
}

// ---------- public ----------

/** @param {State} state */
export function derive(state) {
  const totals = pastTotals(state.past, state.scale);
  const hasPast = totals.units > 0;
  return {
    setupDone: Boolean(state.setupDone),
    home: homeView(state, totals, hasPast),
    past: pastView(state),
    plan: planView(state, hasPast),
    target: targetView(state, hasPast),
    exam: examView(state),
  };
}
