import { test, expect } from '@playwright/test';
import { emptyState, actions } from 'gradepath-core';

const errors = new WeakMap();
test.beforeEach(async ({ page }) => {
  const caught = []; errors.set(page, caught);
  page.on('pageerror', error => caught.push(error.message));
  page.on('console', message => { if (message.type() === 'error') caught.push(message.text()); });
});
test.afterEach(async ({ page }) => { expect(errors.get(page)).toEqual([]); });

async function navigate(page, name) {
  const nav = page.getByRole('navigation', { name: 'Main navigation', exact: true });
  if (await nav.isVisible()) await nav.getByRole('button', { name, exact: true }).click();
  else await page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('button', { name: { Overview: 'Home', 'Semester plan': 'Plan', 'Exam calculator': 'Exam' }[name] || name, exact: true }).click();
}
async function setup(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Continue to past results' }).click();
}
async function history(page) {
  await page.getByLabel('Current CGPA', { exact: true }).fill('3.80');
  await page.getByLabel('Units completed', { exact: true }).fill('60');
  await expect(page.getByTestId('past-cgpa')).toHaveText('3.80');
}
async function addCourse(page, name, units, grade, type = 'core') {
  await page.getByRole('button', { name: 'Add course', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Course name', { exact: true }).fill(name);
  await dialog.getByLabel('Units', { exact: true }).fill(String(units));
  await dialog.getByLabel('Expected grade').selectOption(grade);
  await dialog.getByLabel('Course type').selectOption(type);
  await dialog.getByRole('button', { name: 'Add course', exact: true }).click();
  await expect(dialog).not.toBeVisible();
}
async function seed(page, state) {
  await page.addInitScript(s => { localStorage.setItem('gradepath:v1', JSON.stringify(s)); }, state);
  await page.goto('/'); await expect(page.getByRole('heading', { level: 1 })).toHaveText('A clearer view of what’s next.');
}
function seededState() {
  let state = actions.completeSetup(emptyState()).state;
  return actions.setQuickPast(state, { cgpa: 3.8, units: 60 }).state;
}

test('onboarding, live planning, persistence, input validation and data deletion', async ({ page }) => {
  await setup(page); await history(page);
  await page.getByRole('button', { name: 'View my overview' }).click();
  await expect(page.getByTestId('current-cgpa')).toContainText('3.80');
  await navigate(page, 'Semester plan');
  await addCourse(page, 'Mathematics', 3, 'A');
  await addCourse(page, 'Physics', 4, 'B');
  await addCourse(page, 'Writing', 2, 'C', 'elective');
  await expect(page.getByTestId('semester-gpa')).toHaveText('4.11');
  await expect(page.getByTestId('projected-cgpa')).toHaveText('3.84');
  const math = page.getByRole('article').first();
  await math.getByLabel('Units', { exact: true }).fill('-2');
  await expect(math.getByText('Units must be a whole number, 0 or more.')).toBeVisible();
  await expect(page.getByTestId('semester-gpa')).toHaveText('4.11');
  await math.getByLabel('Units', { exact: true }).fill('3');
  await page.getByLabel('Free study hours per week').fill('1');
  await expect(page.getByText('Your study hours are more than your free time.')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('current-cgpa')).toContainText('3.80');
  await navigate(page, 'Semester plan');
  await expect(page.getByTestId('projected-cgpa')).toHaveText('3.84');
  await expect(page.getByLabel('Course name', { exact: true })).toHaveCount(3);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Delete all my data', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Keep my data' }).click();
  await page.getByRole('button', { name: 'Delete all my data', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete all my data', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Continue to past results' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Continue to past results' })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('gradepath:v1')));
  expect(saved.plan).toEqual([]); expect(saved.past.quick.cgpa).toBeNull();
});

test('targets cover unreachable, reachable, secured, empty and plan suggestions', async ({ page }) => {
  await seed(page, seededState()); await navigate(page, 'Target');
  await expect(page.getByTestId('target-status')).toHaveText('Give your ambition a number.');
  await page.getByLabel('Target CGPA', { exact: true }).fill('4.50');
  await expect(page.getByTestId('target-status')).toHaveText('How many units are you taking this semester?');
  await page.getByLabel('Semester units', { exact: true }).fill('15');
  await expect(page.getByTestId('target-status')).toHaveText('Not reachable this semester');
  await expect(page.getByTestId('max-cgpa')).toHaveText('4.04');
  await page.getByLabel('Target CGPA', { exact: true }).fill('4');
  await expect(page.getByTestId('target-status')).toHaveText('You need a GPA of 4.80 this semester');
  await page.getByLabel('Target CGPA', { exact: true }).fill('3.5');
  await expect(page.getByTestId('target-status')).toHaveText('You need a GPA of 2.30 this semester');
  await page.getByLabel('Target CGPA', { exact: true }).fill('3');
  await expect(page.getByTestId('target-status')).toHaveText('Already secured');
  await navigate(page, 'Semester plan');
  for (let i = 1; i <= 5; i++) await addCourse(page, `Course ${i}`, 3, 'A');
  await navigate(page, 'Target');
  await page.getByLabel('Target CGPA', { exact: true }).fill('4');
  await expect(page.getByRole('heading', { name: 'A few ways to get there' })).toBeVisible();
  await expect(page.getByLabel('Semester units', { exact: true })).toHaveCount(0);
});

test('exam weighted marks and unreachable/secured states, invalid weights and multiple exams', async ({ page }) => {
  await seed(page, seededState()); await navigate(page, 'Exam calculator');
  async function part(name, weight, score, max) {
    await page.getByRole('button', { name: 'Add assessment', exact: true }).click();
    const d = page.getByRole('dialog');
    await d.getByLabel('Assessment name').fill(name);
    await d.getByLabel('Weight (%)', { exact: true }).fill(String(weight));
    await d.getByLabel('Maximum score', { exact: true }).fill(String(max));
    if (score == null) await d.getByLabel('This is the exam (no score yet)').check();
    else await d.getByLabel('Score earned', { exact: true }).fill(String(score));
    await d.getByRole('button', { name: 'Add assessment', exact: true }).click();
  }
  await part('Tests', 30, 24, 30); await part('Final exam', 70, null, 70);
  await expect(page.getByText('46 / 70', { exact: true })).toBeVisible();
  await expect(page.getByText('65.7% on the exam', { exact: true })).toBeVisible();
  await page.getByLabel('Weight (%)', { exact: true }).first().fill('20');
  await expect(page.getByText(/weights add up to 90/i)).toBeVisible();
  await page.getByLabel('Weight (%)', { exact: true }).first().fill('50');
  await page.getByLabel('Score earned', { exact: true }).fill('10');
  await page.getByLabel('Maximum score', { exact: true }).first().fill('50');
  await page.getByLabel('Weight (%)', { exact: true }).last().fill('50');
  await page.getByLabel('Maximum score', { exact: true }).last().fill('50');
  await expect(page.getByText('Not reachable', { exact: true })).toHaveCount(1);
  await page.getByLabel('Maximum score', { exact: true }).first().fill('60');
  await page.getByLabel('Weight (%)', { exact: true }).first().fill('60');
  await page.getByLabel('Score earned', { exact: true }).fill('55');
  await page.getByLabel('Weight (%)', { exact: true }).last().fill('40');
  await expect(page.getByText('Secured', { exact: true }).first()).toBeVisible();
  await page.getByLabel('This is the exam (no score yet)').first().check();
  await expect(page.getByText(/Only one part/)).toBeVisible();
});

test('full history and changing scales retain and flag incompatible grades', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Course by course' }).click();
  for (const [name, units, grade] of [['Math', 3, 'A'], ['Physics', 3, 'B'], ['Art', 2, 'C'], ['Biology', 2, 'D']]) {
    await page.getByRole('button', { name: 'Add course', exact: true }).click();
    const d = page.getByRole('dialog'); await d.getByLabel('Course name', { exact: true }).fill(name);
    await d.getByLabel('Units', { exact: true }).fill(String(units)); await d.getByLabel('Grade earned').selectOption(grade);
    await d.getByRole('button', { name: 'Add course', exact: true }).click();
  }
  await expect(page.getByTestId('past-cgpa')).toHaveText('3.70');
  await navigate(page, 'Semester plan'); await addCourse(page, 'Elective', 2, 'E', 'elective');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: /4.0 point scale/ }).click();
  await navigate(page, 'Semester plan');
  await expect(page.getByText('This grade isn’t in your scale any more. Pick a new grade.')).toBeVisible();
  await page.getByLabel('Expected grade').selectOption('D');
  await expect(page.getByText('This grade isn’t in your scale any more. Pick a new grade.')).not.toBeVisible();
});

test('360px phone layout supports every screen and has no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await setup(page); await history(page);
  for (const name of ['Overview', 'Semester plan', 'Target', 'Exam calculator']) {
    await navigate(page, name);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 768, height: 1024 });
  await navigate(page, 'Overview');
  await expect(page.getByTestId('current-cgpa')).toContainText('3.80');
  await page.keyboard.press('Tab');
  await page.getByRole('link', { name: 'Skip to content' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('main')).toBeFocused();
});

test('blocked storage warns without crashing', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Storage blocked', 'QuotaExceededError'); };
  });
  await setup(page);
  await expect(page.getByText(/browser couldn’t save/)).toBeVisible();
  await history(page);
  await expect(page.getByTestId('past-cgpa')).toHaveText('3.80');
});

test('elective worked examples and study estimates', async ({ page }) => {
  await seed(page, seededState()); await navigate(page, 'Semester plan');
  await addCourse(page, 'Elective', 2, 'A', 'elective');
  await expect(page.getByText('+0.04', { exact: true })).toBeVisible();
  await page.getByLabel('Expected grade').selectOption('C');
  await expect(page.getByText('−0.03', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Remove Elective', exact: true }).click();
  await addCourse(page, 'Hard course', 4, 'A'); await page.getByLabel('Difficulty').first().selectOption('hard');
  await addCourse(page, 'Easy course', 3, 'A'); await page.getByLabel('Difficulty').last().selectOption('easy');
  await addCourse(page, 'Medium course', 3, 'A');
  await expect(page.getByText('About 13.0 h/week')).toBeVisible();
  await expect(page.getByText('About 6.0 h/week')).toBeVisible();
  await expect(page.getByText('About 7.5 h/week')).toBeVisible();
  await expect(page.locator('.study-number')).toContainText('26.5');
});

test('corrupt storage and empty results recover safely', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('gradepath:v1', '{broken'));
  await setup(page);
  await page.getByRole('button', { name: 'View my overview' }).click();
  await expect(page.getByTestId('current-cgpa')).toContainText('–');
  await navigate(page, 'Target');
  await expect(page.getByTestId('target-status')).toHaveText('Add your past results first');
  await navigate(page, 'Semester plan');
  await expect(page.getByTestId('projected-cgpa')).toHaveText('–');
  expect(await page.locator('main').innerText()).not.toMatch(/NaN|undefined/);
});

test('custom scale editing and keyboard dialog dismissal', async ({ page }) => {
  await page.goto('/');
  await page.getByText('Customize grade boundaries', { exact: true }).click();
  await page.getByLabel('Grade', { exact: true }).first().fill('A+');
  await page.getByLabel('Minimum %', { exact: true }).first().fill('75');
  await page.getByLabel('Points', { exact: true }).first().focus();
  await expect(page.getByText('You’re using a custom scale.')).toBeVisible();
  await page.getByRole('button', { name: 'Add grade', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await page.getByRole('button', { name: 'Continue to past results' }).click();
  await navigate(page, 'Semester plan');
  await addCourse(page, 'Custom course', 3, 'A+');
  await expect(page.getByTestId('semester-gpa')).toHaveText('5.00');
});

test('analytics uses only permitted events and does not duplicate unchanged targets', async ({ page }) => {
  await page.addInitScript(() => { window.events = []; window.umami = { track: (name, props) => window.events.push({ name, props }) }; });
  await setup(page); await history(page); await navigate(page, 'Target');
  await page.getByLabel('Semester units', { exact: true }).fill('15');
  await page.getByLabel('Target CGPA', { exact: true }).fill('4');
  await navigate(page, 'Semester plan'); await addCourse(page, 'Private course name', 3, 'A');
  const events = await page.evaluate(() => window.events);
  expect(events).toEqual([
    { name: 'setup_completed', props: { scale: '5.0' } },
    { name: 'history_saved', props: { mode: 'quick' } },
    { name: 'target_solved', props: { status: 'needed' } },
    { name: 'plan_created', props: undefined },
  ]);
});

test('representative desktop and mobile screenshots', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.screenshot({ path: '/tmp/gradepath-setup-desktop.png', fullPage: true, animations: 'disabled' });
  await page.getByRole('button', { name: 'Continue to past results' }).click(); await history(page);
  await navigate(page, 'Semester plan');
  await addCourse(page, 'Mathematics', 3, 'A'); await addCourse(page, 'Physics', 4, 'B'); await addCourse(page, 'Writing', 2, 'C', 'elective');
  await page.screenshot({ path: '/tmp/gradepath-plan-desktop.png', fullPage: true, animations: 'disabled' });
  await navigate(page, 'Overview');
  await page.screenshot({ path: '/tmp/gradepath-home-desktop.png', fullPage: true, animations: 'disabled' });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.screenshot({ path: '/tmp/gradepath-home-mobile.png', fullPage: true, animations: 'disabled' });
  await navigate(page, 'Semester plan');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: '/tmp/gradepath-plan-mobile.png', fullPage: true, animations: 'disabled' });
});
