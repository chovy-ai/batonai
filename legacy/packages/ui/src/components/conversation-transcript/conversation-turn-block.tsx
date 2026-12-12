import { type CSSProperties, memo, type ReactNode, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { CircleAlert, Layers, RotateCcw } from '../../icons';
import { cn } from '../../lib/cn';
import { streamTextAdvance } from '../../lib/stream-text-advance';
import { Banner } from '../banner/banner';
import { Button } from '../button/button';
import { RunStatus } from '../run-status/run-status';
import { ConversationWorkDisclosure } from './conversation-work-disclosure';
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
  readonly streaming?: boolean;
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
  streaming = false,
  failure,
  footer,
  className,
}: ConversationTurnBlockProps) {
  const t = useTranslator(uiMessages);
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultWorkOpen);
  const isOpen = workOpen ?? uncontrolledOpen;
  const retryLabel =
    failure?.retryLabel ??
    (failure?.status === 'interrupted' ? t('conversationContinueGenerating') : t('retry'));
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
      style={
        {
          '--baton-turn-retry-width': `${Math.round(
            streamTextAdvance(retryLabel, 12.5, failure?.status === 'interrupted' ? 500 : 600) +
              (failure?.status === 'interrupted' ? 42 : 44),
          )}px`,
        } as CSSProperties
      }
      className={cn(
        '[&_[data-slot=banner]_button]:w-(--baton-turn-retry-width) [&_[data-slot=banner]_button]:justify-start [&_[data-slot=banner]_button]:gap-1.5',
        'baton-conversation grid min-w-0 gap-0 [&>*+*]:mt-2 [&>[data-slot=conversation-work-disclosure][aria-hidden=true]]:mt-0 [&_[data-slot=banner]_p]:font-medium [&_[data-slot=banner]]:min-h-11 [&_[data-slot=banner]]:pe-3 [&_[data-slot=banner]_button]:px-2.75 [&_[data-slot=banner]:not([data-variant=destructive])_button]:font-medium [&_[data-slot=banner][data-variant=destructive]]:py-2.5 [&_[data-slot=banner][data-variant=destructive]_button]:px-3 [&_[data-slot=banner][data-variant=destructive]_button]:gap-1.5 [&_[data-slot=banner-description]]:text-muted-foreground',
        className,
      )}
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
          <ConversationWorkDisclosure open={!workToggle || isOpen}>
            {work}
          </ConversationWorkDisclosure>
        </div>
      )}
      {children}
      {running && (
        <div
          role="status"
          data-slot="conversation-processing"
          className="flex h-5 items-center ps-0.5 [&_[data-slot=run-status]]:gap-1.75 [&_[data-slot=run-status]]:text-label [&_[data-slot=run-status]]:text-subtle-foreground [&_[data-slot=run-status-icon]]:text-muted-foreground [&_[data-slot=run-status-label]]:-translate-y-px [&_svg]:size-3.5"
        >
          <RunStatus status="running" />
        </div>
      )}
      {streaming && (
        <div
          role="status"
          data-slot="conversation-streaming"
          className="flex h-5 items-center gap-2.5 ps-1.25 text-label text-muted-foreground"
        >
          <span
            className="size-2 shrink-0 rounded-full bg-info-foreground motion-safe:animate-[pulse_var(--baton-duration-ambient)_var(--baton-ease-ambient)_infinite]"
            aria-hidden="true"
          />
          {t('conversationGeneratingReply')}
        </div>
      )}
      {footer}
      {failure && (
        <Banner
          appearance="conversation"
          icon={
            failure.status === 'interrupted' ? (
              <CircleAlert size={16} className="text-warning-foreground" />
            ) : undefined
          }
          description={failure.status === 'failed' ? t('conversationRetryFreshRun') : undefined}
          variant={failure.status === 'failed' ? 'destructive' : 'neutral'}
          title={`${failure.status === 'interrupted' ? t('runStatusInterrupted') : t('runStatusFailed')}${failure.errorMessage ? ` · ${failure.errorMessage}` : ''}`}
          action={
            failure.onRetry && (
              <Button size="xs" variant="outline" onClick={failure.onRetry}>
                <RotateCcw className="size-3.5" />
                <span className="-translate-y-[1.2px]">{retryLabel}</span>
              </Button>
            )
          }
        />
      )}
    </section>
  );
});
