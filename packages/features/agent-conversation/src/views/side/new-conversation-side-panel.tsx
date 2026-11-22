import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Banner, Button, EmptyState } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';

interface Props {
  readonly draftKey: string;
  readonly blocked: boolean;
}

export const NewConversationSidePanel = observer(function NewConversationSidePanel({
  draftKey,
  blocked,
}: Props) {
  const service = useService(IAgentConversationService);
  const draft = service.draft(draftKey);
  const start = usePersistCallback(() => service.createSideFromDraft(draftKey));
  if (!draft) {
    return null;
  }
  return (
    <section className="grid gap-3" aria-label="旁支入口">
      <EmptyState title="在旁支中开始独立对话" />
      {draft.error && (
        <Banner
          variant="warning"
          title={draft.sidePending ? '旁支创建待确认' : '无法创建旁支'}
          description={draft.error.message}
        />
      )}
      <Button
        size="sm"
        variant="outline"
        disabled={draft.creating || (!draft.sidePending && (blocked || draft.uncertain))}
        onClick={start}
      >
        {draft.sidePending ? '核对并新建旁支' : '新建旁支'}
      </Button>
    </section>
  );
});
