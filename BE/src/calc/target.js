// Target solver: GPA needed this semester, and example grade sets.
import { EPS } from './format.js';
import { pastTotals } from './totals.js';

const planUnits = (plan = []) => plan.reduce((s, c) => s + (c.units > 0 ? c.units : 0), 0);

// Returns { status: 'secured' | 'unreachable' | 'needed' | 'needs-units', needed, maxCGPA, examples }
export function requiredGPA({ target, past, plan = [], semesterUnits, scale }) {
  const p = pastTotals(past, scale);
  const fromPlan = planUnits(plan);
  const units = fromPlan > 0 ? fromPlan : semesterUnits;
  if (!(units > 0)) return { status: 'needs-units' };

  const needed = (target * (p.units + units) - p.qp) / units;
  const maxCGPA = (p.qp + scale.top * units) / (p.units + units);

  if (needed <= EPS) return { status: 'secured', needed, maxCGPA };
  if (needed > scale.top + EPS) return { status: 'unreachable', needed, maxCGPA };

  const examples = fromPlan > 0 ? exampleGrades(plan, needed, scale) : [];
  return { status: 'needed', needed, maxCGPA, examples };
}

// Up to 3 sets of grades that reach the needed semester GPA. Returns
// [{ label, grades: { [courseId]: letter } }], identical sets removed.
export function exampleGrades(plan, needed, scale) {
  const courses = plan.filter((c) => c.units > 0);
  const totalUnits = planUnits(courses);
  const asc = [...scale.grades].sort((a, b) => a.points - b.points);
  const top = asc[asc.length - 1];
  const pass = scale.grades.find((g) => g.letter === scale.lowestPass);
  const qpTarget = needed * totalUnits - EPS;

  const sets = [];

  // 1. Same grade everywhere: lowest grade whose points >= needed.
  const same = asc.find((g) => g.points >= needed - EPS) ?? top;
  sets.push({
    label: `${same.letter} in every course`,
    grades: Object.fromEntries(courses.map((c) => [c.id, same.letter])),
  });

  // 2 & 3. Start everything at the lowest pass, raise courses in order.
  // A custom scale with no passing grade only gets the same-grade set.
  if (!pass) return sets;
  const strategies = [
    ['Aim highest in your biggest courses', (a, b) => b.units - a.units],
    ['Aim highest in your smallest courses', (a, b) => a.units - b.units],
  ];
  for (const [label, order] of strategies) {
    const grades = Object.fromEntries(courses.map((c) => [c.id, pass.letter]));
    let qp = pass.points * totalUnits;
    for (const c of [...courses].sort(order)) {
      if (qp >= qpTarget) break;
      const base = qp - pass.points * c.units;
      const pick =
        asc.find((g) => g.points >= pass.points && base + g.points * c.units >= qpTarget) ?? top;
      grades[c.id] = pick.letter;
      qp = base + pick.points * c.units;
    }
    sets.push({ label, grades });
  }

  const seen = new Set();
  return sets.filter((s) => {
    const key = courses.map((c) => s.grades[c.id]).join(',');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
