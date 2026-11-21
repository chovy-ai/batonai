import { ConversationToolGroup } from '@batonai/ui/components';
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
  return (
    <ConversationToolGroup label={`${tools.length} 次工具调用`} open={open} onOpenChange={change}>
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
