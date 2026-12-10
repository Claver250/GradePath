# GradePath
 
A mobile-first website that helps university students see their CGPA, simulate grades, and work out what they need to hit a target. No sign-up: everything a student enters stays in their own browser.
 
The app answers four questions in under two minutes:
 
1. **Where do I stand?** CGPA, units, and the gap to the next class of degree
2. **What if I get these grades?** Live semester GPA and new CGPA
3. **What do I need to reach my target?** The GPA needed, or "not reachable" with the highest possible CGPA
4. **What do I need in the exam?** The score needed for each grade
 
## Repository layout
 
```
GradePath/
├── BE/          gradepath-core: calculations, state, storage, analytics (no server)
├── FE/          the website (screens and UI)
└── .gitignore
```
 
There is no backend server. `BE` is a JavaScript library that the frontend imports. When the site is built, the bundler puts it inside the frontend's JavaScript, and everything runs in the student's browser.
 
```
FE screens ──▶ actions (validate, update state) ──▶ save() to localStorage
     ▲                                                    │
     └──────────── derive(state) ◀── every render ────────┘
```
 
## Getting started
 
Requires **Node.js 18 or newer** (`node --version`).
 
```bash
git clone <repo-url>
cd GradePath
```
 
### Backend (BE)
 
No dependencies to install.
 
```bash
cd BE
npm test          # runs all tests, including the spec's 14 worked examples
npm run try       # prints sample results for every screen
```
 
| Command | What it does |
| --- | --- |
| `npm test` | Run every test |
| `npm run test:watch` | Re-run tests on every save |
| `npm run coverage` | Show which lines the tests cover |
| `npm run try` | Run `scripts/try.mjs`, a hands-on example you can edit |
| `node --test test/calc/calc.test.js` | Run one test file |
 
### Frontend (FE)
 
```bash
cd FE
npm install       # also links ../BE as gradepath-core
npm run dev       # local dev server
npm run build     # production build in FE/dist
```
 
`FE/package.json` links the backend locally, so changes in `BE` show up in the frontend straight away:
 
```json
"dependencies": {
  "gradepath-core": "file:../BE"
}
```
 
## Using gradepath-core
 
```js
import { load, save, deleteAll, actions, derive, track } from 'gradepath-core';
 
let state = load();                                   // once, when the app opens
 
const { state: next, errors } = actions.addPlanCourse(state, {
  name: 'Maths', units: 3, grade: 'A',
});
if (errors.length === 0) { state = next; save(state); }
else showErrors(errors);                              // [{ field, message }]
 
const view = derive(state);                           // on every render
view.home.cgpaText;            // "3.80"
view.plan.projectedCGPAText;   // "3.84"
view.target.status;            // "needed" | "secured" | "unreachable" | ...
```
 
Rules for the frontend:
 
- **Never change `state` directly.** Always use an action; it validates input and returns a new state.
- **Never calculate in the UI.** Render the `...Text` fields from `derive()`; they are already formatted and never show "NaN".
- **Save after every successful action.** There is no save button.
 
The full contract (state shape, every action, every `derive()` field, status wording, analytics events) is in the **Frontend Integration Guide**: <link to the guide>.
 
## BE structure
 
```
BE/
├── src/
│   ├── app.js            public API: the only file the frontend imports
│   ├── calc/             pure maths: GPA, CGPA, target, elective, exam, study hours, class of degree
│   ├── config/           grading scales (5.0, 4.0) and study-hour constants
│   ├── state/            schema, actions, selectors (derive), validation
│   ├── storage/          load / save / deleteAll, migrations, repair of damaged data
│   └── analytics/        track() and the Umami sender; never sends grades
├── test/                 one test file per area, plus the spec's worked examples
└── scripts/try.mjs       hands-on example
```
 
## Grading scales
 
**5.0 (default)**: A 70+ = 5, B 60+ = 4, C 50+ = 3, D 45+ = 2, E 40+ = 1, F = 0. E is the lowest pass.
 
| Class of degree | 5.0 scale | 4.0 scale |
| --- | --- | --- |
| First Class | 4.50–5.00 | 3.50–4.00 |
| Second Class Upper | 3.50–4.49 | 3.00–3.49 |
| Second Class Lower | 2.40–3.49 | 2.00–2.99 |
| Third Class | 1.50–2.39 | 1.00–1.99 |
| Pass | 1.00–1.49 | 0.50–0.99 |
 
**4.0**: A 70+ = 4, B 60+ = 3, C 50+ = 2, D 45+ = 1, F below 45 = 0. D is the lowest pass. Students can edit any scale in Setup.
 
Classes are decided on the CGPA as shown to 2 decimals, so the class always matches the number on screen.
 
## Data and privacy
 
- Data is saved in the browser's `localStorage` under the key `gradepath:v1`. It never leaves the student's device.
- Data stays on one device and browser. Clearing browser data erases it. Accounts and syncing are planned for v2.
- Analytics sends only five event names (`setup_completed`, `history_saved`, `plan_created`, `target_solved`, `exam_calculated`) with at most one allowed value each. Grades, CGPAs, course names and scores are never sent.
- "Delete all my data" in Setup clears everything.
 
## Deployment
 
The site is static (HTML, CSS and JavaScript only) and is deployed from this repository:
 
| Setting | Value |
| --- | --- |
| Root directory | `FE` |
| Build command | `npm run build` |
| Output directory | `dist` |
 
Every push to `main` redeploys. Pull requests get their own preview link.
 
## Contributing
 
- Work on a branch and open a pull request into `main`.
- Run `npm test` in `BE` before pushing. Every change to the maths must keep the 14 worked examples passing.
- Changes to the integration contract (action names, `derive()` fields) are made in the guide first, then in code.
 