import {
  ConversationMarkdown,
  ConversationMessage,
  ConversationMessageActions,
  ConversationToolDetails,
  ConversationToolGroup,
  RunStatus,
  type RunStatusValue,
} from '@batonai/ui/components';
import { useState } from 'react';

const reply = '已检查工作区，正在构建桌面客户端。';
const statuses = [
  'queued',
  'running',
  'pending',
  'completed',
  'failed',
  'interrupted',
] as const satisfies readonly RunStatusValue[];

export function FeedbackRunExample() {
  const [timestamp] = useState(() => new Date());
  const [toolsOpen, setToolsOpen] = useState(true);

  return (
    <div className="catalog-panel-flow grid min-w-0 gap-3 @min-[42rem]:grid-cols-2">
      <div className="min-w-0">
        <ConversationMessage
          label="智能体回复"
          footer={<ConversationMessageActions timestamp={timestamp} copyText={reply} />}
        >
          <ConversationMarkdown text={reply} />
        </ConversationMessage>
        <ConversationToolGroup label="构建活动" open={toolsOpen} onOpenChange={setToolsOpen}>
          <ConversationToolDetails
            title="检查工作区"
            command="git status --short"
            output=" M apps/desktop/package.json"
          />
          <ConversationToolDetails
            title="构建桌面客户端"
            command="pnpm --filter @batonai/desktop build"
            output="vite building for production…"
            summary={<RunStatus status="running" />}
          />
        </ConversationToolGroup>
      </div>
      <ul
        aria-label="智能体运行状态"
        className="grid grid-cols-2 content-start gap-x-3 border-t border-(--baton-border-divider) pt-1 @min-[42rem]:border-s @min-[42rem]:border-t-0 @min-[42rem]:ps-3 @min-[42rem]:pt-0"
      >
        {statuses.map((status) => (
          <li
            key={status}
            className="flex items-center border-b border-(--baton-border-divider) py-2"
          >
            <RunStatus status={status} />
          </li>
        ))}
      </ul>
    </div>
  );
}
