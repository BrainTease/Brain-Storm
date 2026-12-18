import { expect, test } from '@playwright/test';

const viewports = [
  { width: 320, height: 800, name: 'small mobile' },
  { width: 768, height: 1024, name: 'tablet' },
  { width: 1280, height: 900, name: 'desktop' },
];

test.describe('Responsive layout', () => {
  for (const viewport of viewports) {
    test(`homepage fits the ${viewport.name} viewport (${viewport.width}px)`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto('/');
      await expect(page.locator('body')).toBeVisible();

      const dimensions = await page.evaluate(() => ({
        viewportWidth: document.documentElement.clientWidth,
        documentWidth: document.documentElement.scrollWidth,
      }));

      expect(dimensions.documentWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
    });
  }

  test('visible interactive controls have touch-sized targets on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/');

    const controls = page.locator('a[href], button, input, select, textarea');
    const count = await controls.count();
    expect(count).toBeGreaterThan(0);

    for (let index = 0; index < count; index += 1) {
      const control = controls.nth(index);
      if (!(await control.isVisible())) continue;

      const box = await control.boundingBox();
      expect(box, `control ${index} should have a layout box`).not.toBeNull();
      expect(box!.height, `control ${index} should be at least 24px tall`).toBeGreaterThanOrEqual(24);
    }
  });
});
