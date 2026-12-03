import { expect, test } from '@playwright/test';
import { shopPlan, type PlannedTest } from '../../support/cap-test-plan';
import { needsAnOwner, riskScore, runSelection, tagsFor } from '../../exercises/capstone/cap-tags';

const planned = (changes: Partial<PlannedTest>): PlannedTest => ({
  id: 'PAY-99',
  title: 'an example',
  area: 'payments',
  likelihood: 3,
  impact: 4,
  seconds: 3,
  automate: true,
  ...changes,
});

test.describe('plan to tags', { tag: '@exercise' }, () => {
  test('risk level is likelihood times impact', () => {
    expect(riskScore(planned({ likelihood: 3, impact: 5 }))).toBe(15);
    expect(riskScore(planned({ likelihood: 1, impact: 1 }))).toBe(1);
  });

  test('a rating outside the 1 to 5 scale is an error that names the test', () => {
    expect(() => riskScore(planned({ id: 'PAY-77', impact: 6 }))).toThrow(RangeError);
    expect(() => riskScore(planned({ id: 'PAY-77', impact: 6 }))).toThrow(/PAY-77/);
    expect(() => tagsFor(planned({ likelihood: 0 }))).toThrow(RangeError);
    expect(() => tagsFor(planned({ likelihood: 2.5 }))).toThrow(RangeError);
  });

  test('a risky, fast, automated test is smoke and regression', () => {
    expect(tagsFor(planned({ likelihood: 3, impact: 4, seconds: 3 }))).toEqual([
      '@smoke',
      '@regression',
      '@payments',
    ]);
  });

  test('a risky but slow test is not smoke, and is tagged slow', () => {
    expect(tagsFor(planned({ likelihood: 3, impact: 5, seconds: 9 }))).toEqual([
      '@regression',
      '@payments',
      '@slow',
    ]);
    expect(tagsFor(planned({ likelihood: 3, impact: 5, seconds: 5 }))).toContain('@smoke');
  });

  test('a low-risk test is regression only, with its area', () => {
    expect(tagsFor(planned({ area: 'catalog', likelihood: 2, impact: 3 }))).toEqual([
      '@regression',
      '@catalog',
    ]);
  });

  test('a test that is not automated has no tags, however risky', () => {
    expect(tagsFor(planned({ automate: false, likelihood: 5, impact: 5 }))).toEqual([]);
  });

  test('the shop plan selects the smoke run, highest risk first', () => {
    expect(runSelection(shopPlan, 'smoke')).toEqual(['PAY-01', 'API-02', 'PAY-02', 'CART-01', 'CAT-01']);
  });

  test('the regression run has every automated test and starts with the riskiest', () => {
    const regression = runSelection(shopPlan, 'regression');
    expect(regression).toHaveLength(shopPlan.filter((t) => t.automate).length);
    expect(regression.slice(0, 3)).toEqual(['PAY-01', 'PAY-03', 'API-02']);
    expect(regression).not.toContain('PAY-07');
  });

  test('risky or mandatory tests that are not automated need an owner', () => {
    expect(needsAnOwner(shopPlan)).toEqual(['PAY-07', 'A11Y-01']);
  });

  test('every automated test lands in the regression run, and nothing else does', () => {
    const regression = new Set(runSelection(shopPlan, 'regression'));
    for (const t of shopPlan) expect(regression.has(t.id), t.id).toBe(t.automate);
  });
});
