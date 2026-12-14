import { Emitter } from '@batonai/bedrock/event';
import type { DaemonStreamStatus, IAppStorageService, IDaemonStreamService } from '@batonai/infra';
import { expect, it } from 'vitest';
import { ShellService } from './shell-service';

function createMemoryStorage(): IAppStorageService {
  const store = new Map<string, string>();
  return {
    _serviceBrand: undefined,
    read: (key) => store.get(key) ?? null,
    write: (key, value) => {
      store.set(key, value);
    },
    remove: (key) => {
      store.delete(key);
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

it('clamps widths, persists layout, and tracks daemon stream status', () => {
  const storage = createMemoryStorage();
  const fake = createFakeStream();
  const service = new ShellService(storage, fake.stream);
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

    fake.emitStatus('connected');
    expect(service.model.daemonStatus).toBe('connected');

    service.setCommandPaletteOpen(true);
    expect(service.model.commandPaletteOpen).toBe(true);
  } finally {
    service.dispose();
  }

  const restored = new ShellService(storage, fake.stream);
  try {
    restored.start();
    expect(restored.model.sidebarWidth).toBe(208);
    expect(restored.model.rightPanelOpen).toBe(true);
    expect(restored.model.rightPanelTab).toBe('diff');
    expect(restored.model.rightPanelWidth).toBe(360);
  } finally {
    restored.dispose();
  }
});
