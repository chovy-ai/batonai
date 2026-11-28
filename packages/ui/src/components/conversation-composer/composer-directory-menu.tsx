import { type ChangeEvent, type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check, Folder, Search } from '../../icons';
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
      className="baton-conversation-chrome grid w-(--baton-width-directory-menu) max-w-(--radix-popover-content-available-width) min-w-0"
    >
      <div className="flex h-9.5 items-center gap-1.75 px-3.25 ring-shadow-divider">
        <Search size={15} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        <input
          type="text"
          aria-label={t('composerSearchDirectoryLabel')}
          placeholder={t('composerSearchDirectoryPlaceholder')}
          value={query}
          onChange={handleQueryChange}
          className="min-w-0 flex-1 bg-transparent text-label text-foreground outline-none focus:outline-none focus-visible:outline-none placeholder:text-muted-foreground"
        />
      </div>
      <div className="baton-scrollbar max-h-56 overflow-y-auto pl-1.5 pr-2.5 pt-1.5 pb-1.5">
        {projects.length === 0 ? (
          <p className="px-2 py-3 text-center text-caption text-muted-foreground">
            {t('composerNoMatchingDirectory')}
          </p>
        ) : (
          <div className="grid gap-0.5">
            {projects.map((project) => {
              const selected = project.path === cwd;
              return (
                <button
                  key={project.id}
                  type="button"
                  data-path={project.path}
                  data-selected={selected || undefined}
                  onClick={handleProjectClick}
                  className="flex h-9.5 min-w-0 items-center gap-2 rounded-(--baton-radius-stream-control) pr-2.5 pl-1.5 text-start [&_[data-slot=project-icon]]:tracking-normal motion-safe:transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring data-selected:bg-selection"
                >
                  <ProjectIcon
                    size="md"
                    monogram={project.monogram}
                    isDefault={project.isDefault}
                    iconDataUrl={project.iconDataUrl}
                    colorKey={project.path}
                  />
                  <span className="grid min-w-0 flex-1">
                    <span
                      className={
                        selected
                          ? 'relative top-[0.5px] truncate text-label leading-[16.5px] font-medium text-foreground'
                          : 'relative top-[0.5px] truncate text-label leading-[16.5px] font-normal text-foreground'
                      }
                    >
                      {project.title}
                    </span>
                    <span className="relative top-[1.5px] truncate font-mono text-stream-timestamp leading-[15.5px] text-muted-foreground">
                      {project.displayPath}
                    </span>
                  </span>
                  {selected && (
                    <Check size={14} aria-hidden="true" className="shrink-0 text-foreground" />
                  )}
                </button>
              );
            })}
            {hasMore && (
              <button
                type="button"
                onClick={onShowMore}
                className="flex h-7 items-center rounded-md px-2 text-start text-stream-action text-muted-foreground motion-safe:transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="translate-y-1">{t('composerShowMoreProjects')}</span>
              </button>
            )}
          </div>
        )}
      </div>
      <div className="h-10 px-1 py-1 ring-shadow-divider">
        <button
          type="button"
          onClick={onBrowse}
          className="flex h-8 w-full items-center justify-between gap-2 rounded-md pl-2.25 pr-2.5 text-label text-muted-foreground [&_kbd]:text-caption motion-safe:transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <span className="flex items-center gap-1.75">
            <Folder size={15} aria-hidden="true" className="text-muted-foreground" />
            <span>{t('composerChooseOtherFolder')}</span>
          </span>
          <Kbd keys={openFolderKeys} appearance="plain" />
        </button>
      </div>
    </div>
  );
});
