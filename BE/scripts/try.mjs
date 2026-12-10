// Try gradepath-core by hand: node scripts/try.mjs
// Edit the steps below and re-run to see what each screen would show.
import { actions as A, derive, emptyState } from '../src/app.js';

let state = emptyState();

// Run an action; print any errors instead of failing silently.
function run(name, ...args) {
  const { state: next, errors } = A[name](state, ...args);
  if (errors.length) console.log(`✗ ${name}:`, errors.map((e) => `${e.field}: ${e.message}`).join('; '));
  else state = next;
}

// ---- Worked example 1 from the spec ----
run('setQuickPast', { cgpa: 3.8, units: 60 });
run('addPlanCourse', { name: 'Maths', units: 3, grade: 'A' });
run('addPlanCourse', { name: 'Physics', units: 4, grade: 'B', difficulty: 'hard' });
run('addPlanCourse', { name: 'French', units: 2, grade: 'C', type: 'elective' });
run('setTargetClass', 'First Class');
run('setFreeHours', 15);

// ---- Worked example 9 ----
run('addExamPart', { name: 'Tests', weight: 30, score: 24, max: 30 });
run('addExamPart', { name: 'Exam', weight: 70, max: 70 });

// ---- An invalid input, to see an error ----
run('addPlanCourse', { name: 'Bad', units: -2, grade: 'A' });

const v = derive(state);

console.log('\nHOME');
console.log(`  CGPA ${v.home.cgpaText} over ${v.home.unitsText} units · ${v.home.currentClass}`);
console.log(`  ${v.home.gapText} to ${v.home.nextClass}`);

console.log('\nPLAN');
console.log(`  Semester GPA ${v.plan.semesterGPAText} · projected CGPA ${v.plan.projectedCGPAText} · ${v.plan.totalUnits} units`);
for (const c of v.plan.courses) {
  const e = c.elective ? ` · elective ${c.elective.diffText}` : '';
  console.log(`  ${c.name.padEnd(8)} ${c.grade}  if A ${c.ifAText} / if F ${c.ifFText} · ${c.hoursText} h${e}`);
}
console.log(`  Study ${v.plan.study.totalText} h of ${v.plan.study.freeHours} free${v.plan.study.over ? '  ⚠ over' : ''}`);

console.log('\nTARGET');
console.log(`  ${v.target.className ?? v.target.targetText}: ${v.target.status}, needs ${v.target.neededText}, max ${v.target.maxCGPAText}`);
for (const s of v.target.examples) console.log(`  ${s.label}: ${s.grades.map((g) => `${g.name} ${g.grade}`).join(', ')}`);

console.log('\nEXAM');
for (const r of v.exam.results) console.log(`  ${r.grade}: ${r.status.padEnd(11)} ${r.percentText.padStart(6)}  ${r.examScoreText}`);
