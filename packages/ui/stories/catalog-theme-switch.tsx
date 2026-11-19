import { Button } from '@batonai/ui/components';
import { Monitor, Moon, Sun } from '@batonai/ui/icons';
import { UPDATE_GLOBALS } from 'storybook/internal/core-events';
import { addons } from 'storybook/preview-api';
import { SET_THEME_EVENT, type ThemeMode } from '../.storybook/theme';

const modes = [
  { value: 'system', label: '跟随系统', icon: Monitor },
  { value: 'light', label: '亮色', icon: Sun },
  { value: 'dark', label: '暗色', icon: Moon },
] as const;

const standalone = typeof window !== 'undefined' && window.parent === window;

/**
 * Changes the theme global. Inside the Storybook UI the manager updates the global so its
 * toolbar and URL stay in sync; a standalone preview updates its own globals.
 */
function setTheme(theme: ThemeMode) {
  const channel = addons.getChannel();
  if (standalone) {
    channel.emit(UPDATE_GLOBALS, { globals: { theme } });
  } else {
    channel.emit(SET_THEME_EVENT, { theme });
  }
}

/** Segmented theme control for the expanded catalog sidebar. */
export function CatalogThemeSwitch({ theme }: { theme: ThemeMode }) {
  return (
    <fieldset className="catalog-theme-switch">
      <legend className="sr-only">主题</legend>
      <span aria-hidden="true">主题</span>
      <div>
        {modes.map(({ value, label, icon: Icon }) => (
          <Button
            key={value}
            variant={theme === value ? 'selected' : 'ghost'}
            size="icon-sm"
            aria-label={label}
            aria-pressed={theme === value}
            title={label}
            onClick={() => setTheme(value)}
          >
            <Icon aria-hidden="true" />
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

/** Single button for the collapsed rail; shows the current mode and cycles to the next one. */
export function CatalogThemeToggle({ theme }: { theme: ThemeMode }) {
  const index = Math.max(
    0,
    modes.findIndex(({ value }) => value === theme),
  );
  const current = modes[index] ?? modes[0];
  const next = modes[(index + 1) % modes.length] ?? modes[0];
  const Icon = current.icon;
  const label = `主题：${current.label}，切换为${next.label}`;
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      onClick={() => setTheme(next.value)}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
}
