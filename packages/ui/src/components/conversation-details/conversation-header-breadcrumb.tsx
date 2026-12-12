import {
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  useEffect,
  useRef,
} from 'react';
import { ChevronDown } from '../../icons';
import { MiddleTruncate } from '../middle-truncate/middle-truncate';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import type { ConversationHeaderLabels, ParentConversationLink } from './conversation-header-types';
import { ProjectFavicon } from './project-favicon';
import { WorkspaceBreadcrumb } from './workspace-breadcrumb';
import { WorkspaceBreadcrumbItem } from './workspace-breadcrumb-item';
import { WorkspaceBreadcrumbSeparator } from './workspace-breadcrumb-separator';
import { WorkspaceBreadcrumbText } from './workspace-breadcrumb-text';

export interface ConversationHeaderBreadcrumbProps {
  readonly projectTitle?: string;
  readonly projectIconDataUrl?: string;
  readonly parentConversation?: ParentConversationLink;
  readonly collapseParentTitle: boolean;
  readonly title: string;
  readonly showTitle: boolean;
  readonly canMutate: boolean;
  readonly editing: boolean;
  readonly labels: ConversationHeaderLabels;
  readonly onNewInProject?: () => void;
  readonly onOpenParent: () => void;
  readonly onTitleClick: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onTitleDoubleClick: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onRenameBlur: (event: FocusEvent<HTMLInputElement>) => void;
  readonly onRenameFocus: (event: FocusEvent<HTMLInputElement>) => void;
  readonly onRenameKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

function formatProjectTooltip(
  projectTitle: string,
  template?: string,
  hasAction?: boolean,
): string {
  if (!hasAction) {
    return projectTitle;
  }
  return template?.replace('{project}', projectTitle) ?? `New conversation in ${projectTitle}`;
}

function formatParentLabel(parentTitle: string, template?: string): string {
  return template?.replace('{title}', parentTitle) ?? `Open parent conversation: ${parentTitle}`;
}

export const ConversationHeaderBreadcrumb = memo(function ConversationHeaderBreadcrumb(
  props: ConversationHeaderBreadcrumbProps,
) {
  const { projectTitle, parentConversation, collapseParentTitle, title, showTitle, labels } = props;
  const renameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (props.editing) {
      renameInputRef.current?.focus();
    }
  }, [props.editing]);

  const displayTitle = title.trim() || labels.untitled;
  const projectTooltip = projectTitle
    ? formatProjectTooltip(projectTitle, labels.newInProject, Boolean(props.onNewInProject))
    : undefined;

  const titleNode = props.editing ? (
    <input
      ref={renameInputRef}
      dir="auto"
      aria-label={labels.rename}
      defaultValue={title}
      onBlur={props.onRenameBlur}
      onFocus={props.onRenameFocus}
      onKeyDown={props.onRenameKeyDown}
      className="min-w-0 flex-1 rounded-sm bg-transparent text-sm font-medium text-foreground outline-none ring-1 ring-inset ring-ring/50 focus:ring-ring [-webkit-app-region:no-drag]"
    />
  ) : props.canMutate ? (
    <SharedTooltipTrigger label={displayTitle} side="bottom">
      <button
        type="button"
        aria-label={labels.actions}
        aria-haspopup="menu"
        onClick={props.onTitleClick}
        onDoubleClick={props.onTitleDoubleClick}
        className="group/title inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1 rounded-sm text-left text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [-webkit-app-region:no-drag]"
      >
        <WorkspaceBreadcrumbText dir="auto">{displayTitle}</WorkspaceBreadcrumbText>
        <ChevronDown
          aria-hidden
          data-conversation-title-chevron=""
          className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/title:opacity-100 group-focus-visible/title:opacity-100"
        />
      </button>
    </SharedTooltipTrigger>
  ) : (
    <SharedTooltipTrigger label={displayTitle} side="bottom">
      <span className="min-w-0 max-w-full" dir="auto">
        <WorkspaceBreadcrumbText>{displayTitle}</WorkspaceBreadcrumbText>
      </span>
    </SharedTooltipTrigger>
  );

  return (
    <WorkspaceBreadcrumb
      ariaLabel={labels.actions}
      className="flex-1 overflow-clip [overflow-clip-margin:2px]"
    >
      {projectTitle ? (
        <>
          <WorkspaceBreadcrumbItem className="shrink">
            <SharedTooltipTrigger label={projectTooltip} side="bottom">
              <button
                type="button"
                disabled={!props.onNewInProject}
                aria-label={projectTooltip}
                onClick={props.onNewInProject}
                className="inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1.5 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-default disabled:hover:text-muted-foreground [-webkit-app-region:no-drag]"
              >
                <ProjectFavicon
                  title={projectTitle}
                  iconDataUrl={props.projectIconDataUrl}
                  className="size-3.5"
                />
                <MiddleTruncate
                  data-slot="workspace-breadcrumb-text"
                  value={projectTitle}
                  showTitle={false}
                  variant="cap-aligned"
                />
              </button>
            </SharedTooltipTrigger>
          </WorkspaceBreadcrumbItem>
          {showTitle ? (
            <WorkspaceBreadcrumbSeparator>
              <WorkspaceBreadcrumbText>/</WorkspaceBreadcrumbText>
            </WorkspaceBreadcrumbSeparator>
          ) : null}
        </>
      ) : null}
      {showTitle && parentConversation ? (
        <>
          <WorkspaceBreadcrumbItem>
            <SharedTooltipTrigger label={parentConversation.title} side="bottom">
              <button
                type="button"
                aria-label={formatParentLabel(
                  parentConversation.title,
                  labels.openParentConversation,
                )}
                onClick={props.onOpenParent}
                className="inline-flex min-w-0 max-w-full cursor-pointer items-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [-webkit-app-region:no-drag]"
              >
                <WorkspaceBreadcrumbText
                  aria-hidden={collapseParentTitle || undefined}
                  className={collapseParentTitle ? 'w-0' : undefined}
                >
                  {parentConversation.title}
                </WorkspaceBreadcrumbText>
                {collapseParentTitle ? (
                  <span aria-hidden data-parent-breadcrumb-ellipsis="">
                    …
                  </span>
                ) : null}
              </button>
            </SharedTooltipTrigger>
          </WorkspaceBreadcrumbItem>
          <WorkspaceBreadcrumbSeparator>
            <WorkspaceBreadcrumbText>/</WorkspaceBreadcrumbText>
          </WorkspaceBreadcrumbSeparator>
        </>
      ) : null}
      {showTitle ? (
        <WorkspaceBreadcrumbItem current className="min-w-10 flex-1">
          {titleNode}
        </WorkspaceBreadcrumbItem>
      ) : null}
    </WorkspaceBreadcrumb>
  );
});
