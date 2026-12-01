import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { parse } from 'yaml';

/**
 * Profiles on a shared device: the five default profiles on a fresh browser, adding one with the
 * name rules, switching, each profile's own progress and "Resume study".
 */

// A fresh browser: nobody signed in, no profiles saved yet.
test.use({ storageState: { cookies: [], origins: [] } });

// The published access list (content/access.yaml) is real content that the owner edits, so tests read it
// instead of assuming who may open what.
const lessonsDir = join(import.meta.dirname, '..', '..', 'content', 'lessons');
const published = parse(
  readFileSync(join(import.meta.dirname, '..', '..', 'content', 'access.yaml'), 'utf8'),
) as Record<string, string[]>;
const courses = readdirSync(lessonsDir);
const stageCount = (
  parse(readFileSync(join(import.meta.dirname, '..', '..', 'content', 'curriculum.yaml'), 'utf8')) as {
    stages: unknown[];
  }
).stages.length;
const lessonOf = (course: string) =>
  readdirSync(join(lessonsDir, course))
    .find((f) => f.endsWith('.yaml'))!
    .replace(/\.yaml$/, '');

const LESSON = 'Idempotency keys and duplicate payment requests';
const profileList = (page: Page) => page.getByRole('list', { name: 'Profiles' });
const pick = async (page: Page, name: string, pin: string) => {
  await profileList(page)
    .getByRole('button', { name: new RegExp(name) })
    .click();
  await page.getByLabel('PIN', { exact: true }).fill(pin);
  await page.getByRole('button', { name: 'Unlock' }).click();
};
const switchProfile = (page: Page) => page.getByRole('button', { name: 'Switch profile' }).click();

test('a fresh browser shows the six profiles; only Loki adds one, with the name rules', async ({ page }) => {
  await page.goto('./#/');
  await expect(page.getByRole('heading', { level: 1, name: 'Who is learning?' })).toBeVisible();
  for (const name of ['Loki', 'Gayu', 'Kishore', 'Saurabh', 'Raji', 'Karan']) {
    await expect(profileList(page).getByRole('button', { name: new RegExp(name) })).toBeVisible();
  }
  // Nobody can add a profile from the sign-in screen.
  await expect(page.getByLabel('First name')).toHaveCount(0);

  await pick(page, 'Loki', '4568');
  await page.getByRole('link', { name: 'Manage' }).click();
  const input = page.getByLabel('First name');
  await input.fill('Mary Ann');
  await expect(page.getByRole('alert')).toHaveText('Please enter a single-word first name with no spaces');
  await input.fill('loki');
  await expect(page.getByRole('alert')).toHaveText('There is already a profile called Loki');
  await input.fill('  priya  ');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add profile' }).click();
  await expect(page.getByRole('region', { name: 'Priya' })).toBeVisible();

  await page.reload();
  await switchProfile(page);
  await expect(profileList(page).getByRole('listitem')).toHaveCount(7);
  await expect(profileList(page).getByRole('button', { name: /Priya/ })).toBeVisible();
});

test('a fresh browser (incognito, another device) gives a profile exactly its published courses', async ({
  page,
}) => {
  const list = published.saurabh ?? [];
  const allowed = list.includes('*') ? courses : list.filter((c) => courses.includes(c));
  const blocked = courses.filter((c) => !allowed.includes(c));
  expect(allowed.length, 'Saurabh needs at least one published course').toBeGreaterThan(0);
  await page.goto('./#/');
  await pick(page, 'Saurabh', '2030');
  // The home page's stages list only stages that hold a lesson he may open.
  const stages = page.locator('.stage-list > li');
  await expect(stages.first()).toBeVisible();
  if (blocked.length > 0) expect(await stages.count()).toBeLessThan(stageCount);
  for (const link of await stages.getByRole('link', { name: 'See lessons' }).all()) {
    await expect(link).toBeVisible();
  }
  await page.goto(`./#/lesson/${lessonOf(allowed[0]!)}`);
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Not available for this profile');
  if (blocked.length > 0) {
    await page.goto(`./#/lesson/${lessonOf(blocked[0]!)}`);
    await expect(page.getByRole('heading', { name: 'Not available for this profile' })).toBeVisible();
  }
  await expect(page.getByRole('link', { name: 'Manage' })).toHaveCount(0);
  await page.goto('./#/manage');
  await expect(page.getByRole('heading', { name: 'Not available for this profile' })).toBeVisible();
});

test('Loki chooses courses, resets a PIN and removes a profile; Karan is blocked from everything else', async ({
  page,
}) => {
  await page.goto('./#/');
  await pick(page, 'Loki', '4568');
  await page.getByRole('link', { name: 'Manage' }).click();
  // The generated access file starts from the published one.
  await expect(page.getByLabel('access.yaml')).toHaveValue(/^karan: \[/m);
  const karan = page.getByRole('region', { name: 'Karan' });
  await karan.getByRole('button', { name: 'Allow none' }).click();
  await expect(page.getByLabel('access.yaml')).toHaveValue(/karan: \[\]/);
  await switchProfile(page);
  await pick(page, 'Karan', '2030');
  // Karan has no courses now: a lesson address is blocked, and there is no Manage page.
  await page.goto('./#/lesson/idempotency-keys');
  await expect(page.getByRole('heading', { name: 'Not available for this profile' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Manage' })).toHaveCount(0);
  await page.goto('./#/manage');
  await expect(page.getByRole('heading', { name: 'Not available for this profile' })).toBeVisible();

  await switchProfile(page);
  await pick(page, 'Loki', '4568');
  await page.getByRole('link', { name: 'Manage' }).click();
  await karan.getByLabel('API testing', { exact: false }).first().check();
  await switchProfile(page);
  await pick(page, 'Karan', '2030');
  await page.goto('./#/lesson/idempotency-keys');
  await expect(page.getByRole('heading', { level: 1, name: LESSON })).toBeVisible();
  // A course that was not ticked is still blocked by its address.
  await page.goto('./#/lesson/test-design-techniques');
  await expect(page.getByRole('heading', { name: 'Not available for this profile' })).toBeVisible();
  await page.goto('./#/learn?subject=foundations');
  await expect(page.getByRole('heading', { name: 'Not available for this profile' })).toBeVisible();

  // Loki resets Karan's changed PIN and removes Raji.
  await switchProfile(page);
  await pick(page, 'Loki', '4568');
  await page.getByRole('link', { name: 'Manage' }).click();
  await page
    .getByRole('region', { name: 'Karan' })
    .getByRole('button', { name: /Reset PIN/ })
    .click();
  await expect(page.getByRole('status')).toContainText("Karan's PIN was reset to 2030");
  await page.getByRole('region', { name: 'Raji' }).getByRole('button', { name: 'Remove profile' }).click();
  await page.getByRole('button', { name: 'Confirm remove Raji' }).click();
  await switchProfile(page);
  await expect(profileList(page).getByRole('button', { name: /Raji/ })).toHaveCount(0);
});

test.describe('profiles with course access', () => {
  const access = { gayu: ['api-testing'], kishore: ['api-testing'] };
  const profiles = {
    activeUserId: null,
    seedVersion: 2,
    access,
    profiles: { loki: { firstName: 'Loki' }, gayu: { firstName: 'Gayu' }, kishore: { firstName: 'Kishore' } },
  };
  test.use({
    storageState: {
      cookies: [],
      origins: [
        {
          origin: 'http://localhost:4173',
          localStorage: [{ name: 'learnerapp.profiles.v1', value: JSON.stringify(profiles) }],
        },
      ],
    },
  });
  test('each profile keeps its own progress and resumes where it stopped', async ({ page }) => {
    await page.goto('./#/');
    await pick(page, 'Gayu', '4568');
    await expect(page.getByRole('heading', { name: 'Welcome, Gayu' })).toBeVisible();
    await page.goto('./#/lesson/idempotency-keys');
    await expect(page.getByRole('heading', { level: 1, name: LESSON })).toBeVisible();
    await page.goto('./#/');
    await expect(page.getByRole('link', { name: 'Resume study' })).toBeVisible();

    await switchProfile(page);
    await pick(page, 'Kishore', '2030');
    await expect(page.getByRole('heading', { name: 'Welcome, Kishore' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Resume study' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Start here' })).toBeVisible();

    await switchProfile(page);
    await pick(page, 'Gayu', '4568');
    await page.getByRole('link', { name: 'Resume study' }).click();
    await expect(page.getByRole('heading', { level: 1, name: LESSON })).toBeVisible();
  });
});

test('a profile needs its PIN; a wrong PIN, a PIN change and the forgot-PIN email', async ({ page }) => {
  await page.goto('./#/');
  await profileList(page).getByRole('button', { name: /Raji/ }).click();
  await page.getByLabel('PIN', { exact: true }).fill('4568');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByRole('alert')).toHaveText('Wrong PIN');

  await page.getByRole('button', { name: 'Change PIN' }).click();
  await page.getByLabel('Current PIN').fill('2030');
  await page.getByLabel('New PIN', { exact: true }).fill('7777');
  await page.getByLabel('Confirm new PIN').fill('7777');
  await page.getByRole('button', { name: 'Change PIN' }).first().click();
  await expect(page.getByRole('status')).toHaveText('PIN changed. Sign in with the new PIN.');

  await page.getByRole('button', { name: 'Forgot PIN?' }).click();
  await expect(page.getByRole('link', { name: 'Email a reset request' })).toHaveAttribute(
    'href',
    /^mailto:lokeshdevamuthu@gmail\.com/,
  );
  await page.getByRole('button', { name: 'Back to sign in' }).click();
  await page.getByLabel('PIN', { exact: true }).fill('7777');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome, Raji' })).toBeVisible();
});
