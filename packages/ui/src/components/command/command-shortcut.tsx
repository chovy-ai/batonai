import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { formatShortcut } from '../../lib/shortcut';
import { Kbd } from '../kbd/kbd';
import type { CommandOption } from './command-types';

export function renderCommandShortcut(
  shortcut: CommandOption['shortcut'],
  variant: 'kbd' | 'plain',
  compact: boolean,
): ReactNode {
  if (!shortcut) {
    return null;
  }
  const rawLabel = typeof shortcut === 'string' ? shortcut.trim() : formatShortcut(shortcut);
  const label = variant === 'plain' && compact ? rawLabel.replace(/([⌘⌃⌥⇧])\s+/g, '$1') : rawLabel;
  if (!label) {
    return null;
  }
  if (variant === 'plain') {
    return (
      <span
        data-slot="command-shortcut"
        className={cn(
          'min-w-6 text-right font-mono tabular-nums',
          compact
            ? 'text-interaction font-normal text-muted-foreground/75'
            : 'text-meta text-muted-foreground',
        )}
      >
        {label}
      </span>
    );
  }
  return typeof shortcut === 'string' ? <Kbd>{label}</Kbd> : <Kbd keys={shortcut} />;
}
