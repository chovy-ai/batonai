import { type ChangeEvent, type MouseEvent, memo, type ReactNode } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Folder, FolderPlus, Search, SquarePen, X } from '../../icons';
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
      className="flex min-h-0 flex-1 flex-col gap-1.5 pb-1"
    >
      <div className="flex items-center gap-1">
        <div className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-sidebar-muted-foreground transition-colors hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-within:bg-sidebar-row-hover focus-within:text-sidebar-foreground focus-within:ring-1 focus-within:ring-inset focus-within:ring-ring/70">
          <Search className="size-4 shrink-0 text-(--baton-sidebar-icon-color)" aria-hidden />
          <Input
            unstyled
            nativeInput
            type="search"
            value={searchQuery}
            onChange={handleSearchInput}
            placeholder={labels.searchPlaceholder}
            aria-label={labels.searchPlaceholder}
            className="min-w-0 flex-1 bg-transparent text-sm text-sidebar-foreground placeholder:text-sidebar-muted-foreground focus:outline-none"
          />
          {searchQuery ? (
            <Button
              variant="ghost-muted"
              size="icon-micro"
              aria-label={labels.clearSearch}
              onClick={handleClearSearch}
              className="shrink-0"
            >
              <X className="size-3" />
            </Button>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center">
          <Menu>
            <MenuTrigger
              render={
                <Button
                  variant={selectedProjectId ? 'secondary' : 'ghost-muted'}
                  size="icon-sm"
                  aria-label={labels.filterProjects}
                  className="size-7"
                >
                  <Folder className="size-4" />
                </Button>
              }
            />
            <MenuPopup align="start">
              <MenuItem onClick={handleSelectAllProjects}>
                <Folder className="size-3.5" />
                <span>{labels.allProjects}</span>
              </MenuItem>
              {projects.length > 0 ? <MenuSeparator /> : null}
              {projects.map((project) => (
                <MenuItem
                  key={project.id}
                  data-project-id={project.id}
                  onClick={handleProjectMenuClick}
                >
                  <Folder className="size-3.5 text-muted-foreground" />
                  <span className="truncate">{project.title}</span>
                </MenuItem>
              ))}
              <MenuSeparator />
              <MenuItem onClick={onAddProject}>
                <FolderPlus className="size-3.5" />
                <span>{labels.addProject}</span>
              </MenuItem>
            </MenuPopup>
          </Menu>

          <Button
            variant="ghost-muted"
            size="icon-sm"
            aria-label={labels.newConversation}
            onClick={onNewConversation}
            className="size-7"
          >
            <SquarePen className="size-4" />
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pr-0.5">{children}</div>

      {footer ? <div className="shrink-0 pt-1">{footer}</div> : null}
    </div>
  );
});
