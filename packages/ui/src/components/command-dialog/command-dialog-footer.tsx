import { memo, type ReactNode } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { cn } from '../../lib/cn';
import { Kbd } from '../kbd/kbd';

const navigationKeys = ['ArrowUp', 'ArrowDown'] as const;

export const CommandDialogFooter = memo(function CommandDialogFooter({
  compact,
  conversation,
  subtle,
  onBack,
  backLabel,
  children,
}: {
  compact: boolean;
  conversation?: boolean;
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
        compact
          ? 'min-h-8.5 px-3.5 py-0.5 text-[10.5px] [&_button]:text-[10.5px]'
          : 'min-h-10 py-2 pr-4.5 pl-4 text-meta',
        subtle && 'bg-command-footer',
      )}
    >
      {conversation ? (
        <div className="flex items-center gap-1.5 font-mono text-stream-badge">
          <span>↑↓ {t('commandDialogNavigate')}</span>
          <span>·</span>
          <span>↵ {t('commandDialogJumpWindow')}</span>
          <span>·</span>
          <span>Esc {t('close')}</span>
        </div>
      ) : compact ? (
        <div className="flex items-center gap-2 font-mono text-[10px]">
          <span>↑ ↓ {t('commandDialogNavigate')}</span>
          <span>↵ {t('commandDialogOpen')}</span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="flex items-center gap-1.75">
            <Kbd keys={navigationKeys} /> {t('commandDialogNavigate')}
          </span>
          <span className="flex items-center gap-1.75">
            <Kbd>Enter</Kbd> {t('commandDialogSelect')}
          </span>
          {onBack && (
            <span className="flex items-center gap-1.75">
              <Kbd>Backspace</Kbd> {backLabel ?? t('commandDialogBack')}
            </span>
          )}
          <span className="flex items-center gap-1.75">
            <Kbd>Esc</Kbd> {t('close')}
          </span>
        </div>
      )}
      {children && <div className="flex shrink-0 items-center gap-2">{children}</div>}
    </footer>
  );
});
