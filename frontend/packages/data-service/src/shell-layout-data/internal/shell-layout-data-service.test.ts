import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { IAppStorageService } from '@batonai/infra';
import { describe, expect, it } from 'vitest';
import { IShellLayoutDataService } from '../contract/shell-layout-data.interface';
import { ShellLayoutDataService } from './shell-layout-data-service';

function createContainer(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));
  const container = new InstantiationService(
    new ServiceRegistry()
      .registerInstance(IAppStorageService, {
        _serviceBrand: undefined,
        read: (key) => store.get(key) ?? null,
        write: (key, value) => {
          store.set(key, value);
        },
        remove: (key) => {
          store.delete(key);
        },
      })
      .register(IShellLayoutDataService, ShellLayoutDataService),
  );
  return { container, service: getService(container, IShellLayoutDataService), store };
}

describe('ShellLayoutDataService', () => {
  it('round-trips layout, right panel store, and details sections', () => {
    const { container, service } = createContainer();
    try {
      expect(service.readLayout()).toBeUndefined();
      expect(service.readRightPanelStore()).toBeUndefined();
      expect(service.readDetailsSections()).toEqual({});

      service.saveLayout({
        sidebarOpen: false,
        sidebarWidth: 280,
        rightPanelOpen: true,
        rightPanelTab: 'diff',
        rightPanelWidth: 520,
      });
      expect(service.readLayout()).toEqual({
        sidebarOpen: false,
        sidebarWidth: 280,
        rightPanelOpen: true,
        rightPanelTab: 'diff',
        rightPanelWidth: 520,
      });

      service.saveRightPanelStore({
        version: 2,
        byScope: {
          'c:1': {
            isOpen: true,
            activeSurfaceId: 'diff',
            surfaces: [{ id: 'diff', kind: 'diff' }],
            width: 500,
            maximized: false,
          },
        },
      });
      expect(service.readRightPanelStore()?.byScope['c:1']?.surfaces).toEqual([
        { id: 'diff', kind: 'diff' },
      ]);

      service.saveDetailsSections({ tasks: false, files: true });
      expect(service.readDetailsSections()).toEqual({ tasks: false, files: true });
    } finally {
      container.dispose();
    }
  });

  it('ignores malformed persisted payloads', () => {
    const { container, service } = createContainer({
      'batonai.shell.layout.v1': '{broken',
      'batonai.rightPanel.v2': '{"version":1}',
      'batonai.details.sections.v1': '{"tasks":"not-boolean"}',
    });
    try {
      expect(service.readLayout()).toBeUndefined();
      expect(service.readRightPanelStore()).toBeUndefined();
      expect(service.readDetailsSections()).toEqual({});
    } finally {
      container.dispose();
    }
  });
});
