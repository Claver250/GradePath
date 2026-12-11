'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { X, Plus, Info } from 'lucide-react';

export function Field({ label, value, onCommit, numeric = false, nullable = false, commitOnBlur = false, hint, ...props }) {
  const id = useId();
  const [draft, setDraft] = useState(value == null ? '' : String(value));
  const [error, setError] = useState('');
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setDraft(value == null ? '' : String(value)); }, [value]);
  function commit(text, blur = false) {
    let parsed = text;
    if (numeric) {
      if (text === '' && nullable) parsed = null;
      else if (text.trim() === '' || !/^-?(?:\d+\.?\d*|\.\d+)$/.test(text) || !Number.isFinite(Number(text))) {
        setError('Enter a valid number.'); return;
      } else if (text.endsWith('.') && !blur) { setError('Finish entering the decimal.'); return; }
      else parsed = Number(text);
    }
    const errors = onCommit(parsed) || [];
    setError(errors.map(e => e.message).join(' '));
  }
  return <label className={`field ${error ? 'invalid' : ''}`} htmlFor={id}>
    <span>{label}</span>
    <input {...props} id={id} aria-label={label} type="text" inputMode={numeric ? 'decimal' : undefined} value={draft}
      aria-invalid={!!error} aria-describedby={error || hint ? `${id}-help` : undefined}
      onFocus={() => { focused.current = true; }}
      onChange={e => { setDraft(e.target.value); if (!commitOnBlur) commit(e.target.value); }}
      onBlur={() => { focused.current = false; commit(draft, true); }} />
    {(error || hint) && <small id={`${id}-help`} aria-live="polite" className={error ? 'field-error' : 'hint'}>{error || hint}</small>}
  </label>;
}
export function Select({ label, value, onCommit, children, ...props }) {
  const id = useId(); const [error, setError] = useState('');
  return <label className="field" htmlFor={id}><span>{label}</span><select id={id} aria-label={label} value={value} {...props}
    aria-invalid={!!error} onChange={e => setError((onCommit(e.target.value) || []).map(x => x.message).join(' '))}>{children}</select>
    {error && <small className="field-error">{error}</small>}</label>;
}
export function Notice({ children, warning = false }) { return <div className={`notice ${warning ? 'warning' : ''}`}><Info size={18} aria-hidden="true"/><div>{children}</div></div>; }
export function Empty({ icon: Icon, title, children, action, onAction }) {
  return <div className="empty"><span className="empty-icon"><Icon size={28}/></span><h3>{title}</h3><p>{children}</p>{action && <button className="button primary" onClick={onAction}><Plus size={17}/>{action}</button>}</div>;
}
export function SectionTitle({ eyebrow, title, description, children }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1 tabIndex={-1} id="screen-heading">{title}</h1><p className="subtitle">{description}</p></div>{children}</div>;
}
export function Modal({ title, children, onClose }) {
  const ref = useRef(null); const id = useId();
  useEffect(() => { const previous = document.activeElement; const dialog = ref.current; dialog.showModal(); return () => { dialog.close(); previous?.focus(); }; }, []);
  return <dialog ref={ref} className="modal" aria-labelledby={id} onCancel={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="modal-heading"><h2 id={id}>{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={20}/></button></div>{children}
  </dialog>;
}
export function EntryDialog({ kind, grades, dispatch, onClose }) {
  const defaults = {
    plan: { name: '', code: '', units: '3', grade: grades[0]?.letter || '', type: 'core', difficulty: 'medium' },
    past: { name: '', units: '3', grade: grades[0]?.letter || '' },
    part: { name: '', weight: '30', score: '0', max: '30' },
    grade: { letter: '', min: '', points: '' },
    level: { name: '', min: '' },
  };
  const [draft, setDraft] = useState(defaults[kind]); const [exam, setExam] = useState(false); const [errors, setErrors] = useState([]);
  const titles = { plan: 'Add a semester course', past: 'Add a past course', part: 'Add an assessment', grade: 'Add a grade', level: 'Add a class of degree' };
  const labels = { name: kind === 'level' ? 'Class name' : kind === 'part' ? 'Assessment name' : 'Course name', code: 'Course code (optional)', units: 'Units', grade: 'Expected grade', type: 'Course type', difficulty: 'Difficulty', weight: 'Weight (%)', score: 'Score earned', max: 'Maximum score', letter: 'Grade letter', min: kind === 'level' ? 'Minimum CGPA' : 'Minimum score (%)', points: 'Grade points' };
  const choices = { grade: grades.map(g => g.letter), type: ['core', 'elective'], difficulty: ['easy', 'medium', 'hard'] };
  function submit(e) {
    e.preventDefault(); const data = { ...draft }; const invalid = [];
    for (const key of ['units', 'weight', 'score', 'max', 'min', 'points']) if (key in data) {
      if (key === 'score' && exam) { data.score = null; continue; }
      if (data[key].trim() === '' || !Number.isFinite(Number(data[key]))) invalid.push({ field: key, message: 'Enter a number.' });
      else data[key] = Number(data[key]);
    }
    if (invalid.length) { setErrors(invalid); return; }
    const action = { plan: 'addPlanCourse', past: 'addPastCourse', part: 'addExamPart', grade: 'addGrade', level: 'addClassLevel' }[kind];
    const result = dispatch(action, data); setErrors(result); if (!result.length) onClose();
  }
  return <Modal title={titles[kind]} onClose={onClose}><form onSubmit={submit} noValidate>
    <p className="muted">{kind === 'part' ? 'Add scored coursework and one unscored exam. Weights should total 100%.' : 'Your changes stay private on this device.'}</p>
    {kind === 'part' && <label className="check"><input type="checkbox" checked={exam} onChange={e => setExam(e.target.checked)}/> This is the exam (no score yet)</label>}
    <div className="form-grid">{Object.entries(draft).filter(([key]) => !(key === 'score' && exam)).map(([key, value]) => <label className="field" key={key}><span>{kind === 'past' && key === 'grade' ? 'Grade earned' : labels[key]}</span>
      {choices[key] ? <select value={value} onChange={e => setDraft({ ...draft, [key]: e.target.value })}>{choices[key].map(v => <option key={v}>{v}</option>)}</select> : <input autoFocus={key === 'name' || key === 'letter'} value={value} inputMode={['units', 'weight', 'score', 'max', 'min', 'points'].includes(key) ? 'decimal' : undefined} onChange={e => setDraft({ ...draft, [key]: e.target.value })} aria-invalid={errors.some(x => x.field === key)}/>}
      {errors.filter(x => x.field === key).map((x, i) => <small className="field-error" key={i}>{x.message}</small>)}</label>)}</div>
    {errors.filter(x => !(x.field in draft)).map((x, i) => <p className="field-error" key={i}>{x.message}</p>)}
    <div className="modal-actions"><button type="button" className="button secondary" onClick={onClose}>Cancel</button><button className="button primary" type="submit"><Plus size={17}/>Add {kind === 'part' ? 'assessment' : kind === 'grade' ? 'grade' : kind === 'level' ? 'class' : 'course'}</button></div>
  </form></Modal>;
}
