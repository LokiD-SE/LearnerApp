import { orderPageMasks } from '../../exercises/snapshots/snap-masks';
import { expect, openOrder, test } from '../../support/snap-helpers';

// Each test makes its own baseline in the same run (see support/snap-helpers.ts), so none of them depends on
// the machine's fonts or operating system.
test.describe('masking dynamic regions', { tag: '@exercise' }, () => {
  test('orders that differ only in their id render the same', async ({ page, baselines }) => {
    // two ids of very different widths, like real random ids
    await openOrder(page, { id: 'ord_iiiiiiii', total: 1899, status: 'SUCCEEDED' });
    const name = await baselines.capture(page, { mask: orderPageMasks(page) });

    await openOrder(page, { id: 'ord_wwwwwwww', total: 1899, status: 'SUCCEEDED' });
    await expect(page).toHaveScreenshot(name, { mask: orderPageMasks(page) });
  });

  test('a different amount is never hidden by the masks', async ({ page, baselines }) => {
    await openOrder(page, { id: 'ord_abcdefgh', total: 1899, status: 'SUCCEEDED' });
    const name = await baselines.capture(page, { mask: orderPageMasks(page) });

    await openOrder(page, { id: 'ord_abcdefgh', total: 2149, status: 'SUCCEEDED' });
    // the screenshot must NOT match: the amount is on it
    await expect(page).not.toHaveScreenshot(name, { mask: orderPageMasks(page), timeout: 3000 });
  });

  test('a different status is never hidden by the masks', async ({ page, baselines }) => {
    await openOrder(page, { id: 'ord_abcdefgh', total: 1899, status: 'SUCCEEDED' });
    const name = await baselines.capture(page, { mask: orderPageMasks(page) });

    await openOrder(page, { id: 'ord_abcdefgh', total: 1899, status: 'FAILED' });
    await expect(page).not.toHaveScreenshot(name, { mask: orderPageMasks(page), timeout: 3000 });
  });
});
