import { memo, type ReactNode, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Collapsible } from '../collapsible/collapsible';
import { ConversationCommandOutput } from './conversation-command-output';
import { ConversationMarkdown } from './conversation-markdown';
import { ConversationToolResult } from './conversation-tool-result';
import { thoughtPreview, toolStateClass, toolStateIcon } from './conversation-tool-state';

export interface ConversationToolDetailsProps {
  title: string;
  titlePrefix?: ReactNode;
  detail?: ReactNode;
  monospaceTitle?: boolean;
  icon?: ReactNode;
  summary?: ReactNode;
  command?: string;
  output?: string;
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
  running: boolean,
  failed: boolean,
  command: string | undefined,
  output: string | undefined,
  input: string | undefined,
  exitCode: number | undefined,
  resultFooter: string | undefined,
) {
  if (reasoning) {
    return (
      <div
        className={
          running
            ? 'line-clamp-2 pt-0.5 text-muted-foreground [&_[data-slot=conversation-markdown]]:text-stream-label [&_[data-slot=conversation-markdown]]:leading-5'
            : 'py-2 text-muted-foreground'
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
  return <ConversationToolResult input={input} output={output} footer={resultFooter} />;
}

export const ConversationToolDetails = memo(function ConversationToolDetails({
  title,
  titlePrefix,
  detail,
  monospaceTitle,
  icon,
  summary,
  command,
  output,
  outputPreview,
  open,
  onOpenChange,
  appearance = 'tool',
  status,
  exitCode,
  input,
  resultFooter,
}: ConversationToolDetailsProps) {
  const [expanded, setExpanded] = useState<{ status: typeof status; open: boolean }>();
  const reasoning = appearance === 'reasoning';
  const running = status === 'in_progress';
  const failed = status === 'failed' || (exitCode !== undefined && exitCode !== 0);
  const isOpen =
    open ??
    (expanded?.status === status ? expanded?.open : undefined) ??
    (failed || (reasoning && running));
  const changeOpen = usePersistCallback((next: boolean) => {
    setExpanded({ status, open: next });
    onOpenChange?.(next);
  });
  const trimmedCommand = command?.trim() ?? '';
  const firstBreak = trimmedCommand.indexOf('\n');
  const preview =
    firstBreak < 0 ? trimmedCommand : `${trimmedCommand.slice(0, firstBreak).trimEnd()}…`;

  return (
    <div
      data-slot="conversation-tool-details"
      data-status={status}
      className={toolStateClass(reasoning, running, failed, status)}
    >
      <Collapsible
        showIndicator={!running && status !== 'declined' && status !== 'cancelled'}
        title={preview || title}
        titlePrefix={titlePrefix}
        subtitle={thoughtPreview(detail, reasoning && !isOpen && Boolean(output))}
        monospaceTitle={monospaceTitle ?? Boolean(preview)}
        triggerDescription={preview ? title : undefined}
        icon={toolStateIcon(status, icon, Boolean(preview))}
        summary={summary}
        appearance="log-entry"
        open={isOpen}
        onOpenChange={changeOpen}
      >
        {renderToolBody(reasoning, running, failed, command, output, input, exitCode, resultFooter)}
      </Collapsible>
      {!isOpen && running && command && output && (
        <div data-slot="conversation-command-preview" className="-mt-px ps-7.75">
          <ConversationCommandOutput command={command} output={output} preview />
        </div>
      )}
      {!isOpen && !status && outputPreview && (
        <p className="truncate ps-7.75 font-mono text-micro leading-4 text-success-foreground">
          {outputPreview}
        </p>
      )}
    </div>
  );
});
