import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { width: 320, height: 800 },
  { width: 768, height: 900 },
  { width: 1280, height: 900 },
];

test.describe('Responsive layout viewport checks - Issue #1627', () => {
  for (const viewport of VIEWPORTS) {
    test(`homepage fits a ${viewport.width}px viewport`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto('/');

      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(viewport.width);

      const visibleControls = page.locator(
        'a:visible, button:visible, input:visible, select:visible, textarea:visible'
      );
      for (const control of await visibleControls.all()) {
        const box = await control.boundingBox();
        if (!box) continue;
        expect(
          box.x,
          `control extends past left edge at ${viewport.width}px`
        ).toBeGreaterThanOrEqual(0);
        expect(
          box.x + box.width,
          `control extends past right edge at ${viewport.width}px`
        ).toBeLessThanOrEqual(viewport.width);
      }
    });
  }
});
