import type { IDesktopBridge } from '@batonai/core';
import { contextBridge, ipcRenderer } from 'electron';

const bridge: IDesktopBridge = {
  _serviceBrand: undefined,
  getDaemonConfig: () => ipcRenderer.invoke('daemon:get-config'),
};
contextBridge.exposeInMainWorld('desktopBridge', Object.freeze(bridge));
