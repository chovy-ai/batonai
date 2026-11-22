import { memo, type ReactNode } from 'react';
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
  return (
    <Collapsible
      title={title}
      summary={summary}
      appearance="inline"
      open={open}
      onOpenChange={onOpenChange}
    >
      <div className="grid min-w-0 gap-2">
        {command && <CodeBlock code={command} title="命令" />}
        {output && <CodeBlock code={output} title="输出" />}
        {!command && !output && <p className="text-muted-foreground">暂无输出</p>}
      </div>
    </Collapsible>
  );
});
