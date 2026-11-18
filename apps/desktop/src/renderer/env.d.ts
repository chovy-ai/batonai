/// <reference types="vite/client" />
import type { DesktopBridgeApi } from './desktop-bridge/desktop-bridge.interface';

declare global {
  interface Window {
    readonly desktopBridge: DesktopBridgeApi;
  }
}
