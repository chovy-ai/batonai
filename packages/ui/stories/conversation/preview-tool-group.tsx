import { ConversationToolGroup } from '@batonai/ui/components';
import { Terminal } from '@batonai/ui/icons';
import { memo } from 'react';
import type { ConversationPart } from './preview-conversation-types';
import { usePreviewDisclosure } from './preview-disclosure';
import { PreviewPart } from './preview-part';

type ToolPart = Extract<ConversationPart, { kind: 'tool' }>;

export const PreviewToolGroup = memo(function PreviewToolGroup({
  groupId,
  tools,
  pending,
  onDisclosureChange,
}: {
  groupId: string;
  tools: readonly ToolPart[];
  pending: boolean;
  onDisclosureChange: (open: boolean) => void;
}) {
  const [open, change] = usePreviewDisclosure(`tools:${groupId}`, onDisclosureChange);
  const commandsOnly = tools.every((tool) => tool.command?.trim());
  const running = tools.some(({ status }) => status === 'running');
  const label = commandsOnly ? (running ? '运行命令' : '运行了命令') : `${tools.length} 次工具调用`;
  return (
    <ConversationToolGroup
      label={label}
      icon={commandsOnly ? <Terminal /> : undefined}
      open={open}
      onOpenChange={change}
    >
      {tools.map((tool) => (
        <PreviewPart
          key={tool.id}
          part={tool}
          pending={pending}
          onDisclosureChange={onDisclosureChange}
        />
      ))}
    </ConversationToolGroup>
  );
});
