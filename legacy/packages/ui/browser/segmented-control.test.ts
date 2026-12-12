import { expect, test } from '@playwright/test';

for (const theme of ['light', 'dark']) {
  test(`keeps the selected icon segment raised while its tooltip opens in ${theme}`, async ({
    page,
  }) => {
    await page.goto(
      `/iframe.html?id=components-agent-ui-config-controls--${theme}&viewMode=story&globals=theme:${theme}`,
    );
    const group = page.getByRole('radiogroup', { name: '记忆视图' });
    const list = group.getByRole('radio', { name: '平铺列表' });
    const tree = group.getByRole('radio', { name: '目录树' });
    const raised = await group.evaluate((element) => {
      const probe = document.createElement('span');
      probe.style.backgroundColor = 'var(--baton-surface-raised)';
      element.append(probe);
      const color = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return color;
    });
    const inactive = await tree.evaluate((element) => getComputedStyle(element).backgroundColor);
    expect(raised).not.toBe(inactive);
    await expect(list).toHaveAttribute('aria-checked', 'true');
    await expect(list).toHaveCSS('background-color', raised);
    await list.hover();
    await expect(page.getByRole('tooltip', { name: '平铺列表' })).toBeVisible();
    await expect(list).toHaveCSS('background-color', raised);
    await tree.click();
    await expect(tree).toHaveAttribute('aria-checked', 'true');
    await expect(tree).toHaveCSS('background-color', raised);
    await expect(list).toHaveCSS('background-color', inactive);
    await page.mouse.move(0, 0);
    await expect(page.getByRole('tooltip')).toHaveCount(0);
    await expect(tree).toHaveCSS('background-color', raised);
  });
}
