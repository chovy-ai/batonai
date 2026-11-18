/// <reference types="vite/client" />
import type { IDesktopBridge } from '@batonai/core';

declare global {
  interface Window {
    readonly desktopBridge: IDesktopBridge;
  }
}
