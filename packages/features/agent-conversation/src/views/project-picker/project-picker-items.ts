import type { IConversationListModel } from '../../agent-conversation/agent-conversation.interface';

export type PickerProject = IConversationListModel['projects'][number];
export type PickerSummary =
  IConversationListModel['summaries'] extends ReadonlyMap<string, infer Summary> ? Summary : never;

import { compactWorkdir, pathBasename, projectMonogram } from '../conversation-presentation';

export const NO_PROJECT_VALUE = 'project:unassigned';

export interface ProjectPickerItem {
  readonly value: string;
  readonly id: string;
  readonly title: string;
  readonly path: string;
  readonly displayPath: string;
  readonly monogram: string;
  readonly iconDataUrl?: string;
  readonly isDefault: boolean;
  readonly isCurrent: boolean;
  readonly pinned: boolean;
  /** 1..9 quick shortcut index for visible bound projects; undefined for No project or >9. */
  readonly shortcutNumber?: number;
}

export interface BuildProjectPickerInput {
  readonly projects: readonly PickerProject[];
  readonly hiddenProjectIds: ReadonlySet<string>;
  readonly pinnedProjectIds: readonly string[];
  readonly summaries: ReadonlyMap<string, PickerSummary>;
  readonly currentProjectId?: string;
  readonly currentCwd?: string;
  readonly query: string;
  readonly noProjectLabel: string;
  readonly noProjectKeywords?: readonly string[];
}

export interface BuildProjectPickerResult {
  readonly items: readonly ProjectPickerItem[];
  readonly boundCount: number;
  readonly isFiltered: boolean;
  readonly defaultDirectory: string | undefined;
}

function normalizePath(value: string | undefined): string {
  if (!value) {
    return '';
  }
  const trimmed = value.trim().replaceAll('\\', '/').replace(/\/+$/, '');
  return trimmed || value.trim();
}

function projectActivityMap(
  projects: readonly PickerProject[],
  summaries: ReadonlyMap<string, PickerSummary>,
): Map<string, number> {
  const byPath = new Map(projects.map((project) => [normalizePath(project.path), project.id]));
  const byId = new Set(projects.map((project) => project.id));
  const activity = new Map<string, number>();

  for (const summary of summaries.values()) {
    if (summary.side || summary.parentConversationId) {
      continue;
    }
    const projectId =
      (summary.projectId && byId.has(summary.projectId) ? summary.projectId : undefined) ??
      byPath.get(normalizePath(summary.cwd));
    if (!projectId) {
      continue;
    }
    const ts = Date.parse(summary.lastTurnSentAt ?? summary.updatedAt ?? summary.createdAt);
    if (Number.isNaN(ts)) {
      continue;
    }
    const prev = activity.get(projectId) ?? 0;
    if (ts > prev) {
      activity.set(projectId, ts);
    }
  }
  return activity;
}

function findCurrentBoundProject(
  boundProjects: readonly PickerProject[],
  currentProjectId?: string,
  currentCwd?: string,
): PickerProject | undefined {
  if (currentProjectId) {
    const byId = boundProjects.find((project) => project.id === currentProjectId);
    if (byId) {
      return byId;
    }
  }
  const normalizedCurrentCwd = normalizePath(currentCwd);
  return normalizedCurrentCwd
    ? boundProjects.find((project) => normalizePath(project.path) === normalizedCurrentCwd)
    : undefined;
}

function compareBoundProjects(
  a: PickerProject,
  b: PickerProject,
  currentId: string | undefined,
  pinnedOrder: ReadonlyMap<string, number>,
  activity: ReadonlyMap<string, number>,
): number {
  const currentDiff = Number(a.id !== currentId) - Number(b.id !== currentId);
  if (currentDiff !== 0) {
    return currentDiff;
  }
  const aPin = pinnedOrder.get(a.id) ?? Number.POSITIVE_INFINITY;
  const bPin = pinnedOrder.get(b.id) ?? Number.POSITIVE_INFINITY;
  if (aPin !== bPin) {
    return aPin - bPin;
  }
  const activityDiff = (activity.get(b.id) ?? 0) - (activity.get(a.id) ?? 0);
  if (activityDiff !== 0) {
    return activityDiff;
  }
  return a.title.localeCompare(b.title) || a.path.localeCompare(b.path);
}

function assemblePickerItems(
  matchingBound: readonly PickerProject[],
  noProjectItem: ProjectPickerItem,
  options: {
    readonly isFiltered: boolean;
    readonly includeNoProject: boolean;
    readonly currentBoundId?: string;
    readonly pinnedOrder: ReadonlyMap<string, number>;
  },
): ProjectPickerItem[] {
  const toBoundItem = (project: PickerProject, shortcutIndex: number): ProjectPickerItem => {
    const title = project.title.trim() || pathBasename(project.path) || project.path;
    return {
      value: `project:${project.id}`,
      id: project.id,
      title,
      path: project.path,
      displayPath: compactWorkdir(project.path),
      monogram: projectMonogram(title),
      iconDataUrl: project.iconDataUrl,
      isDefault: false,
      isCurrent: project.id === options.currentBoundId,
      pinned: options.pinnedOrder.has(project.id),
      shortcutNumber: shortcutIndex <= 9 ? shortcutIndex : undefined,
    };
  };

  const boundItems = matchingBound.map((project, index) => toBoundItem(project, index + 1));
  if (!options.includeNoProject) {
    return boundItems;
  }
  if (options.isFiltered) {
    return [...boundItems, noProjectItem];
  }
  if (options.currentBoundId && boundItems[0]?.id === options.currentBoundId) {
    return [boundItems[0], noProjectItem, ...boundItems.slice(1)];
  }
  return [noProjectItem, ...boundItems];
}

export function buildProjectPickerItems({
  projects,
  hiddenProjectIds,
  pinnedProjectIds,
  summaries,
  currentProjectId,
  currentCwd,
  query,
  noProjectLabel,
  noProjectKeywords = [],
}: BuildProjectPickerInput): BuildProjectPickerResult {
  const defaultProject = projects.find((project) => project.isDefault);
  const boundProjects = projects.filter(
    (project) => !project.isDefault && !hiddenProjectIds.has(project.id),
  );
  const currentBound = findCurrentBoundProject(boundProjects, currentProjectId, currentCwd);
  const pinnedOrder = new Map(pinnedProjectIds.map((id, index) => [id, index]));
  const activity = projectActivityMap(boundProjects, summaries);

  const sortedBound = [...boundProjects].sort((a, b) =>
    compareBoundProjects(a, b, currentBound?.id, pinnedOrder, activity),
  );

  const needle = query.trim().toLowerCase();
  const isFiltered = needle.length > 0;
  const matchingBound = isFiltered
    ? sortedBound.filter(
        (project) =>
          project.title.toLowerCase().includes(needle) ||
          project.path.toLowerCase().includes(needle) ||
          compactWorkdir(project.path).toLowerCase().includes(needle),
      )
    : sortedBound;

  const noProjectSearchTerms = [
    noProjectLabel,
    'no project',
    'unassigned',
    '无项目',
    ...noProjectKeywords,
  ];
  const includeNoProject =
    !isFiltered || noProjectSearchTerms.some((term) => term.toLowerCase().includes(needle));

  const noProjectItem: ProjectPickerItem = {
    value: NO_PROJECT_VALUE,
    id: defaultProject?.id ?? 'unassigned',
    title: noProjectLabel,
    path: defaultProject?.path ?? '',
    displayPath: defaultProject?.path ? compactWorkdir(defaultProject.path) : '',
    monogram: '',
    isDefault: true,
    isCurrent: false,
    pinned: false,
  };

  return {
    items: assemblePickerItems(matchingBound, noProjectItem, {
      isFiltered,
      includeNoProject,
      currentBoundId: currentBound?.id,
      pinnedOrder,
    }),
    boundCount: boundProjects.length,
    isFiltered,
    defaultDirectory: defaultProject?.path,
  };
}

export interface ProjectPickerKeyEventLike {
  readonly key: string;
  readonly code?: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
  readonly defaultPrevented: boolean;
  readonly repeat: boolean;
  readonly isComposing: boolean;
}

export type ProjectPickerShortcutAction =
  | { readonly type: 'no-project' }
  | { readonly type: 'add-folder' }
  | { readonly type: 'select-project'; readonly item: ProjectPickerItem };

function parseShortcutDigit(event: ProjectPickerKeyEventLike): number | undefined {
  if (/^[1-9]$/.test(event.key)) {
    return Number(event.key);
  }
  const codeMatch = event.code ? /^Digit([1-9])$/.exec(event.code) : null;
  return codeMatch ? Number(codeMatch[1]) : undefined;
}

export function resolveProjectPickerShortcut(
  event: ProjectPickerKeyEventLike,
  items: readonly ProjectPickerItem[],
  platform: 'mac' | 'windows' | 'other',
): ProjectPickerShortcutAction | undefined {
  if (event.defaultPrevented || event.repeat || event.isComposing) {
    return undefined;
  }
  const mod =
    platform === 'mac' ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  if (!mod || event.shiftKey) {
    return undefined;
  }
  const lower = event.key.toLowerCase();
  if (event.altKey && (lower === 'n' || event.code === 'KeyN')) {
    return { type: 'no-project' };
  }
  if (event.altKey) {
    return undefined;
  }
  if (lower === 'o' || event.code === 'KeyO') {
    return { type: 'add-folder' };
  }
  const digit = parseShortcutDigit(event);
  if (digit !== undefined) {
    const item = items.find((entry) => entry.shortcutNumber === digit);
    if (item) {
      return { type: 'select-project', item };
    }
  }
  return undefined;
}
