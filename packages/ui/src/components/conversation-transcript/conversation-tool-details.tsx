import { memo, type ReactNode } from 'react';
import { Settings, Terminal } from '../../icons';
import { CodeBlock } from '../code-block/code-block';
import { Collapsible } from '../collapsible/collapsible';

export interface ConversationToolDetailsProps {
  title: string;
  summary?: ReactNode;
  command?: string;
  output?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export const ConversationToolDetails = memo(function ConversationToolDetails({
  title,
  summary,
  command,
  output,
  open,
  onOpenChange,
}: ConversationToolDetailsProps) {
  const trimmedCommand = command?.trim() ?? '';
  const firstBreak = trimmedCommand.indexOf('\n');
  const preview =
    firstBreak < 0 ? trimmedCommand : `${trimmedCommand.slice(0, firstBreak).trimEnd()}…`;

  return (
    <Collapsible
      title={preview || title}
      triggerDescription={preview ? title : undefined}
      icon={preview ? <Terminal /> : <Settings />}
      summary={summary}
      appearance="log-entry"
      open={open}
      onOpenChange={onOpenChange}
    >
      <div className="grid min-w-0 gap-1.5">
        {command && preview && <CodeBlock code={command} title="命令" appearance="log" />}
        {output && <CodeBlock code={output} title="输出" appearance="log" />}
        {!preview && !output && <p className="text-muted-foreground">暂无输出</p>}
      </div>
    </Collapsible>
  );
});
