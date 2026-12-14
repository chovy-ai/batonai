import type { EventEmitter } from 'node:events';
import { NativeRequestSchema } from '@batonai/proto/daemon/v1/stream';
import { create } from '@bufbuild/protobuf';
import { expect, it, vi } from 'vitest';
import type { IWindowService } from '../../window/contract/window.interface';

const notifications = vi.hoisted(() => ({
  current: undefined as EventEmitter | undefined,
  failure: undefined as string | undefined,
}));
vi.mock('electron', async () => {
  const { EventEmitter } = await import('node:events');
  return {
    app: {},
    Notification: class extends EventEmitter {
      static isSupported() {
        return true;
      }

      constructor() {
        super();
        notifications.current = this;
      }

      show() {
        if (notifications.failure) {
          this.emit('failed', {}, notifications.failure);
        } else {
          this.emit('show');
        }
      }

      close() {
        this.emit('close');
      }
    },
    Tray: class {},
  };
});

import { NativeService } from './native-service';

it('passes the destination on notification click and surfaces OS notification errors', async () => {
  const window: IWindowService = {
    _serviceBrand: undefined,
    create: vi.fn(),
    focus: vi.fn(),
    openDestination: vi.fn(),
    destroy: vi.fn(),
  };
  const native = new NativeService(window);
  const request = create(NativeRequestSchema, {
    requestId: 'done',
    operation: {
      case: 'showNotification',
      value: { title: 'Completed', destination: '/tasks/1' },
    },
  });
  await native.execute(request);
  expect(window.openDestination).not.toHaveBeenCalled();
  notifications.current?.emit('click');
  expect(window.openDestination).toHaveBeenCalledWith('/tasks/1');
  notifications.failure = 'Notifications are not allowed';
  await expect(native.execute(request)).rejects.toThrow('Notifications are not allowed');
  native.dispose();
});
