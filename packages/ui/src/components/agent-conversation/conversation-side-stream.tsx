import { memo, type ReactNode } from 'react';
import { ArrowLeft } from '../../icons';
import { Button } from '../button/button';

export interface ConversationSideStreamProps {
  readonly label: string;
  readonly title: string;
  readonly meta: string;
  readonly backLabel: string;
  readonly quote?: string;
  readonly onBack: () => void;
  readonly children: ReactNode;
}

/** A side conversation's navigation and quoted context; the caller owns its transcript. */
export const ConversationSideStream = memo(function ConversationSideStream({
  label,
  title,
  meta,
  backLabel,
  quote,
  onBack,
  children,
}: ConversationSideStreamProps) {
  return (
    <section
      data-slot="conversation-side-stream"
      aria-label={label}
      className="baton-conversation [&_[data-slot=conversation-markdown]]:translate-y-px flex min-w-0 flex-col gap-2 rounded-(--baton-radius-panel-compact) bg-background ring-shadow-divider"
    >
      <header className="flex h-9.5 min-w-0 shrink-0 items-center gap-2 px-3.5 ring-shadow-divider [&_button]:size-3.5 [&_button_svg]:size-3.5">
        <Button aria-label={backLabel} size="icon-xs" variant="ghost" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
        </Button>
        <h3 className="question-heading-baseline truncate text-label font-semibold">{title}</h3>
        <span className="ms-auto -translate-y-[0.1px] shrink-0 font-mono text-stream-timestamp text-faint-foreground">
          {meta}
        </span>
      </header>
      {quote && (
        <blockquote className="baton-scrollbar mx-3.5 mt-0.5 max-h-36 translate-y-[0.3px] overflow-auto whitespace-pre-wrap break-words px-2.75 text-stream-action/5 text-muted-foreground shadow-quote">
          {quote}
        </blockquote>
      )}
      {children}
    </section>
  );
});
