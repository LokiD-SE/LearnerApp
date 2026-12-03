import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import {
  addAndCount,
  catalogNames,
  namesAfterRetry,
  namesSortedBy,
} from '../../exercises/parallel/par-settled-reads';

test.describe('settled reads', { tag: '@exercise' }, () => {
  test('catalogNames returns every product, not the loading skeleton', async ({ page }) => {
    await page.goto('index.html');
    expect(await catalogNames(page)).toHaveLength(6);
  });

  test('namesSortedBy returns the new order, not the old one', async ({ page }) => {
    await page.goto('index.html');
    await catalogNames(page); // the catalog is loaded before we sort
    expect(await namesSortedBy(page, 'Price: low to high')).toEqual([
      'Oat milk 1 L',
      'Filter papers (100)',
      'Ceramic mug',
      'Espresso beans 1 kg',
      'Pour-over kit',
      'Hand grinder',
    ]);
  });

  test('addAndCount returns the updated badge, one more each time', async ({ page }) => {
    await page.goto('index.html');
    await catalogNames(page);
    expect(await addAndCount(page, 'oat-milk')).toBe(1);
    expect(await addAndCount(page, 'oat-milk')).toBe(2);
  });

  test('namesAfterRetry works when the first request fails and the second succeeds', async ({ page }) => {
    // request ordering we control: the first products.json request fails, every later one reaches the shop
    let requests = 0;
    await page.route('**/products.json', (route) => {
      requests += 1;
      return requests === 1 ? route.fulfill({ status: 503, body: 'down' }) : route.continue();
    });
    await page.goto('index.html');
    await expect(page.getByTestId('catalog-error')).toBeVisible();
    expect(await namesAfterRetry(page)).toHaveLength(6);
    expect(requests).toBe(2);
  });

  test('the helpers contain no fixed sleeps', () => {
    const source = readFileSync(
      new URL('../../exercises/parallel/par-settled-reads.ts', import.meta.url),
      'utf8',
    )
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    expect(source).not.toMatch(/waitForTimeout|setTimeout|setInterval/);
  });
});
