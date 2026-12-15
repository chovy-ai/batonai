import type { ISettingsService } from '@batonai/feature-settings';
import type { IShellService } from '../contract/shell.interface';

function consumeKeyEvent(event: KeyboardEvent): void {
  event.preventDefault();
  event.stopPropagation();
}

function handleAltPanelShortcut(event: KeyboardEvent, key: string, shell: IShellService): void {
  if (key === 'b') {
    consumeKeyEvent(event);
    shell.toggleRightPanel();
  } else if (key === 'e') {
    consumeKeyEvent(event);
    if (!shell.model.rightPanelOpen) {
      shell.openRightPanel();
    }
    shell.toggleRightPanelMaximized();
  }
}

function handleModPanelShortcut(
  event: KeyboardEvent,
  key: string,
  shell: IShellService,
  settings: ISettingsService,
): void {
  if (key === ',') {
    consumeKeyEvent(event);
    settings.toggle();
    return;
  }
  if (key === 'i') {
    consumeKeyEvent(event);
    shell.toggleDetailsPanel();
    return;
  }
  if (key === 'd') {
    consumeKeyEvent(event);
    if (shell.model.rightPanelOpen && shell.model.rightPanelActiveSurfaceId === 'diff') {
      shell.closeSurface('diff');
    } else {
      shell.openSurface({ id: 'diff', kind: 'diff' });
    }
    return;
  }
  if (!shell.model.rightPanelOpen) {
    return;
  }
  if (key === 't') {
    consumeKeyEvent(event);
    shell.requestAddSurfaceMenu();
  } else if (key === 'w' && shell.model.rightPanelActiveSurfaceId) {
    consumeKeyEvent(event);
    shell.closeSurface(shell.model.rightPanelActiveSurfaceId);
  }
}

export function handleRightPanelShortcut(
  event: KeyboardEvent,
  isMac: boolean,
  shell: IShellService,
  settings: ISettingsService,
): void {
  const mod = isMac ? event.metaKey : event.ctrlKey;
  if (event.isComposing || !mod) {
    return;
  }
  const key = event.key.toLowerCase();
  if (event.altKey && !event.shiftKey) {
    handleAltPanelShortcut(event, key, shell);
  } else if (!event.altKey && event.shiftKey && key === 't') {
    consumeKeyEvent(event);
    shell.reopenLastClosedSurface();
  } else if (!event.altKey && !event.shiftKey) {
    handleModPanelShortcut(event, key, shell, settings);
  }
}
