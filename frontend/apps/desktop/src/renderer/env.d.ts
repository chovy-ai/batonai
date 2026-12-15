/// <reference types="vite/client" />
import type { DesktopBridgeApi } from './desktop-bridge';

declare global {
  interface ImportMetaEnv {
    /** The cloud server's base URL from BATONAI_SERVER_URL at build time; empty when unset. */
    readonly BATONAI_SERVER_URL?: string;
    /** Optional bearer token from BATONAI_CLOUD_TOKEN for cloud server authentication. */
    readonly BATONAI_CLOUD_TOKEN?: string;
  }

  interface Window {
    readonly desktopBridge: DesktopBridgeApi;
  }
}
