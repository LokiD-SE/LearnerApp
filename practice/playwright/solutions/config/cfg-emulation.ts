// Reference solution - emulation is configuration: the options describe the customer, and the page is
// then asked what it sees. Order matters in the spread: the device first, our overrides after it.
import {
  devices,
  type Page,
  type PlaywrightTestOptions,
  type PlaywrightWorkerOptions,
} from '@playwright/test';

export type UseOptions = Partial<PlaywrightTestOptions & PlaywrightWorkerOptions>;

export const germanPhone: UseOptions = {
  ...devices['Pixel 7'],
  locale: 'de-DE',
  timezoneId: 'Europe/Berlin',
  colorScheme: 'dark',
  geolocation: { latitude: 52.52, longitude: 13.405 },
  permissions: ['geolocation'],
};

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
  return page.evaluate(async () => {
    const position = await new Promise<GeolocationPosition>((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject),
    );
    return {
      width: window.innerWidth,
      language: navigator.language,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      dark: window.matchMedia('(prefers-color-scheme: dark)').matches,
      touch: navigator.maxTouchPoints > 0,
      euro: new Intl.NumberFormat(navigator.language, { style: 'currency', currency: 'EUR' }).format(18.99),
      position: { latitude: position.coords.latitude, longitude: position.coords.longitude },
    };
  });
}
