import { expect, test } from '@playwright/test';
import { listTests, type ListedTest } from '../../support/cfg-list';

const CONFIG = 'support/cfg-checkout-suite.config.ts';
const titles = (tests: ListedTest[]) => tests.map((t) => t.title).sort();

test.describe('tags and annotations on the checkout suite', { tag: '@exercise' }, () => {
  // listed on first use, once per worker: starting Playwright takes a second or two
  let listed: ListedTest[] | undefined;
  const everything = () => (listed ??= listTests(CONFIG));

  test('the suite still has all seven tests - none was deleted', () => {
    expect(everything()).toHaveLength(7);
  });

  test('--grep @smoke selects exactly the two checkout-critical tests', () => {
    const selected = listTests(CONFIG, {}, ['--grep', '@smoke']);
    expect(titles(selected)).toEqual([
      'pays with the success card',
      'shows the reason when a card is declined',
    ]);
  });

  test('the tag is a tag, not text in a title', () => {
    expect(everything().every((t) => !t.title.includes('@'))).toBe(true);
    expect(titles(everything().filter((t) => t.tags.includes('smoke')))).toEqual([
      'pays with the success card',
      'shows the reason when a card is declined',
    ]);
  });

  test('every checkout test is @payments and nothing else is', () => {
    const payments = listTests(CONFIG, {}, ['--grep', '@payments']);
    expect(titles(payments)).toEqual([
      'a PENDING order settles later',
      'a double click on Pay creates one order',
      'pays with the success card',
      'shows the reason when a card is declined',
    ]);
  });

  test('the slow PENDING test is @slow, so --grep-invert @slow leaves it out', () => {
    const fast = listTests(CONFIG, {}, ['--grep-invert', '@slow']);
    expect(titles(fast)).not.toContain('a PENDING order settles later');
    expect(fast).toHaveLength(6);
    const slow = everything().find((t) => t.title === 'a PENDING order settles later');
    expect(slow?.tags).not.toContain('smoke');
  });

  test('the double-click test is kept as test.fixme and carries its ticket', () => {
    const bug = everything().find((t) => t.title === 'a double click on Pay creates one order');
    expect(bug, 'the test must not be deleted').toBeDefined();
    expect(bug?.status).toBe('skipped');
    expect(bug?.annotations.map((a) => a.type)).toContain('fixme');
    expect(bug?.annotations).toContainEqual(
      expect.objectContaining({ type: 'issue', description: 'PAY-412' }),
    );
  });

  test('no test other than the known bug is skipped', () => {
    expect(titles(everything().filter((t) => t.status === 'skipped'))).toEqual([
      'a double click on Pay creates one order',
    ]);
  });
});
