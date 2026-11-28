import { ConversationResourceCard, ProjectIcon } from '@batonai/ui/components';
import { Eye, Folder, FolderOpen, GitDiff, GitPullRequest } from '@batonai/ui/icons';
import { useMemo } from 'react';
import { InstantiationContext } from '../../../packages/bedrock/src/di/context.web';
import { ConversationDetailHeader } from '../../../packages/features/agent-conversation/src/views/detail/conversation-detail-header';
import { ConversationHistoryToolbar } from '../../../packages/features/agent-conversation/src/views/transcript/conversation-history-toolbar';
import { ConversationTurnDirectory } from '../../../packages/features/agent-conversation/src/views/transcript/conversation-turn-directory';
import { navigationContainer } from './navigation-fixtures';
import { noop } from './stream-fixtures';

export function NavigationScene({ variant }: { variant: string }) {
  const container = useMemo(() => navigationContainer(variant), [variant]);
  return (
    <InstantiationContext instantiationService={container}>
      <main
        data-slot="navigation-scene"
        style={{
          width:
            variant === 'resources'
              ? 256
              : variant === 'history' || variant === 'rename' || variant === 'breadcrumb-wide'
                ? 650
                : variant === 'breadcrumb-narrow'
                  ? 410
                  : 1110,
          margin: 40,
          background: 'var(--baton-surface-canvas)',
        }}
      >
        {variant === 'resources' ? (
          <ConversationResourceCard
            header={{
              icon: <ProjectIcon monogram="NM" colorKey="/a/new-multica" size="md" />,
              title: 'new-multica',
              trailing: <FolderOpen size={16} />,
              onSelect: noop,
            }}
            items={[
              {
                id: 'changes',
                icon: <GitDiff />,
                label: 'Changes',
                meta: (
                  <span className="flex gap-2.5 font-mono font-medium">
                    <span className="text-diff-add-foreground">+124</span>
                    <span className="text-diff-del-foreground">-75</span>
                  </span>
                ),
                onSelect: noop,
              },
              {
                id: 'pr',
                icon: <GitPullRequest />,
                label: 'Pull Requests',
                meta: (
                  <span className="flex items-center gap-1.5 font-mono font-medium text-diff-add-foreground">
                    <span className="size-1.5 rounded-full bg-diff-add-foreground" />
                    #64 · Open
                  </span>
                ),
                onSelect: noop,
              },
              { id: 'files', icon: <Folder />, label: 'Files', meta: 'workspace', onSelect: noop },
              {
                id: 'preview',
                icon: <Eye />,
                label: 'Preview',
                meta: <span className="font-mono text-info-foreground">localhost:5173</span>,
                onSelect: noop,
              },
            ]}
          />
        ) : variant === 'directory' ? (
          <ConversationTurnDirectory
            conversationId="stream"
            open
            onOpenChange={noop}
            onLocate={noop}
          />
        ) : variant === 'history' ? (
          <ConversationHistoryToolbar
            conversationId="stream"
            loading={false}
            showOrigin={false}
            range={{ start: 12, end: 24 }}
            onEarlier={noop}
            onLater={noop}
            onLatest={noop}
          />
        ) : (
          <ConversationDetailHeader
            conversationId="stream"
            density={variant.startsWith('breadcrumb-') || variant === 'rename' ? 'panel' : 'page'}
            sideOpen={false}
            onToggleSide={noop}
            onOpenChanges={noop}
            onOpenList={noop}
            onOpenConversation={noop}
            onOpenTurnDirectory={noop}
          />
        )}
      </main>
    </InstantiationContext>
  );
}
