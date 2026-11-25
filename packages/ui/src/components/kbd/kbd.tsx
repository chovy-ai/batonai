import { memo, type ReactNode } from 'react';
import { formatShortcutKey, type ShortcutKey, type ShortcutPlatform } from '../../lib/shortcut';

type KbdProps =
  | {
      /** Structured shortcut key sequence formatted for the active platform. */
      keys: readonly ShortcutKey[];
      platform?: ShortcutPlatform;
      children?: never;
    }
  | {
      /** Literal key label for single-key or pre-formatted shortcut display. */
      children: ReactNode;
      platform?: never;
      keys?: never;
    };

const keycapStyle =
  'inline-flex h-4 min-w-4 items-center justify-center rounded-xs border border-border bg-muted px-1 font-mono text-micro leading-none font-medium whitespace-nowrap text-muted-foreground tabular-nums';

export const Kbd = memo(function Kbd(props: KbdProps) {
  if ('keys' in props && props.keys !== undefined) {
    const formatted = props.keys
      .map((key) => formatShortcutKey(key, props.platform))
      .filter(Boolean);

    if (formatted.length === 0) {
      return null;
    }

    if (formatted.length === 1) {
      return (
        <kbd data-slot="kbd" className={keycapStyle}>
          {formatted[0]}
        </kbd>
      );
    }

    return (
      <kbd data-slot="kbd" className="inline-flex items-center gap-0.5">
        {formatted.map((label, index) => (
          <kbd key={`${index}-${label}`} data-slot="kbd-key" className={keycapStyle}>
            {label}
          </kbd>
        ))}
      </kbd>
    );
  }

  return (
    <kbd data-slot="kbd" className={keycapStyle}>
      {props.children}
    </kbd>
  );
});
