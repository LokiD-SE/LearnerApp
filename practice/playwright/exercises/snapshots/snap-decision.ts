// Exercise - visual test or not?
//
// Lesson: "Visual comparisons and ARIA snapshots". Tests: tests/snapshots/snap-decision.spec.ts
// Run: npx playwright test tests/snapshots/snap-decision.spec.ts
//
// Pure TypeScript: no browser. Encode the lesson's decision rules, so a team can argue about a rule in one
// place instead of in every pull request.

/** What the check is about. */
export type Concern =
  | 'layout-and-styling' // how it looks: spacing, colours, wrapping, alignment
  | 'value' // a number, a status, a message: what the text says
  | 'roles-and-names' // what a screen reader or a role locator finds: headings, buttons, labels, order
  | 'serialised-data'; // text or JSON the code produces: an export, an API body, a receipt

export interface Candidate {
  concern: Concern;
  /** the content changes between runs unless it is mocked or hidden (live prices, timestamps, ids) */
  dynamicContent: boolean;
  /** part of what is on screen is a widget or iframe you do not control */
  thirdPartyContent: boolean;
  /** baselines are made and compared on one pinned environment (same browser build, OS, fonts) */
  pinnedEnvironment: boolean;
  /** the rendering itself is unstable: web fonts that load late, canvas, video, animation that cannot be paused */
  unstableRendering: boolean;
  /** the screen shows a payment amount or an order status */
  showsMoney: boolean;
}

export type Tool =
  | 'toHaveScreenshot'
  | 'toHaveScreenshot-with-masks' // mask volatile regions, or hide a third-party frame with stylePath
  | 'toMatchAriaSnapshot'
  | 'toHaveText'
  | 'toMatchSnapshot'
  | 'no-visual-test';

export interface Decision {
  use: Tool;
  /** true when an amount or status that is on the screen must also be checked as text, never only as pixels */
  assertValuesAsText: boolean;
}

export function decide(candidate: Candidate): Decision {
  throw new Error('TODO: apply the rules from the lesson');
}
