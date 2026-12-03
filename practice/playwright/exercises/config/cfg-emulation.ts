// Exercise - emulate a German customer on a phone.
//
// Lesson: "Projects, configuration and test organisation". Tests: tests/config/cfg-emulation.spec.ts
// Run: npx playwright test tests/config/cfg-emulation.spec.ts
//
// 1. `germanPhone` is a set of `use` options: spread the Pixel 7 device, then override or add
//    - locale 'de-DE', timezoneId 'Europe/Berlin', colorScheme 'dark'
//    - geolocation { latitude: 52.52, longitude: 13.405 } and the 'geolocation' permission (a geolocation
//      without the permission is never read by the page)
//    Spread the device FIRST: options written before the spread are overwritten by the device's own.
// 2. `readEnvironment(page)` reports what the PAGE sees, measured inside the browser with page.evaluate:
//    width (window.innerWidth), language (navigator.language), timeZone (the Intl time zone), dark (does
//    `(prefers-color-scheme: dark)` match), touch (navigator.maxTouchPoints > 0), euro (18.99 formatted as
//    EUR with `new Intl.NumberFormat(navigator.language, ...)`) and position (the geolocation the page is given).
import type { Page, PlaywrightTestOptions, PlaywrightWorkerOptions } from '@playwright/test';

export type UseOptions = Partial<PlaywrightTestOptions & PlaywrightWorkerOptions>;

export const germanPhone: UseOptions = {};

export interface BrowserEnvironment {
  width: number;
  language: string;
  timeZone: string;
  dark: boolean;
  touch: boolean;
  euro: string;
  position: { latitude: number; longitude: number };
}

export async function readEnvironment(page: Page): Promise<BrowserEnvironment> {
  throw new Error('TODO: measure the environment inside the page with page.evaluate');
}
