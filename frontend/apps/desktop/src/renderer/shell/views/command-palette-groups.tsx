import { formatRelativeTime } from '@batonai/ui/format';
import { Brain, MessageSquare } from '@batonai/ui/icons';
import {
  type BuildCommandPaletteGroupsInput,
  buildActionItems,
  buildCurrentItems,
  type PaletteGroup,
  type PaletteItem,
} from './command-palette-actions';

export type { BuildCommandPaletteGroupsInput } from './command-palette-actions';

export function buildCommandPaletteGroups(input: BuildCommandPaletteGroupsInput): {
  readonly groups: readonly PaletteGroup[];
  readonly searchGroups: readonly PaletteGroup[];
} {
  const { list, navigate, activeConversationId, t } = input;
  const projectById = new Map(list.model.projects.map((project) => [project.id, project]));
  const activeProjectId = activeConversationId
    ? list.model.conversations.find((item) => item.conversationId === activeConversationId)
        ?.projectId
    : undefined;
  const newInProjects: PaletteItem[] = list.model.visibleProjects.map((project) => ({
    id: `new-in:${project.id}`,
    kind: 'action',
    title: project.title,
    subtitle: project.id === activeProjectId ? t('commandCurrentProject') : undefined,
    description: project.path,
    projectIconDataUrl: project.iconDataUrl ?? '',
    onSelect: () => void navigate(`/draft/${list.createDraft(project.id).draftId}`),
  }));
  const actionItems: PaletteItem[] = [
    ...buildActionItems(input, newInProjects),
    {
      id: 'action:memory',
      kind: 'action',
      title: t('commandOpenMemory'),
      searchTerms: ['memory', 'dreaming', 'notes'],
      icon: <Brain className="size-4" />,
      onSelect: () => void navigate('/memory'),
    },
  ];
  const currentItems = buildCurrentItems(input);
  const allConvs: PaletteItem[] = list.model.conversations
    .filter((item) => !item.parentSessionId)
    .map((conv) => {
      const project = conv.projectId ? projectById.get(conv.projectId) : undefined;
      const timestampSource = conv.lastTurnSentAt ?? conv.updatedAt;
      const timestamp = timestampSource ? formatRelativeTime(timestampSource) : undefined;
      return {
        id: `conv:${conv.conversationId}`,
        kind: 'conversation',
        title: conv.title.trim() || t('untitledConversation'),
        subtitle: project?.title,
        description: project ? undefined : conv.cwd,
        timestamp,
        searchTerms: [conv.lastMessagePreview, conv.cwd, project?.title ?? ''].filter(Boolean),
        archived: conv.archived,
        archivedLabel: t('commandArchivedBadge'),
        icon: project ? undefined : <MessageSquare className="size-4" />,
        projectIconDataUrl: project ? (project.iconDataUrl ?? '') : undefined,
        onSelect: () => {
          list.setActiveSelection({ conversationId: conv.conversationId });
          void list.markCompletionRead(conv.conversationId);
          void navigate(`/c/${conv.conversationId}`);
        },
      };
    });
  const recentConvs = allConvs.filter((item) => !item.archived).slice(0, 12);
  const projectItems: PaletteItem[] = list.model.visibleProjects.map((project) => ({
    id: `project:${project.id}`,
    kind: 'project',
    title: project.title,
    description: project.path,
    projectIconDataUrl: project.iconDataUrl ?? '',
    onSelect: () => list.selectProjectFilter(project.id, false),
  }));
  const makeGroups = (convs: PaletteItem[]): PaletteGroup[] => [
    { id: 'actions', label: t('commandGroupActions'), items: actionItems },
    ...(currentItems.length > 0
      ? [{ id: 'current', label: t('commandGroupCurrent'), items: currentItems }]
      : []),
    ...(convs.length > 0 ? [{ id: 'recent', label: t('commandGroupRecent'), items: convs }] : []),
    ...(projectItems.length > 0
      ? [{ id: 'projects', label: t('commandGroupProjects'), items: projectItems }]
      : []),
  ];
  return { groups: makeGroups(recentConvs), searchGroups: makeGroups(allConvs) };
}
