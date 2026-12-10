// The 14 worked examples from the MVP Build Spec, section 5 (5.0 scale).
// The spec calls these "the definition of correct": every result must match.
//
// Each example:
//   n         the example number in the spec
//   checks    what it checks (the spec's wording)
//   given     the starting point, as the inputs a student would enter
//   expect    the results, as the screens show them (2 decimals unless noted)
//
// Shared starting point in examples 3–8: CGPA 3.80 over 60 units (228 points).

const PAST = { cgpa: 3.8, units: 60 };
const FIVE_THREE_UNIT_COURSES = [1, 2, 3, 4, 5].map((i) => ({ name: `Course ${i}`, units: 3, grade: 'B' }));

export const workedExamples = [
  {
    n: 1,
    checks: 'CGPA after a semester',
    given: {
      quickPast: PAST,
      plan: [
        { name: 'Course A', units: 3, grade: 'A' },
        { name: 'Course B', units: 4, grade: 'B' },
        { name: 'Course C', units: 2, grade: 'C' },
      ],
    },
    // past total 228, this semester 37, 69 units in all
    expect: { semesterGPA: '4.11', projectedCGPA: '3.84', totalUnits: 9 },
  },
  {
    n: 2,
    checks: 'CGPA from full history',
    given: {
      pastCourses: [
        { name: 'P1', units: 3, grade: 'A' },
        { name: 'P2', units: 3, grade: 'B' },
        { name: 'P3', units: 2, grade: 'C' },
        { name: 'P4', units: 2, grade: 'D' },
      ],
    },
    // 10 units, total 37
    expect: { cgpa: '3.70', units: 10, pastMode: 'full' },
  },
  {
    n: 3,
    checks: 'Target out of reach',
    given: { quickPast: PAST, targetCGPA: 4.5, semesterUnits: 15 },
    expect: { status: 'unreachable', neededGPA: '7.30', maxCGPA: '4.04', exampleSets: 0 },
  },
  {
    n: 4,
    checks: 'Target reachable',
    given: { quickPast: PAST, targetCGPA: 4.0, plan: FIVE_THREE_UNIT_COURSES },
    // "All A's works"
    expect: { status: 'needed', neededGPA: '4.80', firstExample: ['A', 'A', 'A', 'A', 'A'] },
  },
  {
    n: 5,
    checks: 'Target reachable, easier',
    given: { quickPast: PAST, targetCGPA: 3.5, semesterUnits: 15 },
    expect: { status: 'needed', neededGPA: '2.30' },
  },
  {
    n: 6,
    checks: 'Target already secured',
    given: { quickPast: PAST, targetCGPA: 3.0, semesterUnits: 15 },
    // GPA needed −0.20, so "Already secured"
    expect: { status: 'secured', neededGPA: '-0.20' },
  },
  {
    n: 7,
    checks: 'Elective helps',
    given: { quickPast: PAST, plan: [{ name: 'Elective', units: 2, grade: 'A', type: 'elective' }] },
    expect: { with: '3.84', without: '3.80', diff: '+0.04' },
  },
  {
    n: 8,
    checks: 'Elective hurts',
    given: { quickPast: PAST, plan: [{ name: 'Elective', units: 2, grade: 'C', type: 'elective' }] },
    expect: { with: '3.77', without: '3.80', diff: '−0.03' },
  },
  {
    n: 9,
    checks: 'Exam score needed',
    given: {
      examParts: [
        { name: 'Tests', weight: 30, score: 24, max: 30 },
        { name: 'Exam', weight: 70, max: 70 },
      ],
    },
    expect: {
      earned: '24.00',
      grades: {
        A: { status: 'needed', marks: 46, percent: '65.7%' },
        B: { status: 'needed', marks: 36, percent: '51.4%' },
        C: { status: 'needed', marks: 26, percent: '37.1%' },
        D: { status: 'needed', marks: 21, percent: '30.0%' },
        E: { status: 'needed', marks: 16, percent: '22.9%' },
      },
    },
  },
  {
    n: 10,
    checks: 'Grade out of reach',
    given: {
      examParts: [
        { name: 'Tests', weight: 50, score: 10, max: 50 },
        { name: 'Exam', weight: 50, max: 100 },
      ],
    },
    expect: {
      grades: {
        A: { status: 'unreachable', marks: 60, percent: '120.0%' },
        B: { status: 'needed', marks: 50, percent: '100.0%' },
        C: { status: 'needed', marks: 40, percent: '80.0%' },
      },
    },
  },
  {
    n: 11,
    checks: 'Grade already secured',
    given: {
      examParts: [
        { name: 'Coursework', weight: 60, score: 55, max: 60 },
        { name: 'Exam', weight: 40, max: 100 },
      ],
    },
    // E (minimum 40) needs −15: secured
    expect: { grades: { E: { status: 'secured', marks: -15 } } },
  },
  {
    n: 12,
    checks: 'Study hours',
    given: {
      quickPast: PAST,
      plan: [
        { name: 'Hard', units: 4, grade: 'B', difficulty: 'hard' },
        { name: 'Easy', units: 3, grade: 'B', difficulty: 'easy' },
        { name: 'Medium', units: 3, grade: 'B', difficulty: 'medium' },
      ],
    },
    expect: { hours: ['13.0', '6.0', '7.5'], totalHours: '26.5' },
  },
  {
    n: 13,
    checks: 'Next class of degree',
    given: { quickPast: { cgpa: 3.84, units: 69 } },
    expect: { cgpa: '3.84', nextClass: 'First Class', gap: '0.66' },
  },
  {
    n: 14,
    checks: 'Nothing entered yet',
    given: {},
    // Shows "–" and no error
    expect: { cgpa: '–', hasPast: false },
  },
];
