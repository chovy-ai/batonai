import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  ConversationResourceCard,
  type ConversationResourceCardItem,
  ProjectIcon,
} from '@batonai/ui/components';
import { Eye, Folder, FolderOpen, GitDiff, GitPullRequest } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { countDiffLines, pathBasename, projectMonogram } from '../conversation-presentation';
import { conversationMessages } from '../i18n';
import {
  isPreviewTab,
  type SidePlaceholderTab,
  secondaryTabLabel,
} from './conversation-side-tab-utils';

interface ConversationFloatingResourcesProps {
  readonly conversationId: string;
  readonly onSelectPlaceholderTab: (tab: SidePlaceholderTab) => void;
}

export const ConversationFloatingResources = observer(function ConversationFloatingResources({
  conversationId,
  onSelectPlaceholderTab,
}: ConversationFloatingResourcesProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const summary =
    service.list.summaries.get(conversationId) ?? service.conversation(conversationId)?.summary;
  const cwd = summary?.cwd;
  const layout = service.sideLayout(conversationId);
  const resources = service.resources(conversationId);

  useEffect(() => {
    service.loadResources(conversationId);
  }, [conversationId, service]);

  const matchedProject = cwd
    ? service.list.projects.find((project) => project.path === cwd)
    : undefined;
  const projectLabel = matchedProject?.title || pathBasename(cwd);
  const monogram = projectLabel ? projectMonogram(projectLabel) : undefined;

  const previewTabs = layout.tabs.filter(isPreviewTab);
  const activePreviewTab =
    previewTabs.find((tab) => tab.key === layout.active) ?? previewTabs.at(-1);
  const changesTab = layout.tabs.find((tab) => tab.kind === 'changes');
  const workspaceTab = layout.tabs.find((tab) => tab.kind === 'folder' && !tab.root);

  const changeStats = useMemo(() => {
    const paths = new Set<string>();
    let additions = 0;
    let deletions = 0;
    for (const entry of resources?.entries ?? []) {
      if (entry.kind !== 'change' || paths.has(entry.change.path)) {
        continue;
      }
      paths.add(entry.change.path);
      const preview = resources?.changes.get(`${entry.seq}:${entry.change.index}`);
      if (preview?.status === 'ready') {
        const stats = countDiffLines(preview.value.diff);
        if (stats) {
          additions += stats.additions;
          deletions += stats.deletions;
        }
      }
    }
    return { count: paths.size, additions, deletions };
  }, [resources?.changes, resources?.entries]);

  const openChanges = usePersistCallback(() => {
    onSelectPlaceholderTab(null);
    service.activateSideTab(conversationId, changesTab ?? { key: 'changes', kind: 'changes' });
    service.setSideOpen(conversationId, true);
  });

  const openPullRequests = usePersistCallback(() => {
    onSelectPlaceholderTab('pull_requests');
    service.setSideOpen(conversationId, true);
  });

  const openFiles = usePersistCallback(() => {
    if (!cwd) {
      return;
    }
    onSelectPlaceholderTab(null);
    service.activateSideTab(
      conversationId,
      workspaceTab ?? { key: 'workspace', kind: 'folder', root: '', path: '.' },
    );
    service.setSideOpen(conversationId, true);
  });

  const openPreview = usePersistCallback(() => {
    if (activePreviewTab) {
      onSelectPlaceholderTab(null);
      service.activateSideTab(conversationId, activePreviewTab);
    } else {
      onSelectPlaceholderTab('preview');
    }
    service.setSideOpen(conversationId, true);
  });

  const changesMeta =
    changeStats.additions > 0 || changeStats.deletions > 0 ? (
      <span className="inline-flex items-center gap-1 font-mono">
        {changeStats.additions > 0 && (
          <span className="text-diff-add-foreground">+{changeStats.additions}</span>
        )}
        {changeStats.deletions > 0 && (
          <span className="text-diff-del-foreground">-{changeStats.deletions}</span>
        )}
      </span>
    ) : changeStats.count > 0 ? (
      t('sideFilesCount', { count: changeStats.count })
    ) : (
      t('noneYet')
    );

  const previewMeta = activePreviewTab ? (
    <span className="font-mono text-info-foreground">
      {previewTabs.length > 1
        ? t('sideTabsCount', { count: previewTabs.length })
        : secondaryTabLabel(activePreviewTab)}
    </span>
  ) : (
    t('open')
  );

  const items = useMemo<readonly ConversationResourceCardItem[]>(
    () => [
      {
        id: 'changes',
        icon: <GitDiff aria-hidden="true" />,
        label: t('sideTabChanges'),
        meta: changesMeta,
        onSelect: openChanges,
      },
      {
        id: 'pull-requests',
        icon: <GitPullRequest aria-hidden="true" />,
        label: t('sideTabPullRequests'),
        meta: t('noneYet'),
        onSelect: openPullRequests,
      },
      {
        id: 'files',
        icon: <Folder aria-hidden="true" />,
        label: t('sideTabFiles'),
        meta: cwd ? projectLabel : t('unlinked'),
        disabled: !cwd,
        onSelect: openFiles,
      },
      {
        id: 'preview',
        icon: <Eye aria-hidden="true" />,
        label: t('sideTabPreview'),
        meta: previewMeta,
        onSelect: openPreview,
      },
    ],
    [changesMeta, cwd, previewMeta, projectLabel, t],
  );

  const header =
    cwd && projectLabel
      ? {
          icon: (
            <ProjectIcon
              monogram={monogram}
              iconDataUrl={matchedProject?.iconDataUrl}
              colorKey={matchedProject?.path ?? cwd}
            />
          ),
          title: projectLabel,
          trailing: <FolderOpen size={14} className="size-3.5" aria-hidden="true" />,
          onSelect: openFiles,
        }
      : undefined;

  return <ConversationResourceCard header={header} items={items} />;
});
