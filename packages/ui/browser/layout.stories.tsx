import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { LayoutFixture } from './layout-fixture';

const meta = {
  title: 'Browser/Layout',
  tags: ['!dev'],
  component: LayoutFixture,
} satisfies Meta<typeof LayoutFixture>;
export default meta;

type Story = StoryObj<typeof meta>;

export const List: Story = { args: { detail: false } };

export const Detail: Story = { args: { detail: true } };

export const OverflowingTabs: Story = {
  globals: { theme: 'light' },
  render: () => (
    <div className="w-[390px]">
      <LayoutFixture detail topBarMode="tabs" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const strip = canvas.getByRole('tablist');
    const lastTab = canvas.getByRole('tab', { name: /桌面应用构建/ });
    const firstTab = canvas.getByRole('tab', { name: '全部任务' });
    const panel = canvas.getByRole('main');

    await waitFor(() => {
      expect(strip.scrollWidth).toBeGreaterThan(strip.clientWidth);
      expect(strip.scrollLeft).toBeGreaterThan(0);
      expect(lastTab.getBoundingClientRect().right).toBeLessThanOrEqual(
        strip.getBoundingClientRect().right,
      );
    });

    const tabStyle = getComputedStyle(lastTab);
    expect(tabStyle.fontSize).toBe(
      getComputedStyle(document.documentElement).getPropertyValue('--baton-type-caption').trim(),
    );
    const tabBounds = lastTab.getBoundingClientRect();
    const panelBounds = panel.getBoundingClientRect();
    const titleBar = strip.closest<HTMLElement>('[data-slot="app-shell-titlebar"]');
    expect(titleBar).not.toBeNull();
    const separator = titleBar?.getBoundingClientRect().bottom ?? 0;
    expect(panelBounds.top).toBe(separator);
    expect(separator - tabBounds.bottom).toBe(6);
    expect(tabBounds.left).toBeGreaterThan(panelBounds.left);

    lastTab.focus();
    await userEvent.keyboard('{Home}{Enter}');
    await expect(firstTab).toHaveFocus();
    await expect(firstTab).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => expect(strip.scrollLeft).toBe(0));

    const focusStyle = getComputedStyle(firstTab);
    expect(focusStyle.outlineStyle).toBe('solid');
    expect(Number.parseFloat(focusStyle.outlineWidth)).toBeGreaterThan(0);
    expect(Number.parseFloat(focusStyle.outlineOffset)).toBeLessThanOrEqual(
      -Number.parseFloat(focusStyle.outlineWidth),
    );
  },
};
