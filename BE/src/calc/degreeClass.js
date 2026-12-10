// Class of degree: current class, next class and the gap to it.
import { EPS, round2 } from './format.js';

// Classifies on the 2-decimal value, so the class always matches the number on screen.
export function classOfDegree(value, levels) {
  if (value == null || !Number.isFinite(value)) return { current: null, next: null, gap: null };
  const shown = round2(value);
  const desc = [...levels].sort((a, b) => b.min - a.min);
  const current = desc.find((l) => shown >= l.min - EPS) ?? null;
  const next = [...desc].reverse().find((l) => l.min > shown + EPS) ?? null;
  return { current, next, gap: next ? round2(next.min - shown) : null };
}
