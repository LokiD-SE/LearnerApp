import { expect, test } from '@playwright/test';
import { germanPhone, readEnvironment } from '../../exercises/config/cfg-emulation';

// `use` options for the whole file. Spreading a device brings defaultBrowserType, which Playwright only
// accepts at the top level of a file or in the config - not inside a describe block.
test.use(germanPhone);

test.describe('a German customer on a phone', { tag: '@exercise' }, () => {
  test('the page sees a phone: narrow viewport and touch', async ({ page }) => {
    await page.goto('index.html');
    const environment = await readEnvironment(page);
    expect(environment.width).toBeLessThan(500);
    expect(environment.touch).toBe(true);
    expect(page.viewportSize()?.width).toBe(environment.width);
  });

  test('the page sees German locale and Berlin time', async ({ page }) => {
    await page.goto('index.html');
    const environment = await readEnvironment(page);
    expect(environment.language).toBe('de-DE');
    expect(environment.timeZone).toBe('Europe/Berlin');
  });

  test('the page sees dark mode and the customer position', async ({ page }) => {
    await page.goto('index.html');
    const environment = await readEnvironment(page);
    expect(environment.dark).toBe(true);
    expect(environment.position).toEqual({ latitude: 52.52, longitude: 13.405 });
  });

  test('18,99 in German, and the shop price is still 1899 minor units', async ({ page }) => {
    await page.goto('index.html');
    const environment = await readEnvironment(page);
    // German formatting puts the symbol after the number, with a no-break space (U+00A0) before it
    expect(environment.euro).toBe('18,99 €');

    const espresso = page.getByTestId('product-card').filter({ hasText: 'Espresso beans' });
    const price = espresso.getByTestId('product-price');
    // the data attribute is what a payment check should trust: an integer, whatever the locale
    await expect(price).toHaveAttribute('data-amount-minor', '1899');
    // The shop formats prices with a fixed 'en-IE' locale, so the text does NOT follow the browser's
    // locale. If the shop starts localising, this assertion fails on purpose: decide, then update it.
    await expect(price).toHaveText('€18.99');
  });
});
