import { expect, test as base, type Page, type Request } from '@playwright/test';

const open = new WeakMap<Page, Set<Request>>();
export const openRequests = (page: Page) => open.get(page)!;

export const test = base.extend({
  page: async ({ page, baseURL }, runTest) => {
    const errors: string[] = [];
    const outside: string[] = [];
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', (error) => errors.push(error.message));
    const waiting = new Set<Request>();
    open.set(page, waiting);
    page.on('requestfinished', (request) => waiting.delete(request));
    page.on('requestfailed', (request) => waiting.delete(request));
    let isLeaving = false;
    page.on('framenavigated', (frame) => {
      if (!isLeaving || frame !== page.mainFrame()) return;
      isLeaving = false;
      waiting.clear();
    });
    page.on('request', (request) => {
      const url = request.url();
      if (request.isNavigationRequest()) isLeaving ||= request.frame() === page.mainFrame();
      else if (url.startsWith('http')) waiting.add(request);
      if (![`${baseURL}/`, 'data:', 'blob:'].some((start) => url.startsWith(start))) outside.push(url);
    });
    await runTest(page);
    expect(errors, 'the page reported errors').toEqual([]);
    expect(outside, 'the page contacted another server').toEqual([]);
  }
});

export { expect };
export type { Locator, Page } from '@playwright/test';
