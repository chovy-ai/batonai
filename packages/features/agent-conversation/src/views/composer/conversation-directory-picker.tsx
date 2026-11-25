import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Button,
  ComposerDirectoryMenu,
  type ComposerDirectoryOption,
  Popover,
  ProjectIcon,
} from '@batonai/ui/components';
import { ChevronDown, Folder } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useEffect, useMemo, useState } from 'react';
import { IAgentConversationService } from '../../agent-conversation/agent-conversation.interface';
import { compactWorkdir, pathBasename, projectMonogram } from '../conversation-presentation';
import { conversationMessages } from '../i18n';

const pageSize = 8;

interface ConversationDirectoryPickerProps {
  readonly id: string;
  readonly disabled?: boolean;
}

export const ConversationDirectoryPicker = observer(function ConversationDirectoryPicker({
  id,
  disabled = false,
}: ConversationDirectoryPickerProps) {
  const t = useTranslator(conversationMessages);
  const service = useService(IAgentConversationService);
  const draft = service.draft(id);
  const conversation = service.conversation(id);
  const summary = service.list.summaries.get(id) ?? conversation?.summary;
  const cwd = draft ? draft.cwd : summary?.cwd;
  const projects = service.list.projects;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(pageSize);

  const handleOpenChange = usePersistCallback((next: boolean) => {
    setOpen(next);
    if (!next) {
      setQuery('');
      setVisibleCount(pageSize);
    }
  });

  const handleQueryChange = usePersistCallback((value: string) => {
    setQuery(value);
    setVisibleCount(pageSize);
  });

  const selectPath = usePersistCallback((path: string) => {
    if (draft) {
      service.setDraftDirectory(id, path);
    } else {
      service.setDirectory(id, path);
    }
    handleOpenChange(false);
  });

  const handleBrowse = usePersistCallback(() => {
    handleOpenChange(false);
    void service.chooseDirectory(id);
  });

  const showMore = usePersistCallback(() => {
    setVisibleCount((count) => count + pageSize);
  });

  const handleWindowKeyDown = usePersistCallback((event: KeyboardEvent) => {
    if (!open || disabled) {
      return;
    }
    if (
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === 'o'
    ) {
      event.preventDefault();
      handleBrowse();
    }
  });

  useEffect(() => {
    if (!open) {
      return;
    }
    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [open]);

  const currentProject = projects.find((project) => project.path === cwd);
  const triggerLabel = currentProject?.title || (cwd ? pathBasename(cwd) : t('selectWorkdir'));

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) {
      return projects;
    }
    return projects.filter(
      (project) =>
        project.title.toLowerCase().includes(needle) || project.path.toLowerCase().includes(needle),
    );
  }, [projects, query]);

  const visibleProjects = useMemo<readonly ComposerDirectoryOption[]>(
    () =>
      filtered.slice(0, visibleCount).map((project) => ({
        id: project.id,
        title: project.title,
        path: project.path,
        displayPath: compactWorkdir(project.path),
        monogram: projectMonogram(project.title),
        iconDataUrl: project.iconDataUrl,
      })),
    [filtered, visibleCount],
  );
  const hasMore = filtered.length > visibleProjects.length;
  const pickerDisabled =
    disabled || Boolean(draft && (draft.creating || draft.uncertain || draft.conversationId));

  return (
    <Popover
      label={t('selectWorkdir')}
      open={open}
      onOpenChange={handleOpenChange}
      align="start"
      side="top"
      sideOffset={6}
      padding="none"
      trigger={
        <Button size="xs" variant="tray" disabled={pickerDisabled} aria-label={t('selectWorkdir')}>
          {cwd ? (
            <ProjectIcon
              monogram={projectMonogram(currentProject?.title || pathBasename(cwd))}
              iconDataUrl={currentProject?.iconDataUrl}
              colorKey={cwd}
            />
          ) : (
            <Folder size={13} aria-hidden="true" className="shrink-0" />
          )}
          <span className="max-w-52 truncate text-foreground">{triggerLabel}</span>
          <ChevronDown size={12} aria-hidden="true" className="shrink-0 opacity-60" />
        </Button>
      }
    >
      <div className="w-72">
        <ComposerDirectoryMenu
          cwd={cwd}
          query={query}
          projects={visibleProjects}
          hasMore={hasMore}
          onQueryChange={handleQueryChange}
          onSelectPath={selectPath}
          onShowMore={showMore}
          onBrowse={handleBrowse}
        />
      </div>
    </Popover>
  );
});
