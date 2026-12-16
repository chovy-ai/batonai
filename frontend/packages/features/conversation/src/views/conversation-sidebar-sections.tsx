import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  ConversationSidebarGroup,
  type ConversationSidebarGroupProps,
  type ConversationSidebarRowLabels,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IConversationService } from '../conversation';
import { conversationListMessages } from './conversation-list-i18n';
import { ConversationSidebarProjectGroups } from './conversation-sidebar-project-groups';
import { ConversationSidebarRows } from './conversation-sidebar-rows';

type DropZoneKind = NonNullable<ConversationSidebarGroupProps['dropZone']>;

export interface ConversationSidebarSectionsProps {
  readonly rowLabels: ConversationSidebarRowLabels;
  readonly environmentLabel?: string;
  readonly groupByProject?: boolean;
  readonly minuteNow: number;
  readonly secondNow: number;
  readonly jumpIndexById: ReadonlyMap<string, number>;
  readonly showJumpHints: boolean;
  readonly renameRequestId?: string;
  readonly onRenameRequestHandled?: () => void;
  readonly onSelectConversation: (conversationId: string) => void;
  readonly onNewInProject: (sectionId: string) => void;
  readonly onRequestDelete: (conversationId: string) => void;
}

export const ConversationSidebarSections = observer(function ConversationSidebarSections(
  props: ConversationSidebarSectionsProps,
) {
  const { groupByProject = false } = props;
  const list = useService(IConversationService).list;
  const t = useTranslator(conversationListMessages);
  const { model } = list;

  const handleToggleSection = usePersistCallback((id: string) => list.toggleSection(id));
  const handleShowMoreRecent = usePersistCallback(() => void list.showMoreRecent());
  const handleShowMoreArchived = usePersistCallback(() => void list.showMoreArchived());
  const handleClearFilter = usePersistCallback(() => list.clearProjectFilter());
  const handleDropConversation = usePersistCallback((id: string, zone: DropZoneKind) => {
    const target = model.conversations.find((item) => item.conversationId === id);
    if (zone === 'archived') {
      void list.archive(id);
      return;
    }
    if (target?.archived) {
      void list.restore(id);
    }
    if (zone === 'pinned') {
      void list.pin(id, true);
    } else if (target?.pinned) {
      void list.pin(id, false);
    }
  });

  const sharedRowProps = {
    rowLabels: props.rowLabels,
    environmentLabel: props.environmentLabel,
    minuteNow: props.minuteNow,
    secondNow: props.secondNow,
    jumpIndexById: props.jumpIndexById,
    showJumpHints: props.showJumpHints,
    renameRequestId: props.renameRequestId,
    onRenameRequestHandled: props.onRenameRequestHandled,
    onSelectConversation: props.onSelectConversation,
    onRequestDelete: props.onRequestDelete,
  };

  const useProjectFolders =
    groupByProject && model.visibleProjects.length > 0 && model.projectGroups.length > 0;
  const workingItems = model.recentConversations.filter(
    (item) => list.statusOf(item) === 'running',
  );
  const activeItems = model.recentConversations.filter((item) => list.statusOf(item) !== 'running');
  const hasActiveRows =
    model.drafts.length > 0 ||
    model.pinnedConversations.length > 0 ||
    (useProjectFolders
      ? model.projectGroups.some((group) => group.totalCount > 0)
      : model.recentConversations.length > 0);
  const archivedMargin = useProjectFolders || workingItems.length === 0 ? 'mt-auto pt-2' : 'pt-1';

  return (
    <>
      <ConversationSidebarGroup
        id="pinned"
        variant="shelf"
        label={t('pinnedSection')}
        count={model.pinnedConversations.length}
        expanded={model.expandedSections.pinned ?? true}
        dropZone="pinned"
        dropBoundaryLabel={t('pinnedSection')}
        dropActionBadgeLabel={t('dropPinAction')}
        hideWhenEmpty
        onToggle={handleToggleSection}
        onDropConversation={handleDropConversation}
      >
        <ConversationSidebarRows
          items={model.pinnedConversations}
          variant="card"
          {...sharedRowProps}
        />
      </ConversationSidebarGroup>

      {useProjectFolders ? (
        <ConversationSidebarProjectGroups
          {...sharedRowProps}
          onNewInProject={props.onNewInProject}
          onDropConversation={handleDropConversation}
        />
      ) : (
        <ConversationSidebarGroup
          id="active"
          variant="plain"
          label={t('activeSection')}
          count={activeItems.length}
          expanded={true}
          hiddenCount={model.hasMoreRecent ? 1 : 0}
          showMoreLabel={t('showMore', { count: 25 })}
          dropZone="active"
          dropBoundaryLabel={t('activeSection')}
          dropActionBadgeLabel={t('dropActiveAction')}
          hideWhenEmpty
          onToggle={handleToggleSection}
          onShowMore={model.hasMoreRecent ? handleShowMoreRecent : undefined}
          onDropConversation={handleDropConversation}
        >
          <ConversationSidebarRows items={activeItems} variant="card" {...sharedRowProps} />
        </ConversationSidebarGroup>
      )}

      {!hasActiveRows ? (
        <div className="flex flex-col items-center gap-2 px-2 py-6 text-center text-xs text-sidebar-muted-foreground">
          {model.selectedProjectIds.length > 0 ? (
            <>
              <span>{t('emptyFiltered')}</span>
              <Button
                variant="ghost-muted"
                size="xs"
                onClick={handleClearFilter}
                className="h-auto rounded-md border-sidebar-border px-2.5 py-1 text-2xs sm:h-auto sm:text-2xs text-sidebar-muted-foreground [:hover,[data-pressed]]:bg-sidebar-row-hover [:hover,[data-pressed]]:text-sidebar-foreground"
              >
                {t('showAllProjects')}
              </Button>
            </>
          ) : (
            <span>{t('empty')}</span>
          )}
        </div>
      ) : null}

      {!useProjectFolders ? (
        <ConversationSidebarGroup
          id="working"
          variant="shelf"
          label={t('runningSection')}
          count={workingItems.length}
          expanded={model.expandedSections.working ?? true}
          hideWhenEmpty
          onToggle={handleToggleSection}
          className="mt-auto pt-2"
        >
          <ConversationSidebarRows items={workingItems} variant="card" {...sharedRowProps} />
        </ConversationSidebarGroup>
      ) : null}

      <ConversationSidebarGroup
        id="archived"
        variant="shelf"
        label={t('archivedSection')}
        count={model.archivedConversations.length}
        expanded={model.expandedSections.archived ?? false}
        hiddenCount={model.hasMoreArchived ? Math.max(1, model.archivedHiddenCount) : 0}
        showMoreLabel={t('showMoreArchived', {
          count: Math.min(25, Math.max(1, model.archivedHiddenCount || 25)),
        })}
        dropZone="archived"
        dropBoundaryLabel={t('archivedSection')}
        dropActionBadgeLabel={t('dropArchiveAction')}
        hideWhenEmpty
        onToggle={handleToggleSection}
        onShowMore={handleShowMoreArchived}
        onDropConversation={handleDropConversation}
        className={archivedMargin}
      >
        <ConversationSidebarRows
          items={model.visibleArchivedConversations}
          variant="slim"
          {...sharedRowProps}
        />
      </ConversationSidebarGroup>
    </>
  );
});
