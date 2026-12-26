import { expect, test as base } from '@playwright/test';

export const test = base.extend({
  page: async ({ page, baseURL }, runTest) => {
    const errors: string[] = [];
    const outside: string[] = [];
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => {
      const url = request.url();
      if (![`${baseURL}/`, 'data:', 'blob:'].some((start) => url.startsWith(start))) outside.push(url);
    });
    await runTest(page);
    expect(errors, 'the page reported errors').toEqual([]);
    expect(outside, 'the page contacted another server').toEqual([]);
  }
});

export { expect };
export type { Locator, Page } from '@playwright/test';
