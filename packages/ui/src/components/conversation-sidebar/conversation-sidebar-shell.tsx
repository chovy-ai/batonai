import { type ChangeEvent, type MouseEvent, memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { FolderPlus, MessageSquarePlus, Search, SlidersHorizontal, X } from '../../icons';
import { Button } from '../button/button';
import { Input } from '../input/input';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuSeparator } from '../menu/menu-separator';
import { MenuTrigger } from '../menu/menu-trigger';

export interface SidebarProjectOption {
  readonly id: string;
  readonly title: string;
}

export interface ConversationSidebarShellLabels {
  readonly newConversation: string;
  readonly addProject: string;
  readonly searchPlaceholder: string;
  readonly clearSearch: string;
  readonly filterProjects: string;
  readonly allProjects: string;
}

export interface ConversationSidebarShellProps {
  readonly searchQuery: string;
  readonly projects: readonly SidebarProjectOption[];
  readonly selectedProjectId?: string;
  readonly labels: ConversationSidebarShellLabels;
  readonly onSearchChange: (query: string) => void;
  readonly onSelectProjectFilter: (projectId?: string) => void;
  readonly onAddProject: () => void;
  readonly onNewConversation: () => void;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
}

export const ConversationSidebarShell = memo(function ConversationSidebarShell({
  searchQuery,
  projects,
  selectedProjectId,
  labels,
  onSearchChange,
  onSelectProjectFilter,
  onAddProject,
  onNewConversation,
  children,
  footer,
}: ConversationSidebarShellProps) {
  const handleSearchInput = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    onSearchChange(event.target.value);
  });

  const handleClearSearch = usePersistCallback(() => {
    onSearchChange('');
  });

  const handleSelectAllProjects = usePersistCallback(() => {
    onSelectProjectFilter(undefined);
  });

  const handleProjectMenuClick = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    const projectId = event.currentTarget.dataset.projectId;
    if (projectId) {
      onSelectProjectFilter(projectId);
    }
  });

  return (
    <div
      data-slot="conversation-sidebar-shell"
      className="flex h-full min-h-0 flex-col gap-2 px-2 pb-2"
    >
      <div className="flex items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          className="flex-1 justify-start"
          onClick={onNewConversation}
        >
          <MessageSquarePlus className="size-3.5" aria-hidden />
          <span className="truncate">{labels.newConversation}</span>
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={labels.addProject}
          onClick={onAddProject}
        >
          <FolderPlus className="size-4" />
        </Button>
      </div>

      <div className="flex items-center gap-1">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 z-10 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            size="sm"
            value={searchQuery}
            onChange={handleSearchInput}
            placeholder={labels.searchPlaceholder}
            className="w-full pl-7 pr-6"
          />
          {searchQuery ? (
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={labels.clearSearch}
              onClick={handleClearSearch}
              className="absolute top-1/2 right-1 z-10 -translate-y-1/2"
            >
              <X className="size-3" />
            </Button>
          ) : null}
        </div>

        <Menu>
          <MenuTrigger
            render={
              <Button
                variant={selectedProjectId ? 'secondary' : 'ghost'}
                size="icon-sm"
                aria-label={labels.filterProjects}
              >
                <SlidersHorizontal className="size-3.5" />
              </Button>
            }
          />
          <MenuPopup align="end">
            <MenuItem onClick={handleSelectAllProjects}>{labels.allProjects}</MenuItem>
            {projects.length > 0 ? <MenuSeparator /> : null}
            {projects.map((project) => (
              <MenuItem
                key={project.id}
                data-project-id={project.id}
                onClick={handleProjectMenuClick}
              >
                <span className="truncate">{project.title}</span>
              </MenuItem>
            ))}
          </MenuPopup>
        </Menu>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-0.5">{children}</div>

      {footer ? <div className="shrink-0 border-t border-sidebar-border pt-2">{footer}</div> : null}
    </div>
  );
});
