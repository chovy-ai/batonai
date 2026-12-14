import { contextBridge, ipcRenderer, webUtils } from 'electron';
import {
  chooseDirectoryChannel,
  chooseWorkspaceResourceChannel,
  daemonEndpointChannel,
  openDirectoryInEditorChannel,
  webPreviewChannel,
  windowFullscreenChangedChannel,
  windowFullscreenStateChannel,
  windowSetThemeChannel,
} from '../ipc-channels';
import type { DesktopBridgeApi } from '../renderer/desktop-bridge/contract/desktop-bridge.interface';

let navigationListener: ((destination: string) => void) | undefined;
let pendingDestination: string | undefined;
const fullscreenListeners = new Set<(fullscreen: boolean) => void>();

ipcRenderer.on('native:navigate', (_event, destination: unknown) => {
  if (typeof destination !== 'string') {
    return;
  }
  if (navigationListener) {
    navigationListener(destination);
  } else {
    pendingDestination = destination;
  }
});

ipcRenderer.on(windowFullscreenChangedChannel, (_event, fullscreen: unknown) => {
  if (typeof fullscreen !== 'boolean') {
    return;
  }
  for (const listener of fullscreenListeners) {
    listener(fullscreen);
  }
});

const bridge: DesktopBridgeApi = {
  chooseDirectory: () => ipcRenderer.invoke(chooseDirectoryChannel),
  chooseWorkspaceResource: (kind) => ipcRenderer.invoke(chooseWorkspaceResourceChannel, kind),
  updateWebPreview: (command) => ipcRenderer.invoke(webPreviewChannel, command),
  openDirectoryInEditor: (path) => ipcRenderer.invoke(openDirectoryInEditorChannel, path),
  getPathForFile: (file) => webUtils.getPathForFile(file) || undefined,
  getDaemonEndpoint: () => ipcRenderer.invoke(daemonEndpointChannel),
  getPlatform: () => process.platform,
  getWindowFullscreenState: () => ipcRenderer.invoke(windowFullscreenStateChannel),
  setTheme: (mode) => ipcRenderer.invoke(windowSetThemeChannel, mode),
  onWindowFullscreenStateChange: (listener) => {
    fullscreenListeners.add(listener);
    return () => {
      fullscreenListeners.delete(listener);
    };
  },
  onNativeNavigation: (listener) => {
    navigationListener = listener;
    if (pendingDestination) {
      const destination = pendingDestination;
      pendingDestination = undefined;
      listener(destination);
    }
    return () => {
      if (navigationListener === listener) {
        navigationListener = undefined;
      }
    };
  },
};
contextBridge.exposeInMainWorld('desktopBridge', Object.freeze(bridge));
