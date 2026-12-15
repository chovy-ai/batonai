import { InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { Emitter } from '@batonai/bedrock/event';
import {
  IShellLayoutDataService,
  type ShellDetailsSectionsRecord,
  type ShellLayoutRecord,
  type ShellRightPanelStoreRecord,
} from '@batonai/data-service';
import { type DaemonStreamStatus, IDaemonStreamService } from '@batonai/infra';
import { expect, it } from 'vitest';
import { ShellService } from './shell-service';

function createMemoryLayoutData(): IShellLayoutDataService {
  let layout: ShellLayoutRecord | undefined;
  let rightPanel: ShellRightPanelStoreRecord | undefined;
  let detailsSections: ShellDetailsSectionsRecord = {};
  return {
    _serviceBrand: undefined,
    readLayout: () => layout,
    saveLayout: (next) => {
      layout = next;
    },
    readRightPanelStore: () => rightPanel,
    saveRightPanelStore: (next) => {
      rightPanel = next;
    },
    readDetailsSections: () => detailsSections,
    saveDetailsSections: (next) => {
      detailsSections = next;
    },
  };
}

function createFakeStream() {
  const emitter = new Emitter<[DaemonStreamStatus]>();
  let status: DaemonStreamStatus = 'connecting';
  const stream: IDaemonStreamService = {
    _serviceBrand: undefined,
    get status() {
      return status;
    },
    onDidChangeStatus: emitter.event,
    start() {},
    onResync: () => ({ dispose() {} }),
    subscribe: () => ({ ready: Promise.resolve(true), dispose() {} }),
    dispose() {
      emitter.dispose();
    },
  };
  return {
    stream,
    emitStatus(next: DaemonStreamStatus) {
      status = next;
      emitter.fire(next);
    },
  };
}

function createShellService(
  layoutData: IShellLayoutDataService,
  stream: IDaemonStreamService,
): ShellService {
  const registry = new ServiceRegistry()
    .registerInstance(IShellLayoutDataService, layoutData)
    .registerInstance(IDaemonStreamService, stream);
  const instantiation = new InstantiationService(registry);
  return instantiation.createInstance(ShellService);
}

it('clamps widths, persists layout, and tracks daemon stream status', () => {
  const layoutData = createMemoryLayoutData();
  const fake = createFakeStream();
  const service = createShellService(layoutData, fake.stream);
  try {
    service.start();
    expect(service.model.sidebarWidth).toBe(256);
    expect(service.model.daemonStatus).toBe('connecting');

    service.setSidebarWidth(100);
    expect(service.model.sidebarWidth).toBe(208);

    service.openRightPanel('diff');
    service.setRightPanelWidth(200);
    expect(service.model.rightPanelOpen).toBe(true);
    expect(service.model.rightPanelTab).toBe('diff');
    expect(service.model.rightPanelWidth).toBe(360);

    service.setDetailsSectionVisible('tasks', false);
    expect(service.model.detailsVisibleSections).toEqual({ tasks: false });

    fake.emitStatus('connected');
    expect(service.model.daemonStatus).toBe('connected');

    service.setCommandPaletteOpen(true);
    expect(service.model.commandPaletteOpen).toBe(true);
  } finally {
    service.dispose();
  }

  const restored = createShellService(layoutData, fake.stream);
  try {
    restored.start();
    expect(restored.model.sidebarWidth).toBe(208);
    expect(restored.model.rightPanelOpen).toBe(true);
    expect(restored.model.rightPanelTab).toBe('diff');
    expect(restored.model.rightPanelWidth).toBe(360);
    expect(restored.model.detailsVisibleSections).toEqual({ tasks: false });
  } finally {
    restored.dispose();
  }
});
