import { type ChangeEvent, type MouseEvent, memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Folder, FolderPlus, Search } from '../../icons';
import { cn } from '../../lib/cn';
import { InlineButton } from '../button/inline-button';
import { Input } from '../input/input';
import { Popover } from '../popover/popover';
import { PopoverPopup } from '../popover/popover-popup';
import { PopoverTrigger } from '../popover/popover-trigger';

export interface DraftHeroProjectOption {
  readonly id: string;
  readonly title: string;
  readonly path: string;
}

export interface DraftHeroHeadlineLabels {
  readonly buildInPrefix: string;
  readonly buildInSuffix: string;
  readonly fallbackHeading: string;
  readonly chooseProject: string;
  readonly searchProjects: string;
  readonly noProjects: string;
  readonly addProject: string;
}

export interface DraftHeroHeadlineProps {
  readonly activeProject?: DraftHeroProjectOption;
  readonly projects: readonly DraftHeroProjectOption[];
  readonly labels: DraftHeroHeadlineLabels;
  readonly onSelectProject: (project: DraftHeroProjectOption) => void;
  readonly onAddProject: () => void;
}

export const DraftHeroHeadline = memo(function DraftHeroHeadline({
  activeProject,
  projects,
  labels,
  onSelectProject,
  onAddProject,
}: DraftHeroHeadlineProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setQuery('');
    }
  });

  const handleSearchChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value);
  });

  const handleProjectClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.projectId;
    const found = projects.find((item) => item.id === id);
    if (found) {
      onSelectProject(found);
      setOpen(false);
    }
  });

  const handleAddProject = usePersistCallback(() => {
    setOpen(false);
    onAddProject();
  });

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return projects;
    }
    return projects.filter(
      (item) =>
        item.title.toLowerCase().includes(normalized) ||
        item.path.toLowerCase().includes(normalized),
    );
  }, [projects, query]);

  const pickerTrigger = (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        render={
          <InlineButton tone="picker" className="max-w-full align-baseline">
            <span className="truncate">{activeProject?.title.trim() || labels.chooseProject}</span>
          </InlineButton>
        }
      />
      <PopoverPopup align="center" side="bottom" className="w-72 p-1.5">
        <div className="relative mb-1.5">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 z-10 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            size="sm"
            value={query}
            onChange={handleSearchChange}
            placeholder={labels.searchProjects}
            className="w-full pl-7"
          />
        </div>
        <div role="listbox" className="flex max-h-56 flex-col gap-0.5 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="px-2 py-4 text-center text-xs text-muted-foreground">
              {labels.noProjects}
            </div>
          ) : (
            filtered.map((item) => {
              const selected = item.id === activeProject?.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-project-id={item.id}
                  onClick={handleProjectClick}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors',
                    selected ? 'bg-accent text-accent-foreground' : 'hover:bg-muted',
                  )}
                >
                  <Folder className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-medium">{item.title}</span>
                  {selected ? <Check className="size-3.5 shrink-0" aria-hidden /> : null}
                </button>
              );
            })
          )}
        </div>
        <div className="mt-1.5 border-t border-border/70 pt-1.5">
          <button
            type="button"
            onClick={handleAddProject}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <FolderPlus className="size-3.5 shrink-0" aria-hidden />
            <span>{labels.addProject}</span>
          </button>
        </div>
      </PopoverPopup>
    </Popover>
  );

  return (
    <div
      data-slot="draft-hero-headline"
      className="mb-5 flex w-full max-w-(--baton-chat-content-max-width) flex-col items-center"
    >
      <h1 className="flex w-full flex-wrap items-baseline justify-center gap-x-1.5 text-center text-2xl font-normal tracking-tight text-foreground sm:text-3xl">
        {projects.length > 0 ? (
          <>
            <span>{labels.buildInPrefix}</span>
            {pickerTrigger}
            <span>{labels.buildInSuffix}</span>
          </>
        ) : (
          <span>{labels.fallbackHeading}</span>
        )}
      </h1>
    </div>
  );
});
