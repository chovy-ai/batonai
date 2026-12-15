import { Disposable } from '@batonai/bedrock/dispose';
import { IAppStorageService } from '@batonai/infra';
import { z } from 'zod';
import type {
  IShellLayoutDataService,
  ShellDetailsSectionsRecord,
  ShellLayoutRecord,
  ShellRightPanelStoreRecord,
  ShellRightPanelSurface,
  ShellScopedRightPanelState,
} from '../contract/shell-layout-data.interface';

const LAYOUT_KEY = 'batonai.shell.layout.v1';
const RIGHT_PANEL_KEY = 'batonai.rightPanel.v2';
const DETAILS_SECTIONS_KEY = 'batonai.details.sections.v1';

const rightPanelTabSchema = z.enum(['subtasks', 'diff', 'files', 'preview', 'terminal']);

const layoutSchema = z.object({
  sidebarOpen: z.boolean().optional(),
  sidebarWidth: z.number().finite().optional(),
  rightPanelOpen: z.boolean().optional(),
  rightPanelTab: rightPanelTabSchema.optional(),
  rightPanelWidth: z.number().finite().optional(),
});

const detailsSectionsSchema = z.record(z.string(), z.boolean());

function isValidSurface(candidate: unknown): candidate is ShellRightPanelSurface {
  if (!candidate || typeof candidate !== 'object') {
    return false;
  }
  const obj = candidate as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.kind !== 'string') {
    return false;
  }
  switch (obj.kind) {
    case 'subtasks':
    case 'diff':
    case 'files':
      return obj.id === obj.kind;
    case 'file':
      return typeof obj.path === 'string' && obj.id.startsWith('file:');
    case 'preview':
      return obj.id.startsWith('preview:');
    case 'thread':
      return (
        obj.id.startsWith('thread:') &&
        typeof obj.targetId === 'string' &&
        (obj.threadKind === 'subtask' || obj.threadKind === 'side-chat')
      );
    default:
      return false;
  }
}

export class ShellLayoutDataService extends Disposable implements IShellLayoutDataService {
  static readonly deps = [IAppStorageService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly storage: IAppStorageService) {
    super();
  }

  readLayout(): ShellLayoutRecord | undefined {
    const raw = this.storage.read(LAYOUT_KEY);
    if (!raw) {
      return undefined;
    }
    try {
      const parsed = layoutSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : undefined;
    } catch {
      return undefined;
    }
  }

  saveLayout(layout: ShellLayoutRecord): void {
    this.storage.write(LAYOUT_KEY, JSON.stringify(layout));
  }

  readRightPanelStore(): ShellRightPanelStoreRecord | undefined {
    const raw = this.storage.read(RIGHT_PANEL_KEY);
    if (!raw) {
      return undefined;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<ShellRightPanelStoreRecord>;
      if (parsed.version !== 2 || !parsed.byScope || typeof parsed.byScope !== 'object') {
        return undefined;
      }
      const byScope: Record<string, ShellScopedRightPanelState> = {};
      for (const [key, value] of Object.entries(parsed.byScope)) {
        if (!value || typeof value !== 'object') {
          continue;
        }
        const surfaces = Array.isArray(value.surfaces) ? value.surfaces.filter(isValidSurface) : [];
        const activeSurfaceId =
          typeof value.activeSurfaceId === 'string' &&
          surfaces.some((surface) => surface.id === value.activeSurfaceId)
            ? value.activeSurfaceId
            : (surfaces[0]?.id ?? null);
        byScope[key] = {
          isOpen: Boolean(value.isOpen),
          activeSurfaceId,
          surfaces,
          width: typeof value.width === 'number' && Number.isFinite(value.width) ? value.width : 0,
          maximized: Boolean(value.maximized),
        };
      }
      return { version: 2, byScope };
    } catch {
      return undefined;
    }
  }

  saveRightPanelStore(store: ShellRightPanelStoreRecord): void {
    this.storage.write(RIGHT_PANEL_KEY, JSON.stringify(store));
  }

  readDetailsSections(): ShellDetailsSectionsRecord {
    const raw = this.storage.read(DETAILS_SECTIONS_KEY);
    if (!raw) {
      return {};
    }
    try {
      const parsed = detailsSectionsSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : {};
    } catch {
      return {};
    }
  }

  saveDetailsSections(sections: ShellDetailsSectionsRecord): void {
    this.storage.write(DETAILS_SECTIONS_KEY, JSON.stringify(sections));
  }
}
