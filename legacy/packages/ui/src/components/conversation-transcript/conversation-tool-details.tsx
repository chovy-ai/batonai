import { type CSSProperties, memo, type ReactNode, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { cn } from '../../lib/cn';
import { streamTextAdvance } from '../../lib/stream-text-advance';
import { Collapsible } from '../collapsible/collapsible';
import { ConversationCommandOutput } from './conversation-command-output';
import { ConversationMarkdown } from './conversation-markdown';
import { ConversationToolResult } from './conversation-tool-result';
import {
  commandPreview,
  thoughtPreview,
  toolStateClass,
  toolStateIcon,
} from './conversation-tool-state';

export interface ConversationToolDetailsProps {
  title: string;
  titlePrefix?: ReactNode;
  detail?: ReactNode;
  anchorId?: string;
  monospaceTitle?: boolean;
  icon?: ReactNode;
  summary?: ReactNode;
  command?: string;
  /** Working directory label beside the command; absolute paths use their basename. */
  cwd?: string;
  output?: string;
  error?: string;
  children?: ReactNode;
  /** Completed command output excerpt, visible while details are collapsed. */
  outputPreview?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  appearance?: 'tool' | 'reasoning';
  status?: 'in_progress' | 'completed' | 'failed' | 'declined' | 'cancelled';
  exitCode?: number;
  input?: string;
  resultFooter?: string;
}

function renderToolBody(
  reasoning: boolean,
  compactReasoning: boolean,
  failed: boolean,
  command: string | undefined,
  output: string | undefined,
  input: string | undefined,
  exitCode: number | undefined,
  resultFooter: string | undefined,
  hasAdditionalContent: boolean,
) {
  if (reasoning) {
    return (
      <div
        className={
          compactReasoning
            ? 'line-clamp-2 pt-0.5 text-muted-foreground [&_p]:whitespace-pre-line [&_[data-slot=conversation-markdown]]:translate-y-[2.4px] [&_[data-slot=conversation-markdown]]:text-stream-label [&_[data-slot=conversation-markdown]]:leading-5.5'
            : 'pt-1.5 pb-0.5 text-muted-foreground'
        }
      >
        <ConversationMarkdown text={output ?? ''} appearance="compact" />
      </div>
    );
  }
  if (command) {
    return (
      <ConversationCommandOutput
        command={command}
        output={output}
        exitCode={exitCode}
        failed={failed}
      />
    );
  }
  if (hasAdditionalContent && !output && !input && !resultFooter) {
    return null;
  }
  return (
    <div className="pt-1">
      <ConversationToolResult input={input} output={output} footer={resultFooter} />
    </div>
  );
}

export const ConversationToolDetails = memo(function ConversationToolDetails({
  title,
  titlePrefix,
  detail,
  anchorId,
  monospaceTitle,
  icon,
  summary,
  command,
  cwd,
  output,
  error,
  children,
  outputPreview,
  open,
  onOpenChange,
  appearance = 'tool',
  status,
  exitCode,
  input,
  resultFooter,
}: ConversationToolDetailsProps) {
  const [expanded, setExpanded] = useState<boolean>();
  const reasoning = appearance === 'reasoning';
  const running = status === 'in_progress';
  const failed = status === 'failed' || (exitCode !== undefined && exitCode !== 0);
  const preference = open ?? expanded;
  const isOpen = preference ?? (failed || (reasoning && running));
  const changeOpen = usePersistCallback((next: boolean) => {
    if (open === undefined) {
      setExpanded(next);
    }
    onOpenChange?.(next);
  });
  const preview = commandPreview(command);

  return (
    <div
      data-slot="conversation-tool-details"
      data-status={status}
      style={{ '--tool-title-width': `${streamTextAdvance(title)}px` } as CSSProperties}
      className={cn(
        toolStateClass(reasoning, running, failed, status, Boolean(command)),
        command &&
          '[&_[data-slot=collapsible-content]>div>div]:pt-0.5 [&_[data-slot=collapsible-title]]:shrink',
        !command && monospaceTitle && '[&_[data-slot=collapsible-title]]:text-stream-action',
        !command &&
          !reasoning &&
          !monospaceTitle &&
          detail &&
          '[&_[data-slot=collapsible-title]]:min-w-(--tool-title-width) [&_[data-slot=collapsible-subtitle]:has([data-slot=conversation-tool-query])]:ml-0',
      )}
    >
      <Collapsible
        anchorId={anchorId}
        title={preview || title}
        titlePrefix={titlePrefix}
        subtitle={
          cwd ? (
            <code className="inline-block max-w-full truncate -translate-y-[0.5px] rounded-sm bg-muted px-1.75 align-middle font-mono text-stream-timestamp font-normal leading-5">
              {cwd.startsWith('/') ? cwd.split('/').filter(Boolean).at(-1) : cwd}
            </code>
          ) : (
            thoughtPreview(detail, reasoning && !isOpen && Boolean(output))
          )
        }
        monospaceTitle={monospaceTitle}
        triggerDescription={preview ? title : undefined}
        icon={toolStateIcon(status, icon, Boolean(preview))}
        summary={summary}
        appearance="log-entry"
        open={isOpen}
        onOpenChange={changeOpen}
      >
        {error && (
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere] text-destructive">{error}</p>
        )}
        {children}
        {renderToolBody(
          reasoning,
          running && preference === undefined,
          failed,
          command,
          output,
          input,
          exitCode,
          resultFooter,
          Boolean(children),
        )}
      </Collapsible>
      {!isOpen && running && command && output && (
        <div data-slot="conversation-command-preview" className="mt-0.5 ps-5.5">
          <ConversationCommandOutput command={command} output={output} preview />
        </div>
      )}
      {!isOpen && !status && outputPreview && (
        <p className="truncate ps-5.5 font-mono text-micro leading-4 text-success-foreground">
          {outputPreview}
        </p>
      )}
    </div>
  );
});
