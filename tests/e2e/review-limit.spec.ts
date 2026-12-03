import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { parse } from 'yaml';

/** The daily review limit: a backlog becomes a short session, with an option to carry on. */

interface Lesson {
  recall: { id: string; concept: string }[];
  exercises: { id: string; concept: string; skill: string }[];
}
const LESSON_ID = 'idempotency-keys';
const lesson = parse(readFileSync(`content/lessons/api-testing/${LESSON_ID}.yaml`, 'utf8')) as Lesson;

const NOW = '2026-10-01T09:00:00.000Z';
const OVERDUE = '2026-09-30T09:00:00.000Z';

const items = [
  ...lesson.recall.map((c) => ({ id: c.id, kind: 'recall' as const, concept: c.concept, skill: 'recall' })),
  ...lesson.exercises.map((e) => ({
    id: e.id,
    kind: 'exercise' as const,
    concept: e.concept,
    skill: e.skill,
  })),
];

/** Progress for Loki with every item of one lesson due, a limit, and some reviews already done today. */
function seed(limit: number, doneToday: number) {
  const reviews = Object.fromEntries(
    items.map((item) => [
      `${LESSON_ID}/${item.id}`,
      {
        lessonId: LESSON_ID,
        itemId: item.id,
        kind: item.kind,
        concept: item.concept,
        box: 1,
        due: OVERDUE,
        reviews: 1,
        lapses: 0,
      },
    ]),
  );
  const attempts = items.slice(0, doneToday).map((item) => ({
    lessonId: LESSON_ID,
    itemId: item.id,
    kind: item.kind,
    concept: item.concept,
    skill: item.skill,
    score: 1,
    credit: 1,
    hintsUsed: 0,
    selfAssessed: true,
    firstTry: true,
    mode: 'review',
    at: NOW,
  }));
  return JSON.stringify({
    version: 1,
    lessons: {},
    exercises: {},
    reviews,
    attempts,
    placements: {},
    interviews: [],
    settings: { dailyReviewLimit: limit },
  });
}

async function open(page: Page, limit: number, doneToday = 0) {
  await page.clock.setFixedTime(new Date(NOW));
  await page.addInitScript(
    ({ key, value }) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
    },
    { key: 'learnerapp.profile.loki.progress.v1', value: seed(limit, doneToday) },
  );
  await page.goto('./#/review');
}

test('a backlog is cut to the daily limit and the rest waits for tomorrow', async ({ page }) => {
  const total = items.length;
  expect(total).toBeGreaterThan(10);
  await open(page, 10);
  await expect(page.getByText('Item 1 of 10')).toBeVisible();
  await expect(page.getByText(`${total - 10} more waiting for tomorrow`)).toBeVisible();
});

test('with no limit everything due is reviewed', async ({ page }) => {
  await open(page, 0);
  await expect(page.getByText(`Item 1 of ${items.length}`)).toBeVisible();
});

test('after the limit is reached the learner can stop, or carry on', async ({ page }) => {
  await open(page, 10, 10);
  await expect(page.getByText("You have reached today's limit (10 reviews).")).toBeVisible();
  // the seven-day forecast and the limit picker are on the page
  await expect(page.getByRole('heading', { name: 'Coming up' })).toBeVisible();
  await expect(page.getByLabel('Daily review limit')).toHaveValue('10');

  await page.getByRole('button', { name: /Review \d+ more now/ }).click();
  await expect(page.getByText(/Item 1 of 10/)).toBeVisible();
});

test('the limit can be changed from the review page', async ({ page }) => {
  await open(page, 10, 10);
  await page.getByLabel('Daily review limit').selectOption('0');
  // no limit now: the same page no longer holds anything back, so the button to carry on disappears
  await expect(page.getByRole('button', { name: /more now/ })).toHaveCount(0);
});
