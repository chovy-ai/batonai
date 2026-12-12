import { memo } from 'react';
import {
  AntigravityLogo,
  Bot,
  CircleAlert,
  ClaudeLogo,
  FolderGit2,
  MessageCircleQuestion,
  OpenAIBlossom,
  ShieldQuestion,
} from '../../icons';
import { MiddleTruncate } from '../middle-truncate/middle-truncate';
import { ConversationProjectIcon } from './conversation-project-icon';
import type { ConversationRowStatus } from './conversation-sidebar-row-types';

export type SidebarProviderKind = 'claude' | 'codex' | 'antigravity';

export interface ConversationHoverCardProps {
  readonly title: string;
  readonly projectTitle?: string;
  readonly projectIconDataUrl?: string;
  readonly cwd?: string;
  readonly provider?: SidebarProviderKind;
  readonly backgroundTasks?: number;
  readonly backgroundTasksLabel?: string;
  readonly status?: ConversationRowStatus;
  readonly statusLabel?: string;
  readonly preview?: string;
}

const PROVIDER_LABELS: Record<SidebarProviderKind, string> = {
  claude: 'Claude',
  codex: 'Codex',
  antigravity: 'Antigravity',
};

function renderStatusDetail(status: ConversationRowStatus | undefined, label: string | undefined) {
  if (!label || (status !== 'error' && status !== 'waiting' && status !== 'input')) {
    return null;
  }
  const toneClass =
    status === 'error'
      ? 'text-error'
      : status === 'waiting'
        ? 'text-warning'
        : 'text-info-foreground';
  const Icon =
    status === 'error'
      ? CircleAlert
      : status === 'waiting'
        ? ShieldQuestion
        : MessageCircleQuestion;

  return (
    <div className={`flex min-w-0 items-center gap-2 ${toneClass}`}>
      <Icon className="size-3 shrink-0" aria-hidden />
      <span className="min-w-0 truncate">{label}</span>
    </div>
  );
}

export const ConversationHoverCard = memo(function ConversationHoverCard({
  title,
  projectTitle,
  projectIconDataUrl,
  cwd,
  provider,
  backgroundTasks,
  backgroundTasksLabel,
  status,
  statusLabel,
  preview,
}: ConversationHoverCardProps) {
  return (
    <div
      data-slot="conversation-hover-card"
      className="flex min-w-0 max-w-80 flex-col gap-2 px-1 py-1.5 text-left"
    >
      <div className="min-w-0 truncate text-xs leading-tight font-medium text-foreground">
        {title}
      </div>
      <div className="grid gap-1.5 pl-0.5 text-xs text-muted-foreground">
        {projectTitle ? (
          <div className="flex min-w-0 items-center gap-2">
            <ConversationProjectIcon
              title={projectTitle}
              iconDataUrl={projectIconDataUrl}
              className="size-3 shrink-0"
            />
            <span className="min-w-0 truncate text-foreground/75">{projectTitle}</span>
          </div>
        ) : null}
        {cwd ? (
          <div className="flex min-w-0 items-center gap-2">
            <FolderGit2 className="size-3 shrink-0 text-muted-foreground" aria-hidden />
            <MiddleTruncate value={cwd} showTitle={false} className="flex" />
          </div>
        ) : null}
        {provider ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex size-3 shrink-0 items-center justify-center opacity-70">
              {provider === 'claude' ? (
                <ClaudeLogo size={12} aria-hidden />
              ) : provider === 'codex' ? (
                <OpenAIBlossom size={12} aria-hidden />
              ) : (
                <AntigravityLogo size={12} aria-hidden />
              )}
            </span>
            <span className="min-w-0 truncate text-foreground/75">{PROVIDER_LABELS[provider]}</span>
          </div>
        ) : null}
        {backgroundTasks && backgroundTasks > 0 && backgroundTasksLabel ? (
          <div className="flex min-w-0 items-center gap-2">
            <Bot className="size-3 shrink-0 text-info-foreground" aria-hidden />
            <span className="min-w-0 truncate text-foreground/75">{backgroundTasksLabel}</span>
          </div>
        ) : null}
        {renderStatusDetail(status, statusLabel)}
      </div>
      {preview?.trim() ? (
        <div className="line-clamp-2 border-t border-border/60 pt-2 pl-0.5 text-xs leading-snug text-muted-foreground">
          {preview.trim()}
        </div>
      ) : null}
    </div>
  );
});
