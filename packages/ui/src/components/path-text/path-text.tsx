import { memo, useMemo } from 'react';
import { EMPTY_VALUE } from '../../format';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { CopyButton } from '../copy-button/copy-button';
import { Tooltip } from '../tooltip/tooltip';

const textSizes = {
  caption: 'text-caption',
  label: 'text-label',
} as const;

export interface PathTextProps {
  value?: string | null;
  truncate?: 'middle' | 'end' | 'none';
  copyable?: boolean;
  copyLabel?: string;
  copyVisibility?: 'always' | 'hover';
  size?: keyof typeof textSizes;
}

function splitMiddle(value: string): { leading: string; trailing: string } | null {
  const withoutTrailingSep = value.replace(/[\\/]+$/, '');
  const lastSep = Math.max(
    withoutTrailingSep.lastIndexOf('/'),
    withoutTrailingSep.lastIndexOf('\\'),
  );
  if (lastSep > 0) {
    return {
      leading: value.slice(0, lastSep),
      trailing: value.slice(lastSep),
    };
  }
  if (value.length > 12) {
    const tailLength = 6;
    return {
      leading: value.slice(0, value.length - tailLength),
      trailing: value.slice(value.length - tailLength),
    };
  }
  return null;
}

export const PathText = memo(function PathText({
  value,
  truncate = 'middle',
  copyable = true,
  copyLabel,
  copyVisibility = 'always',
  size = 'caption',
}: PathTextProps) {
  const t = useTranslator(uiMessages);
  const parts = useMemo(
    () => (value && truncate === 'middle' ? splitMiddle(value) : null),
    [value, truncate],
  );

  if (value == null || value === '') {
    return (
      <span data-slot="path-text" className={cn('text-muted-foreground', textSizes[size])}>
        {EMPTY_VALUE}
      </span>
    );
  }

  const textNode =
    truncate === 'none' ? (
      <span className="font-mono break-all text-foreground">{value}</span>
    ) : (
      <Tooltip content={<span className="font-mono break-all">{value}</span>}>
        <button
          type="button"
          data-slot="path-text-value"
          className="inline-flex min-w-0 max-w-full cursor-default items-baseline rounded-xs text-start font-mono text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
        >
          <span className="sr-only">{value}</span>
          {parts ? (
            <>
              <span aria-hidden="true" className="min-w-0 truncate">
                {parts.leading}
              </span>
              <span aria-hidden="true" className="max-w-full shrink-0 truncate">
                {parts.trailing}
              </span>
            </>
          ) : (
            <span aria-hidden="true" className="min-w-0 truncate">
              {value}
            </span>
          )}
        </button>
      </Tooltip>
    );

  return (
    <span
      data-slot="path-text"
      className={cn('group inline-flex min-w-0 max-w-full items-center gap-1', textSizes[size])}
    >
      {textNode}
      {copyable && (
        <span
          className={cn(
            'inline-flex shrink-0',
            copyVisibility === 'hover' &&
              'motion-safe:transition-opacity pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100',
          )}
        >
          <CopyButton value={value} label={copyLabel ?? t('copyContent')} size="icon-xs" />
        </span>
      )}
    </span>
  );
});
