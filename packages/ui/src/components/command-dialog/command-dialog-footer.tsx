import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { Kbd } from '../kbd/kbd';

const navigationKeys = ['ArrowUp', 'ArrowDown'] as const;

export const CommandDialogFooter = memo(function CommandDialogFooter({
  compact,
  conversation,
  project,
  subtle,
  onBack,
  backLabel,
  children,
}: {
  compact: boolean;
  conversation?: boolean;
  project?: boolean;
  subtle: boolean;
  onBack?: () => void;
  backLabel?: string;
  children?: ReactNode;
}) {
  const t = useTranslator(uiMessages);
  const hintBaseline = project ? 'translate-y-px' : undefined;
  return (
    <footer
      className={cn(
        'relative flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-muted-foreground before:absolute before:inset-x-0 before:top-0 before:h-px before:ring-shadow-divider',
        compact
          ? 'min-h-8.5 px-3.5 py-0.5 text-[10.5px] [&_button]:text-[10.5px]'
          : 'min-h-10 py-2 pr-4.5 pl-4 text-meta',
        subtle && 'bg-command-footer',
        conversation && 'h-11 min-h-11 py-0',
        project &&
          'h-11 min-h-11 py-0 text-caption [&_kbd]:h-6 [&_kbd]:min-w-6 [&_kbd:not(:has(kbd))]:rounded-(--baton-radius-thumbnail) [&_kbd:not(:has(kbd))]:px-2 [&_kbd:not(:has(kbd))]:font-sans [&_kbd:not(:has(kbd))]:text-caption [&_kbd>kbd]:px-0 [&_kbd:has(kbd)]:gap-1 [&_kbd_svg]:size-3 [&>div:first-child>span]:gap-2',
      )}
    >
      {conversation ? (
        <div className="whitespace-nowrap font-mono text-stream-timestamp text-faint-foreground">
          {`↑↓ ${t('commandDialogNavigate')}  ·  ↵ ${t('commandDialogJumpWindow')}  ·  Esc ${t('close')}`}
        </div>
      ) : compact ? (
        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span>↑ ↓ {t('commandDialogNavigate')}</span>
          <span>↵ {t('commandDialogOpen')}</span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className={cn('flex items-center gap-1.75', project && 'min-w-27.5')}>
            <Kbd keys={navigationKeys} size={project ? 'md' : undefined} />
            <span className={hintBaseline}>{t('commandDialogNavigate')}</span>
          </span>
          <span
            className={cn('flex items-center gap-1.75', project && 'min-w-24.25 [&>kbd]:w-13.25')}
          >
            <Kbd>Enter</Kbd>
            <span className={hintBaseline}>{t('commandDialogSelect')}</span>
          </span>
          {onBack && (
            <span
              className={cn('flex items-center gap-1.75', project && 'min-w-29.75 [&>kbd]:w-20.75')}
            >
              <Kbd>Backspace</Kbd>
              <span className={hintBaseline}>{backLabel ?? t('commandDialogBack')}</span>
            </span>
          )}
          <span className={cn('flex items-center gap-1.75', project && '[&>kbd]:w-9.5')}>
            <Kbd>Esc</Kbd>
            <span className={hintBaseline}>{t('close')}</span>
          </span>
        </div>
      )}
      {children && (
        <div className={cn('flex shrink-0 items-center gap-2', project && 'translate-y-px')}>
          {children}
        </div>
      )}
    </footer>
  );
});
