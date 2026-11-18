/// <reference types="vite/client" />
import type { DesktopBridgeApi } from '@batonai/core';

declare global {
  interface Window {
    readonly desktopBridge: DesktopBridgeApi;
  }
}
