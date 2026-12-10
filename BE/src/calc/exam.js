// Exam calculator: score needed in the exam for each grade.
import { EPS, round2 } from './format.js';

// parts: [{ name, weight, score, max }]. The single part with score == null is the exam.
export function examScore(parts, scale) {
  const exam = parts.filter((p) => p.score == null || p.score === '');
  if (exam.length !== 1) {
    return {
      error: exam.length === 0
        ? 'Leave the exam score empty so we can work out what you need.'
        : 'Only one part (the exam) can be left without a score.',
    };
  }
  for (const p of parts) {
    if (!(p.weight >= 0)) return { error: `Enter a weight of 0 or more for ${p.name || 'each part'}.` };
    if (p !== exam[0]) {
      if (!(p.max > 0)) return { error: `Enter a maximum score above 0 for ${p.name || 'each part'}.` };
      if (!(p.score >= 0 && p.score <= p.max)) {
        return { error: `${p.name || 'A score'} must be between 0 and its maximum.` };
      }
    }
  }
  const examWeight = exam[0].weight;
  if (!(examWeight > 0)) return { error: 'The exam needs a weight above 0.' };

  const weightSum = parts.reduce((s, p) => s + p.weight, 0);
  const warning =
    Math.abs(weightSum - 100) > EPS ? `The weights add up to ${round2(weightSum)}, not 100.` : null;

  const earned = parts
    .filter((p) => p !== exam[0])
    .reduce((s, p) => s + (p.score / p.max) * p.weight, 0);

  const results = scale.grades
    .filter((g) => g.min > 0)
    .sort((a, b) => b.min - a.min)
    .map((g) => {
      const marksNeeded = g.min - earned;
      const percentNeeded = (marksNeeded / examWeight) * 100;
      let status = 'needed';
      if (marksNeeded <= EPS) status = 'secured';
      else if (percentNeeded > 100 + EPS) status = 'unreachable';
      // Scores are whole numbers: round the raw exam score up to the next whole mark.
      const examMarksNeeded =
        status === 'needed' && exam[0].max > 0
          ? Math.ceil((percentNeeded / 100) * exam[0].max - EPS)
          : null;
      return { letter: g.letter, marksNeeded, percentNeeded, status, examMarksNeeded };
    });

  return { earned, warning, results };
}
