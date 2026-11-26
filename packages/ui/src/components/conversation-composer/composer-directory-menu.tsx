import { type ChangeEvent, type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check, FolderOpen, Search } from '../../icons';
import { Kbd } from '../kbd/kbd';
import { ProjectIcon } from '../project-icon/project-icon';

const openFolderKeys = ['Mod', 'O'] as const;

export interface ComposerDirectoryOption {
  readonly id: string;
  readonly title: string;
  readonly path: string;
  readonly displayPath: string;
  readonly monogram: string;
  readonly isDefault?: boolean;
  readonly iconDataUrl?: string;
}

export interface ComposerDirectoryMenuProps {
  readonly cwd?: string;
  readonly query: string;
  readonly projects: readonly ComposerDirectoryOption[];
  readonly hasMore: boolean;
  readonly onQueryChange: (query: string) => void;
  readonly onSelectPath: (path: string) => void;
  readonly onShowMore: () => void;
  readonly onBrowse: () => void;
}

export const ComposerDirectoryMenu = memo(function ComposerDirectoryMenu({
  cwd,
  query,
  projects,
  hasMore,
  onQueryChange,
  onSelectPath,
  onShowMore,
  onBrowse,
}: ComposerDirectoryMenuProps) {
  const t = useTranslator(uiMessages);
  const handleQueryChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    onQueryChange(event.currentTarget.value);
  });

  const handleProjectClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const path = event.currentTarget.dataset.path;
    if (path) {
      onSelectPath(path);
    }
  });

  return (
    <div
      data-slot="composer-directory-menu"
      className="grid w-(--baton-width-directory-menu) max-w-(--radix-popover-content-available-width) min-w-0 divide-y divide-divider"
    >
      <div className="flex h-8 items-center gap-2 px-3">
        <Search size={13} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        <input
          type="text"
          aria-label={t('composerSearchDirectoryLabel')}
          placeholder={t('composerSearchDirectoryPlaceholder')}
          value={query}
          onChange={handleQueryChange}
          className="min-w-0 flex-1 bg-transparent text-caption text-foreground outline-none placeholder:text-muted-foreground"
        />
      </div>
      <div className="baton-scrollbar max-h-56 overflow-y-auto p-1">
        {projects.length === 0 ? (
          <p className="px-2 py-3 text-center text-caption text-muted-foreground">
            {t('composerNoMatchingDirectory')}
          </p>
        ) : (
          <div className="grid gap-px">
            {projects.map((project) => {
              const selected = project.path === cwd;
              return (
                <button
                  key={project.id}
                  type="button"
                  data-path={project.path}
                  data-selected={selected || undefined}
                  onClick={handleProjectClick}
                  className="flex min-w-0 items-center gap-2 rounded-md px-2 py-0.5 text-start motion-safe:transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring data-selected:bg-selection"
                >
                  <ProjectIcon
                    monogram={project.monogram}
                    isDefault={project.isDefault}
                    iconDataUrl={project.iconDataUrl}
                    colorKey={project.path}
                  />
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate text-caption leading-[1.25] font-medium text-foreground">
                      {project.title}
                    </span>
                    <span className="truncate font-mono text-micro leading-[1.25] text-muted-foreground">
                      {project.displayPath}
                    </span>
                  </span>
                  {selected && (
                    <Check size={12} aria-hidden="true" className="shrink-0 text-foreground" />
                  )}
                </button>
              );
            })}
            {hasMore && (
              <button
                type="button"
                onClick={onShowMore}
                className="rounded-md px-2 py-0.5 text-start text-micro text-muted-foreground motion-safe:transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                {t('composerShowMoreProjects')}
              </button>
            )}
          </div>
        )}
      </div>
      <div className="p-1">
        <button
          type="button"
          onClick={onBrowse}
          className="flex h-6.5 w-full items-center justify-between gap-2 rounded-md px-2 text-caption text-muted-foreground motion-safe:transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span className="flex items-center gap-2">
            <FolderOpen size={13} aria-hidden="true" className="text-muted-foreground" />
            <span>{t('composerChooseOtherFolder')}</span>
          </span>
          <Kbd keys={openFolderKeys} appearance="plain" />
        </button>
      </div>
    </div>
  );
});
