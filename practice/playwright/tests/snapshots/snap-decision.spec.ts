import { expect, test } from '@playwright/test';
import { decide, type Candidate, type Decision } from '../../exercises/snapshots/snap-decision';

const base: Candidate = {
  concern: 'layout-and-styling',
  dynamicContent: false,
  thirdPartyContent: false,
  pinnedEnvironment: true,
  unstableRendering: false,
  showsMoney: false,
};

interface Row {
  name: string;
  candidate: Partial<Candidate>;
  expected: Decision;
}

const rows: Row[] = [
  {
    name: 'static page layout on a pinned environment is a screenshot',
    candidate: {},
    expected: { use: 'toHaveScreenshot', assertValuesAsText: false },
  },
  {
    name: 'layout with live data is a screenshot with masks',
    candidate: { dynamicContent: true },
    expected: { use: 'toHaveScreenshot-with-masks', assertValuesAsText: false },
  },
  {
    name: 'layout around a third-party card iframe hides the iframe',
    candidate: { thirdPartyContent: true },
    expected: { use: 'toHaveScreenshot-with-masks', assertValuesAsText: false },
  },
  {
    name: 'layout on whatever machine the developers have is not a visual test',
    candidate: { pinnedEnvironment: false },
    expected: { use: 'no-visual-test', assertValuesAsText: false },
  },
  {
    name: 'late-loading fonts or an animation that cannot be paused is not a visual test',
    candidate: { unstableRendering: true },
    expected: { use: 'no-visual-test', assertValuesAsText: false },
  },
  {
    name: 'unstable rendering wins over masks',
    candidate: { unstableRendering: true, dynamicContent: true },
    expected: { use: 'no-visual-test', assertValuesAsText: false },
  },
  {
    name: 'a confirmation screenshot that shows the amount also asserts the amount as text',
    candidate: { dynamicContent: true, showsMoney: true },
    expected: { use: 'toHaveScreenshot-with-masks', assertValuesAsText: true },
  },
  {
    name: 'a static screenshot of a priced screen also asserts the amount as text',
    candidate: { showsMoney: true },
    expected: { use: 'toHaveScreenshot', assertValuesAsText: true },
  },
  {
    name: 'an order status is checked as text, whatever the environment',
    candidate: { concern: 'value', pinnedEnvironment: false, dynamicContent: true, showsMoney: true },
    expected: { use: 'toHaveText', assertValuesAsText: false },
  },
  {
    name: 'headings, labels and the pay button name are an aria snapshot, even with live data',
    candidate: { concern: 'roles-and-names', dynamicContent: true, pinnedEnvironment: false },
    expected: { use: 'toMatchAriaSnapshot', assertValuesAsText: false },
  },
  {
    name: 'an exported receipt or JSON body is a text snapshot',
    candidate: { concern: 'serialised-data', pinnedEnvironment: false, showsMoney: true },
    expected: { use: 'toMatchSnapshot', assertValuesAsText: false },
  },
];

test.describe('visual test or not', { tag: '@exercise' }, () => {
  for (const row of rows) {
    test(row.name, () => {
      expect(decide({ ...base, ...row.candidate })).toEqual(row.expected);
    });
  }
});
