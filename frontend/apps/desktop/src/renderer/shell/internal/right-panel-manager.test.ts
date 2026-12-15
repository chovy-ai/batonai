import type { IShellLayoutDataService, ShellRightPanelStoreRecord } from '@batonai/data-service';
import { describe, expect, it } from 'vitest';
import { RightPanelManager } from './right-panel-manager';
import { ShellModel } from './shell-model';

function createMemoryLayoutData(): IShellLayoutDataService {
  let rightPanel: ShellRightPanelStoreRecord | undefined;
  return {
    _serviceBrand: undefined,
    readLayout: () => undefined,
    saveLayout: () => {},
    readRightPanelStore: () => rightPanel,
    saveRightPanelStore: (next) => {
      rightPanel = next;
    },
    readDetailsSections: () => ({}),
    saveDetailsSections: () => {},
  };
}

describe('RightPanelManager', () => {
  it('isolates surfaces, active tab, and width per conversation scope and persists to v2 storage', () => {
    const layoutData = createMemoryLayoutData();
    const model = new ShellModel();
    const manager = new RightPanelManager(model, layoutData);

    manager.setScope('c:conv-a');
    manager.openSurface({ id: 'files', kind: 'files' });
    manager.openSurface({ id: 'file:src/app.ts', kind: 'file', path: 'src/app.ts' });
    manager.setWidth(620);

    manager.setScope('c:conv-b');
    manager.openSurface({ id: 'diff', kind: 'diff' });
    manager.setWidth(420);

    expect(model.rightPanelSurfaces.map((s) => s.id)).toEqual(['diff']);
    expect(model.rightPanelWidth).toBe(420);

    manager.setScope('c:conv-a');
    expect(model.rightPanelSurfaces.map((s) => s.id)).toEqual(['files', 'file:src/app.ts']);
    expect(model.rightPanelActiveSurfaceId).toBe('file:src/app.ts');
    expect(model.rightPanelWidth).toBe(620);
    manager.dispose();

    const restoredModel = new ShellModel();
    const restored = new RightPanelManager(restoredModel, layoutData);
    restored.restore();
    restored.setScope('c:conv-a');
    expect(restoredModel.rightPanelSurfaces.map((s) => s.id)).toEqual(['files', 'file:src/app.ts']);
    expect(restoredModel.rightPanelWidth).toBe(620);
    restored.dispose();
  });

  it('activates adjacent tabs on close, enters empty state on last close, reorders, and reopens closed tabs', () => {
    const model = new ShellModel();
    const manager = new RightPanelManager(model, createMemoryLayoutData());
    manager.setScope('c:1');
    manager.openSurface({ id: 'subtasks', kind: 'subtasks' });
    manager.openSurface({ id: 'files', kind: 'files' });
    manager.openSurface({ id: 'diff', kind: 'diff' });

    manager.moveSurfaces(['diff'], 'subtasks', 'left');
    expect(model.rightPanelSurfaces.map((s) => s.id)).toEqual(['diff', 'subtasks', 'files']);

    manager.activateSurface('subtasks');
    manager.closeSurface('subtasks');
    expect(model.rightPanelActiveSurfaceId).toBe('files');

    manager.closeAllSurfaces();
    expect(model.rightPanelSurfaces).toHaveLength(0);
    expect(model.rightPanelActiveSurfaceId).toBeNull();
    expect(model.rightPanelOpen).toBe(true);

    manager.reopenLastClosed();
    expect(model.rightPanelSurfaces).toHaveLength(1);
    expect(model.rightPanelActiveSurfaceId).toBe('files');
    manager.dispose();
  });
});
