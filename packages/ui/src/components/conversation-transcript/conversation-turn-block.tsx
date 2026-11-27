import { memo, type ReactNode, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CircleAlert, Layers, RotateCcw } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { RunStatus } from '../run-status/run-status';
import {
  ConversationWorkToggle,
  type ConversationWorkToggleProps,
} from './conversation-work-toggle';

export interface ConversationTurnFailure {
  readonly status: 'failed' | 'interrupted';
  readonly errorMessage?: string;
  readonly retryLabel?: string;
  readonly onRetry?: () => void;
}

export interface ConversationTurnBlockProps {
  /** Accessible label for the turn section. */
  readonly label?: string;
  /** Optional header content rendered above collapsible work (for example, user prompt or run meta). */
  readonly header?: ReactNode;
  /** Optional collapsible work toggle props; when provided, renders ConversationWorkToggle. */
  readonly workToggle?: Omit<ConversationWorkToggleProps, 'open' | 'onOpenChange'>;
  /** Controlled open state for work section. */
  readonly workOpen?: boolean;
  /** Default open state when uncontrolled. */
  readonly defaultWorkOpen?: boolean;
  readonly onWorkOpenChange?: (open: boolean) => void;
  /** Collapsible work content (tool calls, reasoning, intermediate steps). */
  readonly work?: ReactNode;
  /** Primary turn content (final reply or custom ordered rows). */
  readonly children?: ReactNode;
  /** Displays an active running indicator at the end of the turn. */
  readonly running?: boolean;
  /** Optional failure or interruption footer with retry action. */
  readonly failure?: ConversationTurnFailure;
  /** Optional extra footer actions below the turn. */
  readonly footer?: ReactNode;
  readonly className?: string;
}

export const ConversationTurnBlock = memo(function ConversationTurnBlock({
  label,
  header,
  workToggle,
  workOpen,
  defaultWorkOpen = false,
  onWorkOpenChange,
  work,
  children,
  running = false,
  failure,
  footer,
  className,
}: ConversationTurnBlockProps) {
  const t = useTranslator(uiMessages);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultWorkOpen);
  const isOpen = workOpen ?? uncontrolledOpen;
  const handleWorkOpenChange = usePersistCallback((next: boolean) => {
    if (workOpen === undefined) {
      setUncontrolledOpen(next);
    }
    onWorkOpenChange?.(next);
  });

  return (
    <section
      data-slot="conversation-turn-block"
      aria-label={label ?? t('conversationTurnRegion')}
      className={cn('grid min-w-0 gap-4', className)}
    >
      {header}
      {(workToggle || work) && (
        <div className="grid min-w-0" data-slot="conversation-work">
          {workToggle && (
            <ConversationWorkToggle
              icon={<Layers aria-hidden="true" />}
              {...workToggle}
              open={isOpen}
              onOpenChange={handleWorkOpenChange}
            />
          )}
          {(!workToggle || isOpen) && work}
        </div>
      )}
      {children}
      {running && (
        <div role="status">
          <RunStatus status="running" />
        </div>
      )}
      {footer}
      {failure && (
        <div className="flex flex-wrap items-center gap-2 text-caption text-destructive">
          <CircleAlert size={13} aria-hidden="true" className="shrink-0" />
          <span className="min-w-0 wrap-anywhere">
            {failure.status === 'interrupted' ? t('runStatusInterrupted') : t('runStatusFailed')}
            {failure.errorMessage ? ` · ${failure.errorMessage}` : ''}
          </span>
          {failure.onRetry && (
            <span className="ms-auto inline-flex [&>button]:px-1.5">
              <Button size="xs" variant="ghost" onClick={failure.onRetry}>
                <RotateCcw size={12} aria-hidden="true" />
                {failure.retryLabel ??
                  (failure.status === 'interrupted'
                    ? t('conversationContinueGenerating')
                    : t('retry'))}
              </Button>
            </span>
          )}
        </div>
      )}
    </section>
  );
});
