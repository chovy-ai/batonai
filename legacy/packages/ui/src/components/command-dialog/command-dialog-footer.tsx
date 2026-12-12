import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { Kbd } from '../kbd/kbd';

const navigationKeys = ['ArrowUp', 'ArrowDown'] as const;
const enterKeys = ['Enter'] as const;

function footerDensityStyle(palette: boolean, compact: boolean): string {
  if (palette) {
    return 'h-10 min-h-10 py-0 pr-4 pl-3.5 text-meta [&_button]:px-0 [&_button]:text-meta [&_button]:font-normal [&_button]:text-accent-subtle';
  }
  if (compact) {
    return 'min-h-8.5 px-3.5 py-0.5 text-[10.5px] [&_button]:text-[10.5px]';
  }
  return 'min-h-10 py-2 pr-4.5 pl-4 text-meta';
}

function renderFooterHints({
  conversation,
  palette,
  compact,
  project,
  onBack,
  backLabel,
  t,
}: {
  conversation?: boolean;
  palette?: boolean;
  compact: boolean;
  project?: boolean;
  onBack?: () => void;
  backLabel?: string;
  t: (typeof uiMessages)['t'];
}): ReactNode {
  if (conversation) {
    return (
      <div className="whitespace-nowrap font-mono text-stream-timestamp text-faint-foreground">
        {`↑↓ ${t('commandDialogNavigate')}  ·  ↵ ${t('commandDialogJumpWindow')}  ·  Esc ${t('close')}`}
      </div>
    );
  }
  if (palette) {
    return (
      <div className="flex items-center gap-4.5 font-sans text-meta text-muted-foreground">
        <span className="inline-flex min-w-23 items-center gap-2">
          <Kbd keys={navigationKeys} size="palette" />
          <span>{t('commandDialogNavigate')}</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <Kbd keys={enterKeys} size="palette" />
          <span>{t('commandDialogOpen')}</span>
        </span>
      </div>
    );
  }
  if (compact) {
    return (
      <div className="flex items-center gap-2 font-mono text-[10px]">
        <span>↑ ↓ {t('commandDialogNavigate')}</span>
        <span>↵ {t('commandDialogOpen')}</span>
      </div>
    );
  }
  const hintBaseline = project ? 'translate-y-px' : undefined;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className={cn('flex items-center gap-1.75', project && 'min-w-27.5')}>
        <Kbd keys={navigationKeys} size={project ? 'md' : undefined} />
        <span className={hintBaseline}>{t('commandDialogNavigate')}</span>
      </span>
      <span className={cn('flex items-center gap-1.75', project && 'min-w-24.25 [&>kbd]:w-13.25')}>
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
  );
}

export const CommandDialogFooter = memo(function CommandDialogFooter({
  compact,
  palette,
  conversation,
  project,
  subtle,
  onBack,
  backLabel,
  children,
}: {
  compact: boolean;
  palette?: boolean;
  conversation?: boolean;
  project?: boolean;
  subtle: boolean;
  onBack?: () => void;
  backLabel?: string;
  children?: ReactNode;
}) {
  const t = useTranslator(uiMessages);
  return (
    <footer
      className={cn(
        'relative flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-muted-foreground before:absolute before:inset-x-0 before:top-0 before:h-px before:ring-shadow-divider',
        footerDensityStyle(Boolean(palette), compact),
        subtle && 'bg-command-footer',
        conversation && 'h-11 min-h-11 py-0',
        project &&
          'h-11 min-h-11 py-0 text-caption [&_kbd]:h-6 [&_kbd]:min-w-6 [&_kbd:not(:has(kbd))]:rounded-(--baton-radius-thumbnail) [&_kbd:not(:has(kbd))]:px-2 [&_kbd:not(:has(kbd))]:font-sans [&_kbd:not(:has(kbd))]:text-caption [&_kbd>kbd]:px-0 [&_kbd:has(kbd)]:gap-1 [&_kbd_svg]:size-3 [&>div:first-child>span]:gap-2',
      )}
    >
      {renderFooterHints({ conversation, palette, compact, project, onBack, backLabel, t })}
      {children && (
        <div className={cn('flex shrink-0 items-center gap-2', project && 'translate-y-px')}>
          {children}
        </div>
      )}
    </footer>
  );
});
