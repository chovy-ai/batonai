import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { Collapsible, RunStatusIcon } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import {
  type ConversationSection,
  IAgentConversationService,
} from '../../agent-conversation/agent-conversation.interface';
import { ConversationListGroup } from './conversation-list-group';
import { ConversationListRow } from './conversation-list-row';

const titles: Record<ConversationSection['kind'], string> = {
  completed: '已完成',
  working: '进行中',
  archived: '归档',
};

interface ConversationListSectionProps {
  readonly section: ConversationSection;
  readonly tabScope: object;
  readonly selectedId?: string;
  readonly onOpen: (id: string) => void;
  readonly onOpenInTab: (id: string) => void;
  readonly onNewConversation: (directory?: string) => void;
}

export const ConversationListSection = observer(function ConversationListSection({
  section,
  tabScope,
  selectedId,
  onOpen,
  onOpenInTab,
  onNewConversation,
}: ConversationListSectionProps) {
  const service = useService(IAgentConversationService);
  const { kind, groups, hasPendingInteraction } = section;
  const expanded =
    service.list.sectionExpansion[kind] ?? (kind === 'completed' || hasPendingInteraction);
  const toggle = usePersistCallback((open: boolean) => service.setSectionExpanded(kind, open));
  const count = groups.reduce((total, { conversationIds }) => total + conversationIds.length, 0);
  const selected =
    selectedId && groups.some(({ conversationIds }) => conversationIds.includes(selectedId));
  const archived = kind === 'archived';

  return (
    <section className="min-w-0">
      <Collapsible
        title={titles[kind]}
        summary={
          <span className="flex shrink-0 items-center gap-1 text-caption text-muted-foreground tabular-nums">
            {!expanded && hasPendingInteraction && <RunStatusIcon status="pending" />}
            {count}
          </span>
        }
        appearance="plain"
        disabled={!groups.length}
        open={expanded}
        onOpenChange={toggle}
      >
        <div className="grid min-w-0 gap-0.5">
          {groups.map(({ project, conversationIds }) => (
            <ConversationListGroup
              key={project.id}
              groupKey={`${kind}:${project.id}`}
              project={project}
              ids={conversationIds}
              tabScope={tabScope}
              selectedId={selectedId}
              onOpen={onOpen}
              onOpenInTab={onOpenInTab}
              onNewConversation={archived ? undefined : onNewConversation}
              canHide={!archived}
            />
          ))}
        </div>
      </Collapsible>
      {!expanded && selected && selectedId && (
        <ConversationListRow
          conversationId={selectedId}
          selected
          onOpen={onOpen}
          onOpenInTab={onOpenInTab}
        />
      )}
    </section>
  );
});
