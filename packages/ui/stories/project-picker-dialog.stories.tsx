import { defineMessages } from '@batonai/bedrock/i18n';
import { formatShortcut, type ShortcutKey, usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, CommandDialog, type CommandOption, ProjectIcon } from '@batonai/ui/components';
import { FolderPlus, Pin } from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type MouseEvent, type PointerEvent, useMemo, useState } from 'react';

const meta = {
  title: 'Components/Project Picker Dialog',
  tags: ['catalog'],
} satisfies Meta;
export default meta;

const storyMessages = defineMessages('ui-story-project-picker', {
  'zh-CN': {
    openTrigger: '打开新建对话项目选择弹窗',
    selectedNotice: '已选择「{title}」',
    returnedNotice: '已返回命令面板',
    addFolderNotice: '已触发添加项目文件夹',
    title: '选择项目',
    placeholder: '搜索项目或路径…',
    backPlaceholder: '搜索…',
    group: '项目',
    matchingGroup: '匹配的项目 ({count})',
    current: '当前',
    local: '本地',
    noProject: '无项目',
    addFolder: '添加项目文件夹…',
    pin: '置顶项目 {name}',
    unpin: '取消置顶 {name}',
    emptyTitle: '尚未绑定任何项目',
    emptyQuery: '没有匹配「{query}」的已绑定项目',
    emptyHint: '绑定本地文件夹，或直接开始无项目对话',
    boundCount: '{count} 个已绑定项目',
    filtered: '已筛选',
  },
  'en-US': {
    openTrigger: 'Open project picker dialog',
    selectedNotice: 'Selected "{title}"',
    returnedNotice: 'Returned to command palette',
    addFolderNotice: 'Triggered add project folder',
    title: 'Select project',
    placeholder: 'Search projects or paths…',
    backPlaceholder: 'Search…',
    group: 'Projects',
    matchingGroup: 'Matching projects ({count})',
    current: 'Current',
    local: 'Local',
    noProject: 'No project',
    addFolder: 'Add project folder…',
    pin: 'Pin project {name}',
    unpin: 'Unpin project {name}',
    emptyTitle: 'No matching projects',
    emptyQuery: 'No bound projects matching "{query}"',
    emptyHint: 'Bind a local folder or start an unassigned conversation',
    boundCount: '{count} bound projects',
    filtered: 'Filtered',
  },
});

interface DemoProject {
  readonly id: string;
  readonly title: string;
  readonly path: string;
  readonly monogram: string;
  readonly isDefault?: boolean;
  readonly isCurrent?: boolean;
}

const demoProjects: readonly DemoProject[] = [
  {
    id: 'batonai',
    title: 'chovy-ai/batonai',
    path: '/Users/zhengweibin/Desktop/new-multica',
    monogram: 'BA',
    isCurrent: true,
  },
  {
    id: 'unassigned',
    title: '',
    path: '',
    monogram: '',
    isDefault: true,
  },
  {
    id: 'chovy-multica',
    title: 'chovy-multica',
    path: '/Users/zhengweibin/Desktop/chovy-multica',
    monogram: 'CM',
  },
  {
    id: 'multica',
    title: 'multica',
    path: '/Users/zhengweibin/Desktop/share-workspace/multica',
    monogram: 'MA',
  },
  {
    id: 'baton-docs',
    title: 'baton-docs',
    path: '/Users/zhengweibin/Desktop/baton-docs',
    monogram: 'BD',
  },
];

const noProjectShortcut: readonly ShortcutKey[] = ['Alt', 'Mod', 'N'];
const addFolderShortcut: readonly ShortcutKey[] = ['Mod', 'O'];

function stopRowSelect(event: PointerEvent<HTMLButtonElement> | MouseEvent<HTMLButtonElement>) {
  event.preventDefault();
  event.stopPropagation();
}

function buildDemoOption(
  project: DemoProject,
  options: {
    readonly groupHeading: string;
    readonly currentLabel: string;
    readonly localLabel: string;
    readonly noProjectLabel: string;
    readonly pinLabel: string;
    readonly pinned: boolean;
    readonly shortcutIndex: number;
    readonly onTogglePin: (event: MouseEvent<HTMLButtonElement>) => void;
  },
): CommandOption {
  const title = project.isDefault ? options.noProjectLabel : project.title;
  const subtitle = project.isDefault
    ? undefined
    : [project.isCurrent ? options.currentLabel : undefined, options.localLabel, project.path]
        .filter(Boolean)
        .join(' · ');
  const shortcut = project.isDefault
    ? noProjectShortcut
    : (['Mod', String(options.shortcutIndex)] as const);
  const trailing = project.isDefault ? undefined : (
    <span
      data-slot="project-picker-pin"
      className={
        options.pinned
          ? 'group/pin inline-flex'
          : 'group/pin inline-flex opacity-0 motion-safe:transition-opacity group-hover/command-item:opacity-100 group-data-[selected=true]/command-item:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100'
      }
    >
      <Button
        variant="subtle"
        size="icon-xs"
        data-project-id={project.id}
        data-pinned={options.pinned ? 'true' : 'false'}
        aria-label={options.pinLabel}
        aria-pressed={options.pinned}
        onPointerDown={stopRowSelect}
        onClick={options.onTogglePin}
      >
        <span
          className={
            options.pinned
              ? 'inline-flex text-subtle-foreground group-hover/pin:text-foreground'
              : 'inline-flex text-dim-foreground group-hover/pin:text-foreground'
          }
        >
          <Pin
            size={13}
            className="size-3.25"
            weight={options.pinned ? 'fill' : undefined}
            aria-hidden="true"
          />
        </span>
      </Button>
    </span>
  );
  return {
    value: project.id,
    label: title,
    description: subtitle,
    group: options.groupHeading,
    icon: (
      <ProjectIcon
        size="sm"
        isDefault={Boolean(project.isDefault)}
        monogram={project.monogram}
        colorKey={project.path}
      />
    ),
    shortcut,
    trailing,
  };
}

function ProjectPickerStory({
  showBack = false,
  initialQuery = '',
  initialPinnedIds = ['batonai', 'chovy-multica'],
  projects = demoProjects,
}: {
  readonly showBack?: boolean;
  readonly initialQuery?: string;
  readonly initialPinnedIds?: readonly string[];
  readonly projects?: readonly DemoProject[];
}) {
  const t = useTranslator(storyMessages);
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState(initialQuery);
  const [pinnedIds, setPinnedIds] = useState<readonly string[]>(initialPinnedIds);
  const [selectedNotice, setSelectedNotice] = useState('');

  const togglePin = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    stopRowSelect(event);
    const id = event.currentTarget.dataset.projectId;
    if (!id) {
      return;
    }
    setPinnedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  });

  const handleSelect = usePersistCallback((value: string) => {
    const target = projects.find((project) => project.id === value);
    if (!target) {
      setSelectedNotice('');
      return;
    }
    const title = target.isDefault ? t('noProject') : target.title;
    setSelectedNotice(t('selectedNotice', { title }));
  });

  const handleBack = usePersistCallback(() => {
    setSelectedNotice(t('returnedNotice'));
  });

  const handleAddFolder = usePersistCallback(() => {
    setSelectedNotice(t('addFolderNotice'));
  });

  const needle = query.trim().toLowerCase();
  const visibleProjects = useMemo(() => {
    if (!needle) {
      return projects;
    }
    return projects.filter(
      (project) =>
        !project.isDefault &&
        (project.title.toLowerCase().includes(needle) ||
          project.path.toLowerCase().includes(needle)),
    );
  }, [needle, projects]);

  const boundCount = useMemo(
    () => projects.filter((project) => !project.isDefault).length,
    [projects],
  );

  const options = useMemo<readonly CommandOption[]>(() => {
    let shortcutIndex = 1;
    const groupHeading = needle
      ? t('matchingGroup', { count: visibleProjects.length })
      : t('group');
    const currentLabel = t('current');
    const localLabel = t('local');
    const noProjectLabel = t('noProject');
    return visibleProjects.map((project) => {
      const pinned = pinnedIds.includes(project.id);
      return buildDemoOption(project, {
        groupHeading,
        currentLabel,
        localLabel,
        noProjectLabel,
        pinLabel: pinned ? t('unpin', { name: project.title }) : t('pin', { name: project.title }),
        pinned,
        shortcutIndex: project.isDefault ? 0 : shortcutIndex++,
        onTogglePin: togglePin,
      });
    });
  }, [needle, pinnedIds, t, visibleProjects]);

  const footerMeta = needle
    ? t('filtered')
    : showBack
      ? undefined
      : t('boundCount', { count: boundCount });

  return (
    <div className="flex min-h-96 flex-col items-start gap-3 p-6">
      <div className="flex items-center gap-3">
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          {t('openTrigger')}
        </Button>
        {selectedNotice && (
          <span role="status" className="text-caption text-muted-foreground">
            {selectedNotice}
          </span>
        )}
      </div>
      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title={t('title')}
        placeholder={showBack ? t('backPlaceholder') : t('placeholder')}
        options={options}
        onSelect={handleSelect}
        searchValue={query}
        onSearchChange={setQuery}
        shouldFilter={false}
        onBack={showBack ? handleBack : undefined}
        shortcutVariant="plain"
        iconAlign="start"
        footerSurface="subtle"
        shortcut={false}
        closeOnSelect={false}
        listFooter={
          visibleProjects.length > 0 ? (
            <div
              data-slot="project-picker-add-folder"
              className="w-full [&>button]:w-full [&>button]:justify-between [&>button]:rounded-lg [&>button]:pr-3 [&>button]:pl-2.5 [&>button]:text-label [&>button]:font-normal [&>button]:text-subtle-foreground [&>button]:hover:text-foreground"
            >
              <Button variant="subtle" size="lg" onClick={handleAddFolder}>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground">
                    <FolderPlus size={15} className="size-3.75" aria-hidden="true" />
                  </span>
                  <span className="truncate">{t('addFolder')}</span>
                </span>
                <span className="min-w-6 shrink-0 text-right font-mono text-meta text-muted-foreground tabular-nums">
                  {formatShortcut(addFolderShortcut)}
                </span>
              </Button>
            </div>
          ) : undefined
        }
        emptyContent={
          <div
            data-slot="project-picker-empty"
            className="grid min-h-32 place-content-center justify-items-center gap-1.5 py-5"
          >
            <p className="text-label font-medium text-muted-foreground">
              {needle ? t('emptyQuery', { query: query.trim() }) : t('emptyTitle')}
            </p>
            <p className="text-meta text-dim-foreground">{t('emptyHint')}</p>
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-3 [&>button]:h-7.5 [&>button]:rounded-md [&>button]:px-3 [&>button]:text-meta [&>button:last-child]:border [&>button:last-child]:border-control">
              <Button size="sm" onClick={handleAddFolder}>
                <FolderPlus size={14} className="size-3.5" aria-hidden="true" />
                <span>{t('addFolder')}</span>
                <span className="ml-0.5 font-mono text-meta opacity-75">
                  {formatShortcut(addFolderShortcut)}
                </span>
              </Button>
              <Button size="sm" variant="secondary" onClick={() => handleSelect('unassigned')}>
                <span>{t('noProject')}</span>
                <span className="ml-0.5 font-mono text-meta text-muted-foreground">
                  {formatShortcut(noProjectShortcut)}
                </span>
              </Button>
            </div>
          </div>
        }
        footer={
          footerMeta ? (
            <span className="shrink-0 text-micro text-dim-foreground tabular-nums">
              {footerMeta}
            </span>
          ) : undefined
        }
      />
    </div>
  );
}

export const Default: StoryObj = {
  render: () => <ProjectPickerStory />,
};

export const DrillInWithBack: StoryObj = {
  render: () => (
    <ProjectPickerStory showBack initialPinnedIds={[]} projects={demoProjects.slice(0, 4)} />
  ),
};

export const Filtered: StoryObj = {
  render: () => (
    <ProjectPickerStory
      initialQuery="multica"
      initialPinnedIds={[]}
      projects={demoProjects.slice(1)}
    />
  ),
};

export const EmptySearch: StoryObj = {
  render: () => <ProjectPickerStory initialQuery="not-found" />,
};
