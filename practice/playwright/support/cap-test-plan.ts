// The capstone's risk-based test list for the SandPay Demo Shop - data only. The lesson explains how the
// numbers were chosen. Likelihood and impact use the 1-5 scales of the risk-based testing lesson.

export type Area = 'payments' | 'cart' | 'catalog' | 'api' | 'accessibility' | 'visual';

export interface PlannedTest {
  /** The id that starts the test's title in the suite, for example "PAY-02". */
  id: string;
  title: string;
  area: Area;
  /** How likely a defect is, 1 (rare) to 5 (expected): new or changed code, many integrations, history. */
  likelihood: number;
  /** How much a defect hurts customers or the business, 1 (cosmetic) to 5 (money or trust lost). */
  impact: number;
  /** Roughly how long the automated test takes, in seconds. */
  seconds: number;
  /** false: a person (or monitoring) covers it, and the plan says why in `reason`. */
  automate: boolean;
  /** A legal, regulatory or contractual requirement: tested whatever its risk score. */
  mandatory?: boolean;
  reason?: string;
}

export const shopPlan: PlannedTest[] = [
  {
    id: 'PAY-01',
    title: 'a successful payment creates a paid order',
    area: 'payments',
    likelihood: 3,
    impact: 5,
    seconds: 3,
    automate: true,
  },
  {
    id: 'PAY-02',
    title: 'a declined card shows the reason and a retry pays once',
    area: 'payments',
    likelihood: 3,
    impact: 4,
    seconds: 4,
    automate: true,
  },
  {
    id: 'PAY-03',
    title: 'a PENDING order settles as SUCCEEDED',
    area: 'payments',
    likelihood: 3,
    impact: 5,
    seconds: 9,
    automate: true,
  },
  {
    id: 'PAY-04',
    title: 'a PENDING order that settles as FAILED says so',
    area: 'payments',
    likelihood: 2,
    impact: 5,
    seconds: 9,
    automate: true,
  },
  {
    id: 'PAY-05',
    title: 'a double click on Pay creates one order',
    area: 'payments',
    likelihood: 2,
    impact: 5,
    seconds: 4,
    automate: true,
  },
  {
    id: 'PAY-06',
    title: 'an unknown test card is rejected inside the frame',
    area: 'payments',
    likelihood: 2,
    impact: 2,
    seconds: 2,
    automate: true,
  },
  {
    id: 'PAY-07',
    title: 'the real issuer is down in the middle of a payment',
    area: 'payments',
    likelihood: 3,
    impact: 5,
    seconds: 0,
    automate: false,
    reason: 'needs the real provider: a sandbox contract test and production monitoring cover it',
  },
  {
    id: 'CART-01',
    title: 'adding a product twice gives quantity 2 and the right total',
    area: 'cart',
    likelihood: 3,
    impact: 4,
    seconds: 3,
    automate: true,
  },
  {
    id: 'CAT-01',
    title: 'the catalog lists the six products with their prices',
    area: 'catalog',
    likelihood: 3,
    impact: 4,
    seconds: 2,
    automate: true,
  },
  {
    id: 'CAT-02',
    title: 'a failing catalog API shows an error and Try again recovers',
    area: 'catalog',
    likelihood: 3,
    impact: 3,
    seconds: 3,
    automate: true,
  },
  {
    id: 'CAT-03',
    title: 'a malformed catalog response shows the error state',
    area: 'catalog',
    likelihood: 2,
    impact: 3,
    seconds: 2,
    automate: true,
  },
  {
    id: 'CAT-04',
    title: 'a slow catalog shows the loading state first',
    area: 'catalog',
    likelihood: 2,
    impact: 2,
    seconds: 2,
    automate: true,
  },
  {
    id: 'API-01',
    title: 'products.json keeps its contract',
    area: 'api',
    likelihood: 2,
    impact: 4,
    seconds: 1,
    automate: true,
  },
  {
    id: 'API-02',
    title: 'the checkout total equals the API prices times the quantities',
    area: 'api',
    likelihood: 3,
    impact: 5,
    seconds: 2,
    automate: true,
  },
  {
    id: 'A11Y-01',
    title: 'the checkout works with the keyboard and a screen reader',
    area: 'accessibility',
    likelihood: 2,
    impact: 3,
    seconds: 0,
    automate: false,
    mandatory: true,
    reason: 'a person checks it every release; automated rules find only part of the problems',
  },
  {
    id: 'VIS-01',
    title: 'the checkout layout on a phone looks right',
    area: 'visual',
    likelihood: 2,
    impact: 2,
    seconds: 0,
    automate: false,
    reason: 'low risk: one exploratory pass per release',
  },
];
