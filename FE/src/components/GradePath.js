'use client';
import { useEffect, useRef, useState } from 'react';
import { actions, derive, load, save, deleteAll, track, setAnalyticsSender, umamiSender } from 'gradepath-core';
import { BookOpen, LayoutDashboard, Layers3, Target, Calculator, Settings2, ShieldCheck, Check, GraduationCap, Sparkles, Plus, Clock3, Trash2, SlidersHorizontal, ChevronRight, TrendingUp, Flag, CircleCheck } from 'lucide-react';
import { Field, Select, Notice, Empty, SectionTitle, Modal, EntryDialog } from './ui';

const tabs = [ ['home', 'Overview', LayoutDashboard], ['plan', 'Semester plan', Layers3], ['target', 'Target', Target], ['exam', 'Exam calculator', Calculator] ];
const screens = ['home', 'plan', 'target', 'exam', 'past', 'setup'];

export default function GradePath() {
  const [state, setState] = useState(null); const stateRef = useRef(null);
  const [screen, setScreen] = useState('setup'); const screenRef = useRef('setup');
  const [storageOK, setStorageOK] = useState(true); const [dialog, setDialog] = useState(null);
  const [globalError, setGlobalError] = useState(''); const [pastMode, setPastMode] = useState('quick');
  useEffect(() => {
    const initial = load(); stateRef.current = initial; setState(initial);
    const route = initial.setupDone ? 'home' : 'setup'; setScreen(route); screenRef.current = route;
    window.history.replaceState(null, '', `#${route}`);
    setPastMode(initial.past.courses.length ? 'full' : 'quick');
    // The sender is inert unless the host explicitly provides an Umami client.
    setAnalyticsSender(umamiSender);
    function changed() {
      let next = window.location.hash.slice(1);
      if (!screens.includes(next)) next = 'home';
      if (!stateRef.current.setupDone) next = 'setup';
      leaveHistory(next); screenRef.current = next; setScreen(next); setDialog(null);
    }
    window.addEventListener('popstate', changed);
    return () => window.removeEventListener('popstate', changed);
  }, []);
  function leaveHistory(next) {
    if (screenRef.current === 'past' && next !== 'past') {
      const v = derive(stateRef.current); if (v.home.hasPast) track('history_saved', { mode: v.home.pastMode });
    }
  }
  function navigate(next) {
    if (!stateRef.current.setupDone && next !== 'setup') return;
    leaveHistory(next); screenRef.current = next; setScreen(next); setDialog(null); setGlobalError('');
    window.history.pushState(null, '', `#${next}`); window.scrollTo({ top: 0, behavior: 'instant' });
    requestAnimationFrame(() => document.getElementById('screen-heading')?.focus({ preventScroll: true }));
  }
  function dispatch(name, ...args) {
    const before = stateRef.current; const result = actions[name](before, ...args);
    if (result.errors.length) return result.errors;
    stateRef.current = result.state; setState(result.state); setStorageOK(save(result.state)); setGlobalError('');
    const view = derive(result.state); const prev = derive(before);
    if (name === 'completeSetup' && !before.setupDone) track('setup_completed', { scale: result.state.scale.id });
    if (!before.plan.length && result.state.plan.length) track('plan_created');
    if (['setTargetCGPA', 'setTargetClass', 'setSemesterUnits'].includes(name) && JSON.stringify(before.target) !== JSON.stringify(result.state.target) && ['secured', 'needed', 'unreachable'].includes(view.target.status)) track('target_solved', { status: view.target.status });
    if (view.exam.status === 'ready' && prev.exam.status !== 'ready') track('exam_calculated');
    return [];
  }
  function remove(name, ...args) { const errors = dispatch(name, ...args); setGlobalError(errors.map(e => e.message).join(' ')); }
  if (!state) return <div className="boot"><div className="brand-mark"><GraduationCap/></div><strong>GradePath</strong><p>Your next step, made clearer.</p></div>;
  const view = derive(state);
  const common = { state, view, dispatch, remove, navigate, open: setDialog };
  return <>
    <a className="skip-link" href="#main" onClick={e => { e.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to content</a>
    <div className="ambient" aria-hidden="true"/>
    <header className="topbar">
      <button className="brand" onClick={() => navigate(state.setupDone ? 'home' : 'setup')} aria-label="GradePath home"><span className="brand-mark"><GraduationCap size={23}/></span>GradePath<span className="brand-beta">BETA</span></button>
      <nav className="glass desktop-nav" aria-label="Main navigation">{tabs.map(([id, label, Icon]) => <button key={id} aria-label={label} title={label} disabled={!state.setupDone} aria-current={screen === id ? 'page' : undefined} onClick={() => navigate(id)}><Icon size={18}/><span>{label}</span></button>)}</nav>
      <div className="top-actions"><span className="privacy-label"><ShieldCheck size={16}/>Private by design</span><button className={`glass icon-button ${screen === 'setup' ? 'active' : ''}`} onClick={() => navigate('setup')} aria-label="Settings"><Settings2 size={20}/></button></div>
    </header>
    <main id="main" className="main-content" tabIndex={-1}>
      {!storageOK && <Notice warning>Your browser couldn’t save this change. Keep this tab open; enable browser storage or free some space before closing.</Notice>}
      {globalError && <div role="alert"><Notice warning>{globalError}</Notice></div>}
      <div key={screen} className="screen-enter">
        {screen === 'setup' && <Setup {...common}/>}
        {screen === 'home' && <Home {...common}/>}
        {screen === 'past' && <Past {...common} mode={pastMode} setMode={setPastMode}/>}
        {screen === 'plan' && <Plan {...common}/>}
        {screen === 'target' && <TargetScreen {...common}/>}
        {screen === 'exam' && <Exam {...common}/>}
      </div>
      <footer className="footer"><span><ShieldCheck size={15}/>Your grades stay in this browser. No account needed.</span><span>Made for your next chapter.</span></footer>
    </main>
    {state.setupDone && <nav className="glass mobile-nav" aria-label="Mobile navigation">{tabs.map(([id, label, Icon]) => <button key={id} aria-current={screen === id ? 'page' : undefined} onClick={() => navigate(id)}><Icon size={21}/><span>{id === 'home' ? 'Home' : id === 'plan' ? 'Plan' : id === 'exam' ? 'Exam' : label}</span></button>)}</nav>}
    {dialog && dialog !== 'delete' && <EntryDialog kind={dialog} grades={state.scale.grades} dispatch={dispatch} onClose={() => setDialog(null)}/>}
    {dialog === 'delete' && <Modal title="Delete all your data?" onClose={() => setDialog(null)}><p>This removes your grading scale, past results, semester plan, target, and exam details from this browser. This cannot be undone.</p><div className="modal-actions"><button className="button secondary" onClick={() => setDialog(null)}>Keep my data</button><button className="button danger" onClick={() => {
      const cleared = deleteAll(); stateRef.current = cleared; setState(cleared); setPastMode('quick'); setDialog(null); navigate('setup'); setStorageOK(save(cleared));
    }}>Delete all my data</button></div></Modal>}
  </>;
}

function Setup({ state, dispatch, remove, navigate, open }) {
  const first = !state.setupDone;
  return <>
    <SectionTitle eyebrow={first ? 'A little setup. A clearer future.' : 'Make it yours'} title={first ? 'Your journey starts here.' : 'Your grading system.'} description="Choose your school’s scale. We’ll take care of the numbers."/>
    <div className="setup-grid">
      <div className="stack">
        <section className="panel"><div className="section-line"><h2>Choose your scale</h2><span className="tag">Editable anytime</span></div><p className="muted">Start with a preset, then match it to your school.</p>
          <div className="preset-grid">{['5.0', '4.0'].map(id => <button key={id} className={`preset ${state.scale.id === id ? 'selected' : ''}`} aria-pressed={state.scale.id === id} onClick={() => dispatch('chooseScalePreset', id)}><span className="preset-top"><GraduationCap size={23}/><span className="radio-mark">{state.scale.id === id && <Check size={13}/>}</span></span><strong>{id}<span> point scale</span></strong><small>{id === '5.0' ? 'A–F · including E' : 'A–D and F · no E grade'}</small></button>)}</div>
          {state.scale.id === 'custom' && <Notice>You’re using a custom scale.</Notice>}
          <p className="fine-print">Presets are starting points. Confirm grade boundaries and degree classes with your school.</p>
          <details className="editor-details"><summary><SlidersHorizontal size={17}/>Customize grade boundaries</summary><div className="stack compact">{state.scale.grades.map((g, i) => <div className="scale-row" key={i}>
            <Field label="Grade" value={g.letter} onCommit={letter => dispatch('updateGrade', g.letter, { letter })}/><Field commitOnBlur label="Minimum %" numeric value={g.min} onCommit={min => dispatch('updateGrade', g.letter, { min })}/><Field label="Points" numeric value={g.points} onCommit={points => dispatch('updateGrade', g.letter, { points })}/><button className="icon-button delete-button" aria-label={`Remove grade ${g.letter}`} onClick={() => remove('removeGrade', g.letter)}><Trash2 size={17}/></button>
          </div>)}<button className="button secondary" onClick={() => open('grade')}><Plus size={17}/>Add grade</button></div></details>
        </section>
        <section className="panel"><div className="section-line"><h2>Class of degree</h2><Flag size={19} className="muted"/></div><p className="muted">The milestones along your path.</p><div className="class-list">{state.scale.levels.map((l, i) => <div className="class-preview" key={i}><span className={`class-dot class-dot-${i}`}/><span>{l.name}</span><strong>{l.min.toFixed(2)}<small> minimum</small></strong></div>)}</div>
          <details className="editor-details"><summary><SlidersHorizontal size={17}/>Customize class levels</summary><div className="stack compact">{state.scale.levels.map((l, i) => <div className="level-row" key={i}><Field label="Class name" value={l.name} onCommit={name => dispatch('updateClassLevel', i, { name })}/><Field commitOnBlur numeric label="Minimum CGPA" value={l.min} onCommit={min => dispatch('updateClassLevel', i, { min })}/><button className="icon-button delete-button" aria-label={`Remove ${l.name}`} onClick={() => remove('removeClassLevel', i)}><Trash2 size={17}/></button></div>)}<button className="button secondary" onClick={() => open('level')}><Plus size={17}/>Add class</button></div></details>
        </section>
        {state.setupDone && <section className="panel data-panel"><div><h2>Your data, your choice.</h2><p className="muted">Data stays on this device. Clearing browser data will erase it.</p></div><button className="button danger-subtle" onClick={() => open('delete')}><Trash2 size={16}/>Delete all my data</button></section>}
      </div>
      <aside className="setup-aside"><div className="journey-card"><div className="journey-orbit" aria-hidden="true"><span><GraduationCap size={48} strokeWidth={1.2}/></span><i/><b/></div><span className="tag light">YOUR NEXT CHAPTER</span><h2>Big ambitions.<br/>Clearer next steps.</h2><p>A little clarity can go a long way. Turn your results into a plan you can act on.</p><div className="journey-features"><span><CircleCheck size={18}/>Know where you stand</span><span><CircleCheck size={18}/>Explore what’s possible</span><span><CircleCheck size={18}/>Make every semester count</span></div><button className="button white" onClick={() => { dispatch('completeSetup'); navigate(first ? 'past' : 'home'); }}>{first ? 'Continue to past results' : 'Back to overview'}</button><small><ShieldCheck size={14}/>No sign-up. Just your next step.</small></div></aside>
    </div>
  </>;
}

function Home({ state, view, navigate }) {
  const h = view.home;
  return <>
    <SectionTitle eyebrow="Your academic companion" title="A clearer view of what’s next." description="Know where you stand. Make a plan. Move forward."><button className="button glass" onClick={() => navigate('past')}><BookOpen size={17}/>Past results</button></SectionTitle>
    <div className="overview-grid">
      <section className="cgpa-hero"><div className="hero-top"><span><span className="tiny-dot"/>YOUR ACADEMIC SNAPSHOT</span><span className="tag light">{state.scale.top.toFixed(1)} scale</span></div><div className="hero-middle"><div><p>Current CGPA</p><div className="hero-number" data-testid="current-cgpa">{h.cgpaText}<small>/ {state.scale.top.toFixed(2)}</small></div><span className="class-badge"><GraduationCap size={17}/>{h.currentClass || (h.hasPast ? 'Building your foundation' : 'Your story starts here')}</span></div><div className="academic-orbit" aria-hidden="true"><div/><span><GraduationCap size={42} strokeWidth={1.3}/></span></div></div><div className="hero-bottom"><span><BookOpen size={16}/>{h.unitsText} units completed</span><button onClick={() => navigate('past')}>{h.hasPast ? 'Update results' : 'Add past results'}<ChevronRight size={16}/></button></div></section>
      <section className="panel next-step"><span className="icon-tile mint"><Flag size={23}/></span><p className="eyebrow">THE NEXT MILESTONE</p><h2>{h.hasPast ? h.nextClass || h.currentClass || 'Set your own goal' : 'Start with where you are.'}</h2>{h.hasPast && h.nextClass ? <><p><strong className="milestone-number">{h.gapText}</strong> CGPA away</p><meter min="0" max={state.scale.top} value={h.cgpa} aria-label="Current CGPA on your scale"/><p className="muted">Small steps this semester can shape what comes next.</p></> : <p className="muted">{h.hasPast ? 'Keep building on your progress. Explore a target for your next semester.' : 'Add your past results to see your CGPA and your next class of degree.'}</p>}<button className="text-button" onClick={() => navigate(h.hasPast ? 'target' : 'past')}>{h.hasPast ? 'Explore a target' : 'Add your past results'}<ChevronRight size={17}/></button></section>
    </div>
    <div className="section-line section-spaced"><h2>Your next move</h2><span className="muted">A plan for every possibility</span></div>
    <div className="shortcut-grid">{[
      ['plan', Layers3, 'mint', 'Plan your semester', 'Try different grades and see how your CGPA could change.', 'Build your plan'],
      ['target', Target, 'lavender', 'Aim for something', 'Find the GPA you need to reach your next milestone.', 'Set a target'],
      ['exam', Calculator, 'peach', 'Go into exams clearer', 'Know the marks you need, before you sit the paper.', 'Calculate a score'],
    ].map(([id, Icon, color, title, desc, action]) => <button key={id} className="panel shortcut" onClick={() => navigate(id)}><span className={`icon-tile ${color}`}><Icon size={23}/></span><h3>{title}</h3><p>{desc}</p><span className="shortcut-link">{action}<ChevronRight size={17}/></span></button>)}</div>
    <section className="panel semester-preview"><div className="section-line"><div><p className="eyebrow">THIS SEMESTER, AT A GLANCE</p><h2>{view.plan.isEmpty ? 'A fresh semester. A fresh start.' : 'Your plan is taking shape.'}</h2></div><button className="button secondary" onClick={() => navigate('plan')}>{view.plan.isEmpty ? 'Start planning' : 'Open plan'}</button></div><div className="preview-stats"><div><span>Planned courses</span><strong>{state.plan.length}</strong></div><div><span>Semester units</span><strong>{view.plan.totalUnits}</strong></div><div><span>Projected CGPA</span><strong>{view.plan.needsPast ? '–' : view.plan.projectedCGPAText}</strong></div><div className="preview-note"><Sparkles size={20}/><p>Your future isn’t fixed.<br/>Explore it, one course at a time.</p></div></div></section>
    <p className="estimate-note">Projections are estimates, not a promise of future grades.</p>
  </>;
}

function GradeSelect({ course, state, onCommit, label = 'Expected grade' }) {
  return <Select label={label} value={course.grade} onCommit={onCommit}>{course.flagged && <option value={course.grade}>{course.grade} — select a new grade</option>}{state.scale.grades.map(g => <option key={g.letter} value={g.letter}>{g.letter} · {g.points} points</option>)}</Select>;
}
function Past({ state, view, dispatch, remove, navigate, open, mode, setMode }) {
  return <>
    <SectionTitle eyebrow="Your foundation" title="Every result tells a story." description="Bring your past results together. See exactly where you stand."/>
    <div className="workspace-grid"><section className="panel"><div className="segmented"><button aria-pressed={mode === 'quick'} onClick={() => setMode('quick')}>Quick entry</button><button aria-pressed={mode === 'full'} onClick={() => setMode('full')}>Course by course</button></div>
      {mode === 'quick' ? <><h2 className="space-top">A couple of numbers. That’s it.</h2><p className="muted">Use the CGPA and total units on your latest result.</p>{state.past.courses.length > 0 && <Notice warning>Your course-by-course results are currently used. Remove those courses to use quick entry; both sets of inputs are kept.</Notice>}<div className="form-grid"><Field label="Current CGPA" numeric nullable value={state.past.quick.cgpa} placeholder="e.g. 3.80" onCommit={cgpa => dispatch('setQuickPast', { ...state.past.quick, cgpa })}/><Field label="Units completed" numeric nullable value={state.past.quick.units} placeholder="e.g. 60" onCommit={units => dispatch('setQuickPast', { ...state.past.quick, units })}/></div><p className="fine-print">Enter completed units only. This semester belongs in your plan.</p></> : <><div className="section-line space-top"><h2>Completed courses</h2><button className="button secondary" onClick={() => open('past')}><Plus size={16}/>Add course</button></div>{!view.past.courses.length && <Empty icon={BookOpen} title="Your results belong here." action="Add your first past course" onAction={() => open('past')}>Add completed courses and their grades to build your academic history.</Empty>}<div className="stack">{view.past.courses.map(c => <article className="course-card" key={c.id}><div className="course-fields"><Field label="Course name" value={c.name} onCommit={name => dispatch('updatePastCourse', c.id, { name })}/><Field numeric label="Units" value={c.units} onCommit={units => dispatch('updatePastCourse', c.id, { units })}/><GradeSelect state={state} course={c} label="Grade earned" onCommit={grade => dispatch('updatePastCourse', c.id, { grade })}/><button className="icon-button delete-button" aria-label={`Remove ${c.name || 'past course'}`} onClick={() => remove('removePastCourse', c.id)}><Trash2 size={18}/></button></div>{c.flagged && <Notice warning>This grade isn’t in your scale any more. Pick a new grade.</Notice>}</article>)}</div></>}
    </section><aside className="stack"><section className="panel result-panel"><span className="icon-tile mint"><GraduationCap size={24}/></span><p className="eyebrow">YOUR STARTING POINT</p><strong className="result-number" data-testid="past-cgpa">{view.home.cgpaText}</strong><p>{view.home.currentClass || 'Current CGPA'}</p><div className="result-detail"><span>Completed units</span><strong>{view.home.unitsText}</strong></div><button className="button primary full" onClick={() => navigate('home')}>View my overview</button></section><Notice>Everything saves automatically. You can come back and update your results anytime.</Notice></aside></div>
  </>;
}

function Plan({ state, view, dispatch, remove, navigate, open }) {
  const p = view.plan;
  return <>
    <SectionTitle eyebrow="Explore the possibilities" title="Your semester, with a plan." description="Try a grade. See the difference. Find a path that works for you."><button className="button primary" onClick={() => open('plan')}><Plus size={18}/>Add course</button></SectionTitle>
    {p.needsPast && <Notice>Add your past results first to see your projected CGPA. <button className="text-button inline" onClick={() => navigate('past')}>Add past results</button></Notice>}
    <div className="glass totals-bar" aria-label="Live semester totals"><div><span>Semester GPA</span><strong data-testid="semester-gpa">{p.semesterGPAText}</strong></div><div><span>Projected CGPA</span><strong data-testid="projected-cgpa">{p.needsPast ? '–' : p.projectedCGPAText}</strong></div><div><span>Semester units</span><strong>{p.totalUnits}</strong></div><span className="live-label"><span className="tiny-dot"/>Updates live</span></div>
    <div className="workspace-grid"><div className="stack">{p.isEmpty ? <section className="panel"><Empty icon={Layers3} title="A fresh page for your semester." action="Add your first course" onAction={() => open('plan')}>Add your courses, set expected grades, and watch your plan take shape.</Empty></section> : p.courses.map((c, index) => <article className="panel plan-course" key={c.id}>
      <div className="section-line"><span className="course-heading"><span className="course-symbol"><BookOpen size={19}/></span><strong>{c.name || `Course ${index + 1}`}</strong>{c.type === 'elective' && <span className="tag">Elective</span>}</span><button className="icon-button delete-button" aria-label={`Remove ${c.name || 'course'}`} onClick={() => remove('removePlanCourse', c.id)}><Trash2 size={18}/></button></div>
      <div className="form-grid three"><Field label="Course name" value={c.name} onCommit={name => dispatch('updatePlanCourse', c.id, { name })}/><Field label="Code (optional)" value={c.code} onCommit={code => dispatch('updatePlanCourse', c.id, { code })}/><Field numeric label="Units" value={c.units} onCommit={units => dispatch('updatePlanCourse', c.id, { units })}/><Select label="Course type" value={c.type} onCommit={type => dispatch('updatePlanCourse', c.id, { type })}><option value="core">Core</option><option value="elective">Elective</option></Select><Select label="Difficulty" value={c.difficulty} onCommit={difficulty => dispatch('updatePlanCourse', c.id, { difficulty })}>{['easy', 'medium', 'hard'].map(x => <option key={x}>{x}</option>)}</Select><GradeSelect state={state} course={c} onCommit={grade => dispatch('updatePlanCourse', c.id, { grade })}/></div>
      {c.flagged && <Notice warning>This grade isn’t in your scale any more. Pick a new grade.</Notice>}
      {!p.needsPast && <div className="impact-row"><span>Projected CGPA with highest grade <strong>{c.ifAText}</strong></span><span>With lowest grade <strong>{c.ifFText}</strong></span></div>}
      {c.elective && !p.needsPast && <div className="elective-box"><span><TrendingUp size={17}/>Elective impact <strong>{c.elective.diffText}</strong></span><p>With this course: <b>{c.elective.withText}</b> · Without: <b>{c.elective.withoutText}</b></p><small>{p.electiveRule}</small></div>}
      <div className="course-foot"><Clock3 size={15}/>About {c.hoursText} h/week <span>(estimate)</span></div>
    </article>)}</div><aside className="stack"><section className="panel"><span className="icon-tile lavender"><Clock3 size={23}/></span><h2 className="space-top">Make room to learn.</h2><p className="muted">A little structure for the week ahead.</p><div className="study-number">{p.study.totalText}<span>h / week</span></div><p className="fine-print">Estimated study time for your plan</p><Field label="Free study hours per week" numeric nullable value={state.freeHours} placeholder="e.g. 25" onCommit={v => dispatch('setFreeHours', v)}/>{p.study.over && <Notice warning>Your study hours are more than your free time.</Notice>}<p className="fine-print">Estimates depend on course units and difficulty. Adjust your schedule to what works for you.</p></section><div className="soft-tip"><Sparkles size={20}/><p>Higher-unit courses have more influence on your CGPA. Give them a little extra attention.</p></div></aside></div><p className="estimate-note">Projections and study hours are estimates, not guarantees.</p>
  </>;
}

function TargetScreen({ state, view, dispatch, navigate }) {
  const t = view.target;
  const messages = { 'no-target': 'Give your ambition a number.', 'needs-past': 'Add your past results first', 'needs-units': 'How many units are you taking this semester?', secured: 'Already secured', unreachable: 'Not reachable this semester', needed: `You need a GPA of ${t.neededText} this semester` };
  return <><SectionTitle eyebrow="A goal worth working toward" title="Where do you want to be?" description="Turn your next milestone into a clear semester goal."/>
    <div className="workspace-grid"><section className="panel"><span className="icon-tile lavender"><Target size={24}/></span><h2 className="space-top">Set your sights.</h2><p className="muted">Choose a class of degree, or enter your own target.</p><Select label="Class of degree" value={state.target.className || ''} onCommit={v => v ? dispatch('setTargetClass', v) : dispatch('setTargetCGPA', state.target.cgpa)}><option value="">Custom target</option>{state.scale.levels.map(l => <option key={l.name} value={l.name}>{l.name} · {l.min.toFixed(2)}</option>)}</Select><div className="form-grid space-top"><Field numeric nullable label="Target CGPA" value={state.target.cgpa} placeholder="e.g. 4.00" onCommit={v => dispatch('setTargetCGPA', v)}/>{!t.unitsFromPlan ? <Field numeric nullable label="Semester units" value={state.target.semesterUnits} placeholder="e.g. 15" onCommit={v => dispatch('setSemesterUnits', v)}/> : <div className="field"><span>Semester units</span><div className="readonly-value">{t.semesterUnits}<small>From your plan</small></div></div>}</div><Notice>Your target uses completed results and this semester’s units. It doesn’t assume your expected grades.</Notice></section>
      <section className={`panel target-result ${t.status === 'needed' || t.status === 'secured' ? 'positive-result' : ''}`} aria-live="polite"><span className="result-icon"><Target size={28}/></span><p className="eyebrow">YOUR PATH FORWARD</p>{t.status === 'needed' && <strong className="result-number">{t.neededText}</strong>}<h2 data-testid="target-status">{messages[t.status]}</h2>{t.status === 'unreachable' && <><p>Highest possible CGPA: <strong data-testid="max-cgpa">{t.maxCGPAText}</strong></p><p className="muted">That’s with the highest grade in every course. Try a closer milestone for this semester.</p></>}{t.status === 'secured' && <p className="muted">Your past results keep this target within reach even at the lowest semester GPA.</p>}{t.status === 'no-target' && <p className="muted">We’ll show the semester GPA you need to get there.</p>}{t.status === 'needs-past' && <button className="button primary" onClick={() => navigate('past')}>Add past results</button>}{t.status === 'needed' && <p className="muted">A goal to plan around, one course at a time.</p>}</section>
    </div>
    {t.status === 'needed' && t.examples.length > 0 && <><div className="section-line section-spaced"><h2>A few ways to get there</h2><span className="muted">Example grade combinations</span></div><div className="examples-grid">{t.examples.map(set => <section className="panel" key={set.label}><span className="icon-tile mint"><Layers3 size={22}/></span><h3>{set.label}</h3>{set.grades.map(g => <div className="example-grade" key={g.courseId}><span>{g.name || 'Untitled course'}<small>{g.units} units</small></span><strong>{g.grade}</strong></div>)}</section>)}</div></>}
    <p className="estimate-note">These are planning estimates. Your results depend on your school’s grading rules.</p></>;
}

function Exam({ state, view, dispatch, remove, open }) {
  const e = view.exam;
  return <><SectionTitle eyebrow="A little clarity before exam day" title="Know what you’re aiming for." description="Add your coursework scores. Find the exam marks you need."><button className="button primary" onClick={() => open('part')}><Plus size={17}/>Add assessment</button></SectionTitle>
    <div className="workspace-grid"><div className="stack"><section className="panel"><Field label="Course name" value={state.exam.courseName} placeholder="e.g. Introduction to Economics" onCommit={v => dispatch('setExamCourseName', v)}/><p className="fine-print">This calculator works on one course at a time. Mark exactly one assessment as the unscored exam.</p></section>
      {!state.exam.parts.length && <section className="panel"><Empty icon={Calculator} title="Take the guesswork out of exam day." action="Add your first assessment" onAction={() => open('part')}>Start with tests or coursework you’ve completed, then add the exam.</Empty></section>}
      {state.exam.parts.map(p => <section className="panel" key={p.id}><div className="section-line"><h2>{p.name || 'Assessment'} {p.score == null && <span className="tag">Exam</span>}</h2><button className="icon-button delete-button" aria-label={`Remove ${p.name || 'assessment'}`} onClick={() => remove('removeExamPart', p.id)}><Trash2 size={18}/></button></div><div className="form-grid"><Field label="Assessment name" value={p.name} onCommit={name => dispatch('updateExamPart', p.id, { name })}/><Field label="Weight (%)" numeric value={p.weight} onCommit={weight => dispatch('updateExamPart', p.id, { weight })}/><Field label="Maximum score" numeric value={p.max} onCommit={max => dispatch('updateExamPart', p.id, { max })}/>{p.score != null && <Field label="Score earned" numeric value={p.score} onCommit={score => dispatch('updateExamPart', p.id, { score })}/>}</div><label className="check space-top"><input type="checkbox" checked={p.score == null} onChange={ev => remove('updateExamPart', p.id, { score: ev.target.checked ? null : 0, max: p.max ?? 100 })}/>This is the exam (no score yet)</label></section>)}
    </div><aside className="stack"><section className="panel"><div className="section-line"><h2>Your exam targets</h2><span className="icon-tile peach"><Flag size={22}/></span></div>{e.status === 'empty' && <p className="muted">Your required exam scores will appear here as you add assessments.</p>}{e.error && <Notice warning>{e.error}</Notice>}{e.warning && <Notice warning>{e.warning}</Notice>}{e.status === 'ready' && <><p className="muted">Weighted marks earned: <strong>{e.earnedText}</strong></p><div className="exam-results" aria-live="polite">{e.results.map(r => <div className="exam-result" key={r.grade}><span className="grade-letter">{r.grade}</span><div><strong>{r.status === 'secured' ? 'Secured' : r.status === 'unreachable' ? 'Not reachable' : r.examScoreText}</strong><small>{r.status === 'needed' ? `${r.percentText} on the exam` : r.status === 'secured' ? 'Already covered by your coursework' : 'Above the available exam marks'}</small></div>{r.status === 'secured' && <CircleCheck size={18} className="green"/>}</div>)}</div></>}</section><Notice>Exam scores are shown in marks on the paper, rounded up to the next whole mark.</Notice></aside></div>
  </>;
}
