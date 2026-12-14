/// <reference types="vite/client" />
import type { DesktopBridgeApi } from './desktop-bridge/contract/desktop-bridge.interface';

declare global {
  interface ImportMetaEnv {
    /** The cloud server's base URL from BATONAI_SERVER_URL at build time; empty when unset. */
    readonly BATONAI_SERVER_URL?: string;
  }

  interface Window {
    readonly desktopBridge: DesktopBridgeApi;
  }
}
