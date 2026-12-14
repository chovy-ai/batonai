export const ADD_PROJECT_ITEM_VALUE = '__add__';
export const ALL_PROJECTS_ITEM_VALUE = '__all__';
export const POPUP_COLLISION_AVOIDANCE = { side: 'flip', align: 'shift' } as const;

export interface SidebarProjectOption {
  readonly id: string;
  readonly title: string;
  readonly iconDataUrl?: string;
  readonly pinned?: boolean;
}

export interface ConversationProjectFilterLabels {
  readonly filterProjects: string;
  readonly allProjects: string;
  readonly addProject: string;
  readonly searchProjectsPlaceholder?: string;
  readonly noProjectsFound?: string;
  readonly pinProject?: string;
  readonly unpinProject?: string;
  readonly multiSelectHint?: string;
}

export interface ConversationProjectFilterProps {
  readonly projects: readonly SidebarProjectOption[];
  readonly selectedProjectIds: readonly string[];
  readonly labels: ConversationProjectFilterLabels;
  readonly defaultOpen?: boolean;
  readonly onSelectProject: (projectId: string, multi: boolean) => void;
  readonly onSelectAll: () => void;
  readonly onTogglePinProject?: (projectId: string) => void;
  readonly onAddProject: () => void;
}

export function hasShiftKey(event?: Event): boolean {
  return Boolean(event && 'shiftKey' in event && event.shiftKey);
}

export function isProjectOptionKey(value: string | undefined): value is string {
  return Boolean(value && value !== ADD_PROJECT_ITEM_VALUE && value !== ALL_PROJECTS_ITEM_VALUE);
}

export function sortProjectsPinnedFirst(
  projects: readonly SidebarProjectOption[],
): readonly SidebarProjectOption[] {
  return [...projects].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
}

export function orderProjectsWhileOpen(
  projects: readonly SidebarProjectOption[],
  open: boolean,
  openOrderIds: readonly string[] | null,
): readonly SidebarProjectOption[] {
  if (!open || !openOrderIds) {
    return sortProjectsPinnedFirst(projects);
  }
  const orderIndex = new Map(openOrderIds.map((id, index) => [id, index]));
  return [...projects].sort((a, b) => {
    const ai = orderIndex.get(a.id);
    const bi = orderIndex.get(b.id);
    if (ai !== undefined && bi !== undefined) {
      return ai - bi;
    }
    if (ai !== undefined) {
      return -1;
    }
    if (bi !== undefined) {
      return 1;
    }
    return Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
  });
}
