// Points x units totals, GPA and CGPA.

export function pointsOf(scale, letter) {
  return scale.grades.find((g) => g.letter === letter)?.points;
}

// Sum of points x units. 0-unit courses are ignored. Courses whose grade is no
// longer in the scale (after a scale change) are left out and reported as flagged.
export function totals(courses = [], scale) {
  let qp = 0;
  let units = 0;
  const flagged = [];
  for (const c of courses) {
    if (!(c.units > 0)) continue;
    const p = pointsOf(scale, c.grade);
    if (p === undefined) {
      flagged.push(c);
      continue;
    }
    qp += p * c.units;
    units += c.units;
  }
  return { qp, units, flagged };
}

export function quickIsStale(past, scale) {
  const q = past?.quick;
  if (!q || !(q.units > 0) || !Number.isFinite(q.cgpa)) return false;
  if (q.scaleTop != null && q.scaleTop !== scale.top) return true;
  return q.cgpa > scale.top;
}

// Past results: full entry wins once any courses exist; otherwise quick entry.
export function pastTotals(past, scale) {
  if (past?.courses?.length) return totals(past.courses, scale);
  const q = past?.quick;
  if (q && q.units > 0 && Number.isFinite(q.cgpa) && !quickIsStale(past, scale)) {
    return { qp: q.cgpa * q.units, units: q.units, flagged: [] };
  }
  return { qp: 0, units: 0, flagged: [] };
}

const avg = ({ qp, units }) => (units > 0 ? qp / units : null);

export function semesterGPA(plan, scale) {
  return avg(totals(plan, scale));
}

export function cgpa(past, plan, scale) {
  const a = pastTotals(past, scale);
  const b = totals(plan, scale);
  return avg({ qp: a.qp + b.qp, units: a.units + b.units });
}

// Per-course impact: CGPA if this course gets the top grade vs F, others as set.
export function courseImpact(past, plan, courseId, scale) {
  const top = [...scale.grades].sort((x, y) => y.points - x.points)[0];
  const bottom = [...scale.grades].sort((x, y) => x.points - y.points)[0];
  const withGrade = (letter) =>
    cgpa(past, plan.map((c) => (c.id === courseId ? { ...c, grade: letter } : c)), scale);
  return { ifTop: withGrade(top.letter), ifBottom: withGrade(bottom.letter) };
}
