import { expect, test } from '@playwright/test';

/**
 * Optional sync through the learner's own GitHub gist. GitHub is replaced by an in-test fake, so these tests
 * never touch the network; they check what the page sends (only ciphertext, only to api.github.com) and what
 * it shows.
 */

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, PATCH',
};

test('connects, saves only encrypted progress to a gist, and disconnects', async ({ page }) => {
  const files: Record<string, string> = {};
  const seen: { method: string; auth: string | undefined; body: string | null }[] = [];

  await page.route('https://api.github.com/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    seen.push({
      method: request.method(),
      auth: request.headers()['authorization'],
      body: request.postData(),
    });
    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        headers: { ...CORS, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });

    if (request.method() === 'GET' && url.pathname === '/gists') return json([]);
    if (request.method() === 'POST' && url.pathname === '/gists') {
      const body = JSON.parse(request.postData() ?? '{}') as { files: Record<string, { content: string }> };
      for (const [name, file] of Object.entries(body.files)) files[name] = file.content;
      return json({ id: 'gist-e2e' }, 201);
    }
    return json({ message: 'unexpected' }, 500);
  });

  await page.goto('./#/progress');
  await expect(page.getByRole('heading', { name: 'Sync across devices (optional)' })).toBeVisible();

  // Nothing is sent until the learner asks.
  expect(seen).toHaveLength(0);

  await page.getByLabel('GitHub token').fill('github_pat_test_token');
  await page.getByRole('button', { name: 'Sync now' }).click();
  await expect(page.getByRole('alert')).toContainText('at least 8 characters');

  await page.getByLabel('Sync passphrase').fill('correct horse battery');
  await page.getByRole('button', { name: 'Sync now' }).click();
  await expect(page.getByRole('status')).toContainText('Connected. Your encrypted progress is saved', {
    timeout: 20_000,
  });

  // what was sent: to GitHub only, with the token, and the file is an encrypted envelope
  expect(seen.map((r) => r.method)).toEqual(['GET', 'POST']);
  expect(seen.every((r) => r.auth === 'Bearer github_pat_test_token')).toBe(true);
  const [name, content] = Object.entries(files)[0]!;
  expect(name).toBe('learnerapp-progress-loki.json');
  const envelope = JSON.parse(content) as Record<string, unknown>;
  expect(envelope).toMatchObject({ app: 'learnerapp-sync', v: 1, kdf: 'PBKDF2-SHA256' });
  expect(content).not.toContain('attempts');
  expect(content).not.toContain('lessons');

  // the connection is remembered, the passphrase and token fields are gone
  await expect(page.getByText(/Connected on this device/)).toBeVisible();
  await expect(page.getByLabel('GitHub token')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('learnerapp.sync.v1'))).not.toContain(
    'correct horse',
  );

  await page.getByRole('button', { name: 'Disconnect this device' }).click();
  await expect(page.getByLabel('GitHub token')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('learnerapp.sync.v1'))).toBeNull();
});

test('shows a clear message when GitHub rejects the token', async ({ page }) => {
  await page.route('https://api.github.com/**', (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    return route.fulfill({
      status: 401,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'Bad credentials' }),
    });
  });
  await page.goto('./#/progress');
  await page.getByLabel('GitHub token').fill('github_pat_wrong');
  await page.getByLabel('Sync passphrase').fill('correct horse battery');
  await page.getByRole('button', { name: 'Sync now' }).click();
  await expect(page.getByRole('alert')).toContainText('did not accept the token');
  // still not connected, so the learner can try again
  await expect(page.getByLabel('GitHub token')).toBeVisible();
});
