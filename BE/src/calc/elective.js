// Elective what-if: CGPA with and without one course.
import { cgpa } from './totals.js';

export function electiveImpact(past, plan, electiveId, scale) {
  const withIt = cgpa(past, plan, scale);
  const without = cgpa(past, plan.filter((c) => c.id !== electiveId), scale);
  const diff = withIt != null && without != null ? withIt - without : null;
  return { with: withIt, without, diff };
}

export const ELECTIVE_RULE =
  'An elective only raises your CGPA if its grade points are higher than your current CGPA.';
