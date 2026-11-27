import { contextBridge, ipcRenderer, webUtils } from 'electron';
import {
  chooseDirectoryChannel,
  chooseWorkspaceResourceChannel,
  daemonEndpointChannel,
  openDirectoryInEditorChannel,
  webPreviewChannel,
} from '../ipc-channels';
import type { DesktopBridgeApi } from '../renderer/desktop-bridge/desktop-bridge.interface';

let navigationListener: ((destination: string) => void) | undefined;
let pendingDestination: string | undefined;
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

const bridge: DesktopBridgeApi = {
  chooseDirectory: () => ipcRenderer.invoke(chooseDirectoryChannel),
  chooseWorkspaceResource: (kind) => ipcRenderer.invoke(chooseWorkspaceResourceChannel, kind),
  updateWebPreview: (command) => ipcRenderer.invoke(webPreviewChannel, command),
  openDirectoryInEditor: (path) => ipcRenderer.invoke(openDirectoryInEditorChannel, path),
  getPathForFile: (file) => webUtils.getPathForFile(file) || undefined,
  getDaemonEndpoint: () => ipcRenderer.invoke(daemonEndpointChannel),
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
