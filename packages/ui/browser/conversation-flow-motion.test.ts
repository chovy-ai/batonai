import { expect, test } from '@playwright/test';

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`composer, work and queue keep their final layout with ${reducedMotion} motion`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto('/iframe.html?id=conversation-motion--conversation-flow&viewMode=story');
    const group = page.locator('[data-slot=message-composer-input-group]');
    await expect(page.getByRole('textbox')).toBeEditable();
    await page.getByRole('button', { name: 'Send', exact: true }).click();
    const durations = await group.evaluate((node) =>
      node.getAnimations().map((a) => a.effect?.getTiming().duration),
    );
    expect(durations).toEqual(reducedMotion === 'reduce' ? [] : [220]);
    await expect(page.getByRole('textbox')).toBeFocused();
    await expect.poll(() => group.evaluate((node) => node.getAnimations().length)).toBe(0);
    await expect(group).toHaveCSS('transform', 'none');
    await expect(page.getByRole('textbox')).toHaveCSS('outline-style', 'none');
    const work = page.locator('[data-slot=conversation-work-disclosure]');
    await page.getByRole('button', { name: 'Worked for 48s' }).click();
    await expect(work).toHaveAttribute('inert');
    await expect(work).toHaveCSS('height', '0px');
    expect(
      await page.locator('[data-slot=conversation-turn-block]').evaluate((turn) => {
        const toggle = turn.querySelector('[data-slot=conversation-work-toggle]');
        const reply = turn.querySelector('[data-slot=conversation-markdown]');
        return toggle && reply
          ? reply.getBoundingClientRect().top - toggle.getBoundingClientRect().bottom
          : undefined;
      }),
    ).toBe(8);
    await expect(page.getByRole('button', { name: 'Inspect output' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Worked for 48s' }).click();
    await expect(work).not.toHaveAttribute('inert');
    await expect(work).toHaveCSS('height', '48px');
    const first = page.locator('[data-submission-id=first]');
    const identity = await first.elementHandle();
    await page.getByRole('button', { name: 'Move first', exact: true }).click();
    expect(await first.evaluate((node, original) => node === original, identity)).toBe(true);
    await expect(page.getByRole('button', { name: 'Move first', exact: true })).toBeFocused();
    expect(
      await first.evaluate((node) =>
        node.getAnimations().map((a) => a.effect?.getTiming().duration),
      ),
    ).toEqual(reducedMotion === 'reduce' ? [] : [220]);
    await expect.poll(() => first.evaluate((node) => node.getAnimations().length)).toBe(0);
    await expect(page.locator('[data-slot=conversation-queue-list] > li').first()).toHaveAttribute(
      'data-submission-id',
      'second',
    );
    await page.getByRole('button', { name: 'Append streamed text' }).click();
    const chunk = page.locator('[data-stream-chunk]');
    await expect(chunk).toHaveCount(1);
    await expect(chunk).toHaveText(' chunk');
    await expect(chunk).toHaveCSS(
      'animation-name',
      reducedMotion === 'reduce' ? 'none' : 'baton-stream-chunk',
    );
    await expect(page.locator('[data-slot=conversation-markdown] p').first()).toHaveText(
      'Kept paragraph.',
    );
  });
}
