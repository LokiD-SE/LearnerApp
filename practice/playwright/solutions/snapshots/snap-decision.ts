// Reference solution - the rules in the order that matters: first the concern (a value, a structure and data
// never need pixels), then whether pixels can be trusted at all (unpinned environment, unstable rendering),
// then what must be hidden to make them stable. Pixels never carry an amount or a status alone.

export type Concern = 'layout-and-styling' | 'value' | 'roles-and-names' | 'serialised-data';

export interface Candidate {
  concern: Concern;
  dynamicContent: boolean;
  thirdPartyContent: boolean;
  pinnedEnvironment: boolean;
  unstableRendering: boolean;
  showsMoney: boolean;
}

export type Tool =
  | 'toHaveScreenshot'
  | 'toHaveScreenshot-with-masks'
  | 'toMatchAriaSnapshot'
  | 'toHaveText'
  | 'toMatchSnapshot'
  | 'no-visual-test';

export interface Decision {
  use: Tool;
  assertValuesAsText: boolean;
}

function toolFor(candidate: Candidate): Tool {
  switch (candidate.concern) {
    case 'value':
      return 'toHaveText';
    case 'roles-and-names':
      return 'toMatchAriaSnapshot';
    case 'serialised-data':
      return 'toMatchSnapshot';
    case 'layout-and-styling':
      if (candidate.unstableRendering || !candidate.pinnedEnvironment) return 'no-visual-test';
      return candidate.dynamicContent || candidate.thirdPartyContent
        ? 'toHaveScreenshot-with-masks'
        : 'toHaveScreenshot';
  }
}

export function decide(candidate: Candidate): Decision {
  const use = toolFor(candidate);
  const isScreenshot = use === 'toHaveScreenshot' || use === 'toHaveScreenshot-with-masks';
  return { use, assertValuesAsText: isScreenshot && candidate.showsMoney };
}
