import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderUi } from '../../test-support/render-ui';
import { SharedTooltipProvider } from '../shared-tooltip/shared-tooltip-provider';
import { SettingsDialog } from './settings-dialog';
import { SettingsNav } from './settings-nav';
import { SettingsRow } from './settings-row';
import { SettingsSection } from './settings-section';
import { SettingsThemeCards } from './settings-theme-cards';

describe('Settings UI primitives', () => {
  it('filters navigation items by search query and triggers selection', async () => {
    const onSelect = vi.fn();
    const onSearch = vi.fn();
    const { container } = await renderUi(
      <SettingsNav
        groups={[
          {
            id: 'prefs',
            label: 'Preferences',
            items: [
              { id: 'general', label: 'General', icon: <span />, keywords: ['language'] },
              { id: 'appearance', label: 'Appearance', icon: <span />, keywords: ['theme'] },
            ],
          },
        ]}
        activeId="general"
        searchQuery="theme"
        searchPlaceholder="Search settings"
        clearSearchLabel="Clear"
        emptySearchLabel="No matches"
        navLabel="Settings navigation"
        onSelect={onSelect}
        onSearchQueryChange={onSearch}
      />,
    );
    const buttons = Array.from(container.querySelectorAll('button'));
    expect(buttons.some((btn) => btn.textContent?.includes('General'))).toBe(false);
    const appearanceBtn = buttons.find((btn) => btn.textContent?.includes('Appearance'));
    expect(appearanceBtn).toBeDefined();
    act(() => {
      appearanceBtn?.click();
    });
    expect(onSelect).toHaveBeenCalledWith('appearance');
  });

  it('renders settings dialog with breadcrumb, section, row reset, and theme cards', async () => {
    const onReset = vi.fn();
    const onThemeChange = vi.fn();
    await renderUi(
      <SharedTooltipProvider>
        <SettingsDialog
          open
          onOpenChange={vi.fn()}
          rootLabel="Settings"
          sectionLabel="Appearance"
          closeLabel="Close"
          sidebar={<div>Nav</div>}
        >
          <SettingsSection title="Display">
            <SettingsRow
              title="Chat width"
              description="Adjust message column width"
              resetLabel="Reset"
              onReset={onReset}
              control={<span>Wide</span>}
            />
          </SettingsSection>
          <SettingsThemeCards
            value="system"
            groupLabel="Theme"
            options={[
              { mode: 'system', label: 'System', description: 'Follow OS' },
              { mode: 'light', label: 'Light', description: 'Light mode' },
              { mode: 'dark', label: 'Dark', description: 'Dark mode' },
            ]}
            onChange={onThemeChange}
          />
        </SettingsDialog>
      </SharedTooltipProvider>,
    );
    expect(document.body.textContent).toContain('Appearance');
    expect(document.body.textContent).toContain('Chat width');
    const resetButton = document.querySelector<HTMLButtonElement>('button[aria-label="Reset"]');
    expect(resetButton).not.toBeNull();
    act(() => {
      resetButton?.click();
    });
    expect(onReset).toHaveBeenCalledTimes(1);

    const darkButton = Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.includes('Dark'),
    );
    expect(darkButton).toBeDefined();
    act(() => {
      darkButton?.click();
    });
    expect(onThemeChange).toHaveBeenCalledWith('dark');
  });
});
