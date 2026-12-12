import {
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  type RefObject,
  useEffect,
  useRef,
} from 'react';
import { ChevronDown } from '../../icons';
import { MiddleTruncate } from '../middle-truncate/middle-truncate';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { resolveBreadcrumbLabels } from './conversation-header-helpers';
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
  readonly menuOpen: boolean;
  readonly titleButtonRef: RefObject<HTMLButtonElement | null>;
  readonly labels: ConversationHeaderLabels;
  readonly onNewInProject?: () => void;
  readonly onOpenParent: () => void;
  readonly onTitleClick: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onTitleDoubleClick: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onRenameBlur: (event: FocusEvent<HTMLInputElement>) => void;
  readonly onRenameFocus: (event: FocusEvent<HTMLInputElement>) => void;
  readonly onRenameKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

function renderTitleNode(
  props: ConversationHeaderBreadcrumbProps,
  renameInputRef: RefObject<HTMLInputElement | null>,
  displayTitle: string,
  titleAriaLabel: string,
) {
  if (props.editing) {
    return (
      <input
        ref={renameInputRef}
        dir="auto"
        aria-label={props.labels.rename}
        defaultValue={props.title}
        onBlur={props.onRenameBlur}
        onFocus={props.onRenameFocus}
        onKeyDown={props.onRenameKeyDown}
        className="-mx-1 min-w-0 flex-1 rounded-sm bg-transparent px-1 text-sm font-medium text-foreground outline-none ring-1 ring-inset ring-ring/50 focus:ring-ring [-webkit-app-region:no-drag]"
      />
    );
  }
  if (props.canMutate) {
    return (
      <SharedTooltipTrigger label={displayTitle} side="bottom">
        <button
          ref={props.titleButtonRef}
          type="button"
          aria-label={titleAriaLabel}
          aria-haspopup="menu"
          aria-expanded={props.menuOpen}
          data-popup-open={props.menuOpen ? '' : undefined}
          onClick={props.onTitleClick}
          onDoubleClick={props.onTitleDoubleClick}
          className="group/title inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1 rounded-sm text-left text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [-webkit-app-region:no-drag]"
        >
          <h2 className="min-w-0" dir="auto">
            <WorkspaceBreadcrumbText>{displayTitle}</WorkspaceBreadcrumbText>
          </h2>
          <ChevronDown
            aria-hidden="true"
            data-conversation-title-chevron=""
            className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/title:opacity-100 group-focus-visible/title:opacity-100 group-data-popup-open/title:opacity-100"
          />
        </button>
      </SharedTooltipTrigger>
    );
  }
  return (
    <SharedTooltipTrigger label={displayTitle} side="bottom">
      <h2 className="min-w-0 flex-1" dir="auto">
        <WorkspaceBreadcrumbText>{displayTitle}</WorkspaceBreadcrumbText>
      </h2>
    </SharedTooltipTrigger>
  );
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

  const { displayTitle, projectTooltip, titleAriaLabel, parentAriaLabel } = resolveBreadcrumbLabels(
    { projectTitle, parentTitle: parentConversation?.title, title, labels },
  );
  const projectLabel = projectTitle ? (
    <>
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
    </>
  ) : null;
  const titleNode = renderTitleNode(props, renameInputRef, displayTitle, titleAriaLabel);

  return (
    <WorkspaceBreadcrumb
      ariaLabel={labels.actions}
      className="flex-1 overflow-clip [overflow-clip-margin:2px]"
    >
      {projectTitle ? (
        <>
          <WorkspaceBreadcrumbItem className="shrink">
            {props.onNewInProject ? (
              <SharedTooltipTrigger label={projectTooltip} side="bottom">
                <button
                  type="button"
                  onClick={props.onNewInProject}
                  className="inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1.5 rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [-webkit-app-region:no-drag]"
                >
                  {projectLabel}
                </button>
              </SharedTooltipTrigger>
            ) : (
              <SharedTooltipTrigger label={projectTitle} side="bottom">
                <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-muted-foreground">
                  {projectLabel}
                </span>
              </SharedTooltipTrigger>
            )}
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
                aria-label={parentAriaLabel}
                onClick={props.onOpenParent}
                className="inline-flex min-w-0 max-w-full cursor-pointer items-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [-webkit-app-region:no-drag]"
              >
                <WorkspaceBreadcrumbText
                  aria-hidden="true"
                  className={collapseParentTitle ? 'w-0' : undefined}
                >
                  {parentConversation.title}
                </WorkspaceBreadcrumbText>
                {collapseParentTitle ? (
                  <span aria-hidden="true" data-parent-breadcrumb-ellipsis="">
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
