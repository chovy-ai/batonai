import { Disposable } from '@batonai/bedrock/dispose';
import type { NativeRequest, ShowNotification } from '@batonai/proto/daemon/v1/stream';
import { app, Notification, Tray } from 'electron';
import { IWindowService } from '../../window/contract/window.interface';
import type { INativeService } from '../contract/native.interface';

export class NativeService extends Disposable implements INativeService {
  static readonly deps = [IWindowService] as const;
  declare readonly _serviceBrand: undefined;
  private readonly notifications = new Set<Notification>();
  private tray?: Tray;
  private disposed = false;

  constructor(private readonly window: IWindowService) {
    super();
  }

  async execute(request: NativeRequest): Promise<void> {
    if (this.disposed || !request.requestId) {
      throw new Error('Invalid native request');
    }
    const { operation } = request;
    switch (operation.case) {
      case 'showNotification':
        await this.showNotification(operation.value);
        return;
      case 'setBadge':
        if (operation.value.count > 2_147_483_647 || !app.setBadgeCount(operation.value.count)) {
          throw new Error('Could not set app badge');
        }
        return;
      case 'setTray':
        if (!operation.value.visible) {
          this.tray?.destroy();
          this.tray = undefined;
          return;
        }
        if (!this.tray) {
          const icon = await app.getFileIcon(app.getPath('exe'));
          if (this.disposed) {
            return;
          }
          this.tray = new Tray(icon);
          this.tray.on('click', () => this.window.focus());
        }
        this.tray.setToolTip(operation.value.tooltip);
        return;
      default:
        throw new Error('Unsupported native operation');
    }
  }

  private showNotification({ title, body, destination }: ShowNotification): Promise<void> {
    if (!Notification.isSupported()) {
      throw new Error('System notifications are unavailable');
    }
    const notification = new Notification({ title, body });
    this.notifications.add(notification);
    const remove = () => this.notifications.delete(notification);
    notification.once('close', remove);
    notification.once('click', () => {
      remove();
      if (destination) {
        this.window.openDestination(destination);
      } else {
        this.window.focus();
      }
    });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        remove();
        notification.close();
        reject(new Error('Timed out waiting for the notification provider'));
      }, 10_000);
      notification.once('show', () => {
        clearTimeout(timer);
        resolve();
      });
      notification.once('failed', (_event, error) => {
        clearTimeout(timer);
        remove();
        reject(new Error(error));
      });
      notification.show();
    });
  }

  override dispose(): void {
    this.disposed = true;
    for (const notification of this.notifications) {
      notification.close();
    }
    this.notifications.clear();
    this.tray?.destroy();
    this.tray = undefined;
    super.dispose();
  }
}
