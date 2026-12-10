// Grade scales. Grade points are integers. Each class level runs from its
// minimum (inclusive) up to the next level's minimum.

// 5.0 scale (default). Grade points are integers.
export const SCALE_5 = {
  id: '5.0',
  top: 5,
  lowestPass: 'E',
  grades: [
    { letter: 'A', min: 70, points: 5 },
    { letter: 'B', min: 60, points: 4 },
    { letter: 'C', min: 50, points: 3 },
    { letter: 'D', min: 45, points: 2 },
    { letter: 'E', min: 40, points: 1 },
    { letter: 'F', min: 0, points: 0 },
  ],
  // Each level runs from its minimum (inclusive) up to the next level's minimum.
  levels: [
    { name: 'First Class', min: 4.5 },
    { name: 'Second Class Upper', min: 3.5 },
    { name: 'Second Class Lower', min: 2.4 },
    { name: 'Third Class', min: 1.5 },
    { name: 'Pass', min: 1.0 },
  ],
};

// 4.0 scale. No E grade: D (45-49) is the lowest pass, below 45 is F.
export const SCALE_4 = {
  id: '4.0',
  top: 4,
  lowestPass: 'D',
  grades: [
    { letter: 'A', min: 70, points: 4 },
    { letter: 'B', min: 60, points: 3 },
    { letter: 'C', min: 50, points: 2 },
    { letter: 'D', min: 45, points: 1 },
    { letter: 'F', min: 0, points: 0 },
  ],
  levels: [
    { name: 'First Class', min: 3.5 },
    { name: 'Second Class Upper', min: 3.0 },
    { name: 'Second Class Lower', min: 2.0 },
    { name: 'Third Class', min: 1.0 },
    { name: 'Pass', min: 0.5 },
  ],
};
