import { memo } from 'react';
import { AntigravityLogo, ClaudeLogo, Folder, OpenAIBlossom } from '../../icons';
import { MiddleTruncate } from '../middle-truncate/middle-truncate';

export type SidebarProviderKind = 'claude' | 'codex' | 'antigravity';

export interface ConversationHoverCardProps {
  readonly title: string;
  readonly projectTitle?: string;
  readonly cwd?: string;
  readonly provider?: SidebarProviderKind;
  readonly backgroundTasks?: number;
  readonly backgroundTasksLabel?: string;
  readonly preview?: string;
}

const PROVIDER_LABELS: Record<SidebarProviderKind, string> = {
  claude: 'Claude',
  codex: 'Codex',
  antigravity: 'Antigravity',
};

export const ConversationHoverCard = memo(function ConversationHoverCard({
  title,
  projectTitle,
  cwd,
  provider,
  backgroundTasks,
  backgroundTasksLabel,
  preview,
}: ConversationHoverCardProps) {
  return (
    <div
      data-slot="conversation-hover-card"
      className="flex min-w-0 max-w-72 flex-col gap-1.5 px-1 py-1 text-left"
    >
      <div className="min-w-0 truncate text-xs leading-tight font-medium text-foreground">
        {title}
      </div>
      <div className="grid gap-1 text-xs text-muted-foreground">
        {projectTitle ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <Folder className="size-3 shrink-0 opacity-75" aria-hidden />
            <span className="truncate">{projectTitle}</span>
          </div>
        ) : null}
        {cwd ? (
          <div className="min-w-0 font-mono text-[11px] text-muted-foreground/90">
            <MiddleTruncate value={cwd} showTitle={false} />
          </div>
        ) : null}
        {provider ? (
          <div className="flex items-center gap-1.5">
            {provider === 'claude' ? (
              <ClaudeLogo size={12} aria-hidden />
            ) : provider === 'codex' ? (
              <OpenAIBlossom size={12} aria-hidden />
            ) : (
              <AntigravityLogo size={12} aria-hidden />
            )}
            <span>{PROVIDER_LABELS[provider]}</span>
            {backgroundTasks && backgroundTasks > 0 && backgroundTasksLabel ? (
              <span className="ml-auto inline-flex items-center gap-1 text-2xs text-info-foreground">
                <span>{backgroundTasksLabel}</span>
              </span>
            ) : null}
          </div>
        ) : null}
        {preview?.trim() ? (
          <div className="line-clamp-2 border-t border-border/60 pt-1 text-[11px] leading-snug text-muted-foreground">
            {preview.trim()}
          </div>
        ) : null}
      </div>
    </div>
  );
});
