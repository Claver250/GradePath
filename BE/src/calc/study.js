// Study-hours estimate.
import { EPS } from './format.js';
import { STUDY } from '../config/study.js';

export function studyHours(course, study = STUDY) {
  const f = study.difficulty[course.difficulty] ?? study.difficulty.medium;
  return course.units > 0 ? course.units * study.hoursPerUnit * f : 0;
}

export function studyPlan(plan, freeHours, study = STUDY) {
  const perCourse = plan.map((c) => ({ id: c.id, hours: studyHours(c, study) }));
  const total = perCourse.reduce((s, c) => s + c.hours, 0);
  const over = Number.isFinite(freeHours) && freeHours >= 0 && total > freeHours + EPS;
  return { perCourse, total, over };
}
