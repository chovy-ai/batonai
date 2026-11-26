import { describe, expect, it } from 'vitest';
import {
  buildProjectPickerItems,
  NO_PROJECT_VALUE,
  type PickerProject,
  type PickerSummary,
  type ProjectPickerKeyEventLike,
  resolveProjectPickerShortcut,
} from './project-picker-items';

function makeProject(id: string, title: string, path: string, isDefault = false): PickerProject {
  return { id, title, path, isDefault };
}

function makeSummary(
  conversationId: string,
  overrides: Partial<PickerSummary> = {},
): PickerSummary {
  return {
    conversationId,
    title: conversationId,
    cwd: '/Users/dev/alpha',
    provider: 'claude',
    status: 'idle',
    pinned: false,
    archived: false,
    lastMessagePreview: '',
    pendingInteractionCount: 0,
    readCompletionSeq: 0,
    runningDelegations: 0,
    backgroundTasks: 0,
    queueCount: 0,
    createdAt: '2026-11-20T00:00:00Z',
    updatedAt: '2026-11-20T00:00:00Z',
    listSeq: 1,
    ...overrides,
  };
}

describe('buildProjectPickerItems', () => {
  const defaultProject = makeProject('unassigned', '', '/Users/dev/.batonai/unassigned', true);
  const alpha = makeProject('p-alpha', 'Alpha', '/Users/dev/alpha');
  const beta = makeProject('p-beta', 'Beta', '/Users/dev/beta');
  const gamma = makeProject('p-gamma', 'Gamma', '/Users/dev/gamma');
  const hidden = makeProject('p-hidden', 'Hidden', '/Users/dev/hidden');

  it('orders current project, No project, pinned projects, then recent non-side/non-subagent activity', () => {
    const summaries = new Map<string, PickerSummary>([
      [
        'c-alpha',
        makeSummary('c-alpha', {
          projectId: 'p-alpha',
          cwd: '/Users/dev/alpha',
          lastTurnSentAt: '2026-11-25T10:00:00Z',
        }),
      ],
      [
        'c-gamma-side',
        makeSummary('c-gamma-side', {
          projectId: 'p-gamma',
          cwd: '/Users/dev/gamma',
          lastTurnSentAt: '2026-11-26T12:00:00Z',
          side: { sourceConversationId: 'c-alpha' },
        }),
      ],
      [
        'c-gamma-child',
        makeSummary('c-gamma-child', {
          projectId: 'p-gamma',
          cwd: '/Users/dev/gamma',
          lastTurnSentAt: '2026-11-26T13:00:00Z',
          parentConversationId: 'c-alpha',
        }),
      ],
      [
        'c-gamma',
        makeSummary('c-gamma', {
          projectId: 'p-gamma',
          cwd: '/Users/dev/gamma',
          lastTurnSentAt: '2026-11-24T08:00:00Z',
        }),
      ],
    ]);

    const result = buildProjectPickerItems({
      projects: [defaultProject, alpha, beta, gamma, hidden],
      hiddenProjectIds: new Set(['p-hidden']),
      pinnedProjectIds: ['p-beta'],
      summaries,
      currentProjectId: 'p-gamma',
      query: '',
      noProjectLabel: 'No project',
    });

    expect(result.boundCount).toBe(3);
    expect(result.defaultDirectory).toBe('/Users/dev/.batonai/unassigned');
    expect(result.isFiltered).toBe(false);
    expect(
      result.items.map((item) => ({
        value: item.value,
        isCurrent: item.isCurrent,
        pinned: item.pinned,
        shortcutNumber: item.shortcutNumber,
      })),
    ).toEqual([
      { value: 'project:p-gamma', isCurrent: true, pinned: false, shortcutNumber: 1 },
      { value: NO_PROJECT_VALUE, isCurrent: false, pinned: false, shortcutNumber: undefined },
      { value: 'project:p-beta', isCurrent: false, pinned: true, shortcutNumber: 2 },
      { value: 'project:p-alpha', isCurrent: false, pinned: false, shortcutNumber: 3 },
    ]);
  });

  it('matches current project by normalized currentCwd when currentProjectId is absent', () => {
    const result = buildProjectPickerItems({
      projects: [defaultProject, alpha, beta],
      hiddenProjectIds: new Set(),
      pinnedProjectIds: [],
      summaries: new Map(),
      currentCwd: '/Users/dev/beta/',
      query: '',
      noProjectLabel: '无项目',
    });

    expect(result.items[0]?.id).toBe('p-beta');
    expect(result.items[0]?.isCurrent).toBe(true);
    expect(result.items[1]?.value).toBe(NO_PROJECT_VALUE);
  });

  it('places No project first when there is no current bound project and caps shortcuts at 9', () => {
    const manyProjects = Array.from({ length: 11 }, (_, idx) =>
      makeProject(
        `p-${idx + 1}`,
        `Project ${String(idx + 1).padStart(2, '0')}`,
        `/repo/${idx + 1}`,
      ),
    );
    const result = buildProjectPickerItems({
      projects: [defaultProject, ...manyProjects],
      hiddenProjectIds: new Set(),
      pinnedProjectIds: ['p-10', 'p-2'],
      summaries: new Map(),
      query: '',
      noProjectLabel: 'No project',
    });

    expect(result.items[0]?.value).toBe(NO_PROJECT_VALUE);
    expect(result.items[1]?.id).toBe('p-10');
    expect(result.items[1]?.shortcutNumber).toBe(1);
    expect(result.items[2]?.id).toBe('p-2');
    expect(result.items[2]?.shortcutNumber).toBe(2);
    expect(result.items[9]?.shortcutNumber).toBe(9);
    expect(result.items[10]?.shortcutNumber).toBeUndefined();
    expect(result.items[11]?.shortcutNumber).toBeUndefined();
  });

  it('filters by title, path, and No project keywords and re-indexes shortcuts from 1', () => {
    const filtered = buildProjectPickerItems({
      projects: [defaultProject, alpha, beta, gamma],
      hiddenProjectIds: new Set(),
      pinnedProjectIds: [],
      summaries: new Map(),
      currentProjectId: 'p-alpha',
      query: 'beta',
      noProjectLabel: 'No project',
    });

    expect(filtered.isFiltered).toBe(true);
    expect(filtered.items).toHaveLength(1);
    expect(filtered.items[0]?.id).toBe('p-beta');
    expect(filtered.items[0]?.shortcutNumber).toBe(1);

    const noProjectMatch = buildProjectPickerItems({
      projects: [defaultProject, alpha],
      hiddenProjectIds: new Set(),
      pinnedProjectIds: [],
      summaries: new Map(),
      query: '无项目',
      noProjectLabel: 'No project',
    });
    expect(noProjectMatch.items.map((item) => item.value)).toEqual([NO_PROJECT_VALUE]);

    const emptyMatch = buildProjectPickerItems({
      projects: [defaultProject, alpha],
      hiddenProjectIds: new Set(),
      pinnedProjectIds: [],
      summaries: new Map(),
      query: 'definitely-not-found',
      noProjectLabel: 'No project',
    });
    expect(emptyMatch.items).toEqual([]);
  });

  it('still shows No project when zero bound projects exist', () => {
    const result = buildProjectPickerItems({
      projects: [defaultProject],
      hiddenProjectIds: new Set(),
      pinnedProjectIds: [],
      summaries: new Map(),
      query: '',
      noProjectLabel: 'No project',
    });

    expect(result.boundCount).toBe(0);
    expect(result.items.map((item) => item.value)).toEqual([NO_PROJECT_VALUE]);
  });
});

function keyEvent(overrides: Partial<ProjectPickerKeyEventLike>): ProjectPickerKeyEventLike {
  return {
    key: '',
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    defaultPrevented: false,
    repeat: false,
    isComposing: false,
    ...overrides,
  };
}

describe('resolveProjectPickerShortcut', () => {
  const { items } = buildProjectPickerItems({
    projects: [
      makeProject('unassigned', '', '/Users/dev/.batonai/unassigned', true),
      makeProject('p-alpha', 'Alpha', '/Users/dev/alpha'),
      makeProject('p-beta', 'Beta', '/Users/dev/beta'),
    ],
    hiddenProjectIds: new Set(),
    pinnedProjectIds: [],
    summaries: new Map(),
    query: '',
    noProjectLabel: 'No project',
  });

  it('resolves Alt+Mod+N, Mod+O, and Mod+1..9 on mac and non-mac platforms', () => {
    expect(
      resolveProjectPickerShortcut(
        keyEvent({ key: 'n', metaKey: true, altKey: true }),
        items,
        'mac',
      ),
    ).toEqual({ type: 'no-project' });
    expect(
      resolveProjectPickerShortcut(
        keyEvent({ key: 'Dead', code: 'KeyN', metaKey: true, altKey: true }),
        items,
        'mac',
      ),
    ).toEqual({ type: 'no-project' });
    expect(
      resolveProjectPickerShortcut(keyEvent({ key: 'o', ctrlKey: true }), items, 'other'),
    ).toEqual({ type: 'add-folder' });
    expect(
      resolveProjectPickerShortcut(keyEvent({ key: '1', metaKey: true }), items, 'mac'),
    ).toMatchObject({ type: 'select-project', item: { id: 'p-alpha' } });
    expect(
      resolveProjectPickerShortcut(keyEvent({ key: '2', metaKey: true }), items, 'mac'),
    ).toMatchObject({ type: 'select-project', item: { id: 'p-beta' } });
    expect(
      resolveProjectPickerShortcut(keyEvent({ key: '3', metaKey: true }), items, 'mac'),
    ).toBeUndefined();
  });

  it('ignores composing, repeated, or defaultPrevented key events', () => {
    expect(
      resolveProjectPickerShortcut(
        keyEvent({ key: '1', metaKey: true, isComposing: true }),
        items,
        'mac',
      ),
    ).toBeUndefined();
    expect(
      resolveProjectPickerShortcut(
        keyEvent({ key: 'o', metaKey: true, repeat: true }),
        items,
        'mac',
      ),
    ).toBeUndefined();
    expect(
      resolveProjectPickerShortcut(
        keyEvent({ key: 'n', metaKey: true, altKey: true, defaultPrevented: true }),
        items,
        'mac',
      ),
    ).toBeUndefined();
  });
});
