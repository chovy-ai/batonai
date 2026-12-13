import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  ConversationSidebarGroup,
  type ConversationSidebarGroupProps,
  type ConversationSidebarRowLabels,
} from '@batonai/ui/components';
import { Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { IConversationListService } from '../conversation-list/conversation-list.interface';
import { conversationListMessages } from './conversation-list-i18n';
import { ConversationSidebarProjectGroups } from './conversation-sidebar-project-groups';
import { ConversationSidebarRows } from './conversation-sidebar-rows';

type DropZoneKind = NonNullable<ConversationSidebarGroupProps['dropZone']>;

export interface ConversationSidebarSectionsProps {
  readonly rowLabels: ConversationSidebarRowLabels;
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

export const ConversationSidebarSections = observer(function ConversationSidebarSections({
  rowLabels,
  minuteNow,
  secondNow,
  jumpIndexById,
  showJumpHints,
  renameRequestId,
  onRenameRequestHandled,
  onSelectConversation,
  onNewInProject,
  onRequestDelete,
}: ConversationSidebarSectionsProps) {
  const list = useService(IConversationListService);
  const t = useTranslator(conversationListMessages);
  const { model } = list;

  const handleToggleSection = usePersistCallback((id: string) => list.toggleSection(id));
  const handleShowMoreArchived = usePersistCallback(() => list.showMoreArchived());
  const handleClearFilter = usePersistCallback(() => list.clearProjectFilter());
  const handleAddProject = usePersistCallback(() => {
    void list.addProject();
  });
  const handleDropConversation = usePersistCallback(
    (conversationId: string, zone: DropZoneKind) => {
      const target = model.conversations.find((item) => item.conversationId === conversationId);
      if (zone === 'archived') {
        void list.archive(conversationId);
        return;
      }
      if (target?.archived) {
        void list.restore(conversationId);
      }
      if (zone === 'pinned') {
        void list.pin(conversationId, true);
      } else if (target?.pinned) {
        void list.pin(conversationId, false);
      }
    },
  );

  const sharedRowProps = {
    rowLabels,
    minuteNow,
    secondNow,
    jumpIndexById,
    showJumpHints,
    renameRequestId,
    onRenameRequestHandled,
    onSelectConversation,
    onRequestDelete,
  };

  const hasActiveRows =
    model.drafts.length > 0 ||
    model.pinnedConversations.length > 0 ||
    model.projectGroups.some((group) => group.totalCount > 0);
  const hasProjectFilter = model.selectedProjectIds.length > 0;
  const hasNoProjects = model.visibleProjects.length === 0;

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
        <ConversationSidebarRows items={model.pinnedConversations} {...sharedRowProps} />
      </ConversationSidebarGroup>

      {model.projectGroups.length > 0 ? (
        <ConversationSidebarProjectGroups
          {...sharedRowProps}
          onNewInProject={onNewInProject}
          onDropConversation={handleDropConversation}
        />
      ) : (
        <ConversationSidebarGroup
          id="active-empty"
          label={t('activeSection')}
          count={0}
          expanded={false}
          dropZone="active"
          dropBoundaryLabel={t('activeSection')}
          dropActionBadgeLabel={t('dropActiveAction')}
          hideWhenEmpty
          onToggle={handleToggleSection}
          onDropConversation={handleDropConversation}
        >
          {null}
        </ConversationSidebarGroup>
      )}

      {!hasActiveRows ? (
        <div className="flex flex-col items-center gap-2 px-2 py-6 text-center text-xs text-sidebar-muted-foreground">
          {hasNoProjects ? (
            <>
              <span>{t('noProjectsYet')}</span>
              <Button
                variant="ghost-muted"
                size="xs"
                onClick={handleAddProject}
                className="h-auto rounded-md border-sidebar-border px-2.5 py-1 text-2xs sm:h-auto sm:text-2xs text-sidebar-muted-foreground [:hover,[data-pressed]]:bg-sidebar-row-hover [:hover,[data-pressed]]:text-sidebar-foreground"
              >
                <Plus className="size-3" aria-hidden />
                {t('addProject')}
              </Button>
            </>
          ) : hasProjectFilter ? (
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

      <ConversationSidebarGroup
        id="archived"
        variant="shelf"
        label={t('archivedSection')}
        count={model.archivedConversations.length}
        expanded={model.expandedSections.archived ?? false}
        hiddenCount={model.archivedHiddenCount}
        showMoreLabel={t('showMoreArchived', {
          count: Math.min(25, model.archivedHiddenCount),
        })}
        dropZone="archived"
        dropBoundaryLabel={t('archivedSection')}
        dropActionBadgeLabel={t('dropArchiveAction')}
        hideWhenEmpty
        onToggle={handleToggleSection}
        onShowMore={handleShowMoreArchived}
        onDropConversation={handleDropConversation}
        className="mt-auto pt-2"
      >
        <ConversationSidebarRows items={model.visibleArchivedConversations} {...sharedRowProps} />
      </ConversationSidebarGroup>
    </>
  );
});
