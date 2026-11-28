import { memo, type ReactNode } from 'react';
import { ArrowDown, ArrowUp } from '../../icons';
import { cn } from '../../lib/cn';
import { formatShortcutKey, type ShortcutKey, type ShortcutPlatform } from '../../lib/shortcut';

type KbdSize = 'sm' | 'md' | 'hint' | 'action' | 'palette';

type KbdProps =
  | {
      /** Structured shortcut key sequence formatted for the active platform. */
      keys: readonly ShortcutKey[];
      platform?: ShortcutPlatform;
      size?: KbdSize;
      appearance?: 'keycap' | 'plain';
      children?: never;
    }
  | {
      /** Literal key label for single-key or pre-formatted shortcut display. */
      children: ReactNode;
      size?: KbdSize;
      platform?: never;
      keys?: never;
      appearance?: 'keycap' | 'plain';
    };

const keycapBaseStyle =
  'inline-flex items-center justify-center text-micro leading-none font-medium whitespace-nowrap tabular-nums forced-colors:border';

const keycapSizeStyle: Record<KbdSize, string> = {
  action:
    'h-4.5 min-w-4.5 rounded-sm bg-primary-foreground/16 px-0.5 font-mono text-micro font-semibold text-primary-foreground',
  hint: 'h-4.25 min-w-4.5 rounded-sm bg-muted px-1.5 font-mono text-[10px] font-normal text-muted-foreground ring-shadow-divider',
  palette:
    'h-5 min-w-5.5 rounded-(--baton-radius-thumbnail) bg-command-kbd px-1.5 font-mono text-micro font-normal text-muted-foreground ring-shadow-command-kbd forced-colors:border-control',
  sm: 'h-4 min-w-4 rounded-xs bg-muted px-1 font-mono text-muted-foreground ring-shadow-control forced-colors:border-border',
  md: 'h-5 min-w-5 rounded-sm bg-kbd font-sans text-subtle-foreground ring-shadow-kbd forced-colors:border-kbd',
};

const keycapGroupGapStyle: Record<KbdSize, string> = {
  action: 'gap-1',
  sm: 'gap-0.5',
  hint: 'gap-1.25',
  palette: 'gap-1',
  md: 'gap-1',
};

function keycapPadding(size: KbdSize, content: ReactNode): string {
  if (size === 'hint') {
    return typeof content === 'string' && content.length > 1 ? 'min-w-7.75' : '';
  }
  if (size === 'palette') {
    return typeof content === 'string' && content.length > 1 ? 'min-w-8.5' : '';
  }
  if (size !== 'md') {
    return '';
  }
  if (content === '↑' || content === '↓') {
    return 'w-5 px-0';
  }
  return typeof content === 'string' && content.trim().length <= 1 ? 'px-1' : 'px-2';
}

function renderKeycapLabel(size: KbdSize, label: string): ReactNode {
  if (size === 'md' && label === '↑') {
    return (
      <>
        <ArrowUp size={11} aria-hidden="true" />
        <span className="sr-only">↑</span>
      </>
    );
  }
  if (size === 'md' && label === '↓') {
    return (
      <>
        <ArrowDown size={11} aria-hidden="true" />
        <span className="sr-only">↓</span>
      </>
    );
  }
  return label;
}

const plainStyle =
  'inline-flex items-center font-mono text-micro leading-none font-normal whitespace-nowrap text-muted-foreground/75 tabular-nums';

export const Kbd = memo(function Kbd(props: KbdProps) {
  const plain = props.appearance === 'plain';
  const size = props.size ?? 'sm';
  const baseStyle = cn(keycapBaseStyle, keycapSizeStyle[size]);

  if ('keys' in props && props.keys !== undefined) {
    const formatted = props.keys
      .map((key) => formatShortcutKey(key, props.platform))
      .map((key) => ((size === 'action' || size === 'palette') && key === 'Enter' ? '↵' : key))
      .filter(Boolean);

    if (formatted.length === 0) {
      return null;
    }

    if (size === 'palette' && !plain) {
      const joined = formatted.join(' ');
      return (
        <kbd data-slot="kbd" className={cn(baseStyle, keycapPadding(size, joined))}>
          {joined}
        </kbd>
      );
    }

    const [onlyKey] = formatted;
    if (formatted.length === 1 && onlyKey !== undefined) {
      return (
        <kbd
          data-slot="kbd"
          className={plain ? plainStyle : cn(baseStyle, keycapPadding(size, onlyKey))}
        >
          {plain ? onlyKey : renderKeycapLabel(size, onlyKey)}
        </kbd>
      );
    }

    return (
      <kbd
        data-slot="kbd"
        className={plain ? plainStyle : cn('inline-flex items-center', keycapGroupGapStyle[size])}
      >
        {formatted.map((label, index) => (
          <kbd
            key={`${index}-${label}`}
            data-slot="kbd-key"
            className={plain ? undefined : cn(baseStyle, keycapPadding(size, label))}
          >
            {plain ? label : renderKeycapLabel(size, label)}
          </kbd>
        ))}
      </kbd>
    );
  }

  return (
    <kbd
      data-slot="kbd"
      className={plain ? plainStyle : cn(baseStyle, keycapPadding(size, props.children))}
    >
      {props.children}
    </kbd>
  );
});
