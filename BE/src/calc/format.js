// Rounding and display. Never round between steps: round once, with round2().

// Tolerance for floating-point comparisons (e.g. 3.8 * 60 = 227.99999999999997 in JS).
export const EPS = 1e-9;

export function round2(n) {
  const r = Math.round(Math.abs(n) * 100 + 1e-7) / 100;
  return r === 0 ? 0 : Math.sign(n) * r;
}

// Display helper: 2 decimals, or "–" when there is nothing to show. Never "NaN".
export function fmt(n) {
  return n == null || !Number.isFinite(n) ? '–' : round2(n).toFixed(2);
}
