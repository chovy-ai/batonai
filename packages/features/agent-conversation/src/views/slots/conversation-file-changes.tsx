import { useService } from '@batonai/bedrock/di/react';
import type { SessionItemSlotProps } from '@batonai/session-base/views';
import { usePersistCallback } from '@batonai/ui';
import { ConversationFileChangeEntry, countDiffLines } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
export const ConversationFileChanges = observer(function ConversationFileChanges({
  sessionKey,
  itemId,
}: SessionItemSlotProps) {
  const id = sessionKey.slice('conversation:'.length);
  const service = useService(IAgentConversationService);
  const item = service.conversation(id)?.items.get(itemId);
  const open = usePersistCallback(() => {
    service.activateSideTab(id, { key: 'changes', kind: 'changes' });
    service.setSideOpen(id, true);
  });
  const loaded = service.resources(id)?.changes;
  const files = item?.data.changes?.map((edit) => {
    let diff = edit.diff;
    let stats = countDiffLines(diff);
    if (loaded) {
      for (const entry of loaded.values()) {
        if (entry.status === 'ready' && entry.value.path === edit.path && entry.value.diff) {
          diff ??= entry.value.diff;
          stats ??= countDiffLines(entry.value.diff);
          break;
        }
      }
    }
    return { ...edit, diff, stats };
  });
  return files ? (
    <ConversationFileChangeEntry
      files={files}
      incomplete={item?.data.changesIncomplete}
      onOpenFile={open}
    />
  ) : null;
});
