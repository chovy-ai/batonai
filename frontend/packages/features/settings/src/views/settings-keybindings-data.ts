import type { ShortcutKey } from '@batonai/ui';

export type KeybindingGroupId = 'navigation' | 'workspace' | 'conversation';

export interface KeybindingEntry {
  readonly id: string;
  readonly group: KeybindingGroupId;
  readonly labelKey:
    | 'kbOpenCommandPalette'
    | 'kbOpenSettings'
    | 'kbToggleSidebar'
    | 'kbNewConversation'
    | 'kbNavBack'
    | 'kbNavForward'
    | 'kbJumpConversation'
    | 'kbStepConversation'
    | 'kbToggleDetails'
    | 'kbOpenDiff'
    | 'kbToggleRightPanel'
    | 'kbMaximizeRightPanel'
    | 'kbAddRightPanelTab'
    | 'kbCloseRightPanelTab'
    | 'kbReopenRightPanelTab'
    | 'kbRenameConversation'
    | 'kbUndoArchive';
  readonly keys: readonly ShortcutKey[];
  readonly secondaryKeys?: readonly ShortcutKey[];
}

export const KEYBINDING_ENTRIES: readonly KeybindingEntry[] = [
  {
    id: 'command-palette',
    group: 'navigation',
    labelKey: 'kbOpenCommandPalette',
    keys: ['Mod', 'k'],
  },
  { id: 'settings', group: 'navigation', labelKey: 'kbOpenSettings', keys: ['Mod', ','] },
  { id: 'toggle-sidebar', group: 'navigation', labelKey: 'kbToggleSidebar', keys: ['Mod', 'b'] },
  {
    id: 'new-conversation',
    group: 'navigation',
    labelKey: 'kbNewConversation',
    keys: ['Mod', 'n'],
  },
  { id: 'nav-back', group: 'navigation', labelKey: 'kbNavBack', keys: ['Mod', '['] },
  { id: 'nav-forward', group: 'navigation', labelKey: 'kbNavForward', keys: ['Mod', ']'] },
  { id: 'jump-1-9', group: 'navigation', labelKey: 'kbJumpConversation', keys: ['Mod', '1'] },
  {
    id: 'step-conversation',
    group: 'navigation',
    labelKey: 'kbStepConversation',
    keys: ['Alt', 'Up'],
    secondaryKeys: ['Alt', 'Down'],
  },
  { id: 'toggle-details', group: 'workspace', labelKey: 'kbToggleDetails', keys: ['Mod', 'i'] },
  { id: 'open-diff', group: 'workspace', labelKey: 'kbOpenDiff', keys: ['Mod', 'd'] },
  {
    id: 'toggle-right-panel',
    group: 'workspace',
    labelKey: 'kbToggleRightPanel',
    keys: ['Mod', 'Alt', 'b'],
  },
  {
    id: 'maximize-right-panel',
    group: 'workspace',
    labelKey: 'kbMaximizeRightPanel',
    keys: ['Mod', 'Alt', 'e'],
  },
  {
    id: 'add-right-tab',
    group: 'workspace',
    labelKey: 'kbAddRightPanelTab',
    keys: ['Mod', 't'],
  },
  {
    id: 'close-right-tab',
    group: 'workspace',
    labelKey: 'kbCloseRightPanelTab',
    keys: ['Mod', 'w'],
  },
  {
    id: 'reopen-right-tab',
    group: 'workspace',
    labelKey: 'kbReopenRightPanelTab',
    keys: ['Mod', 'Shift', 't'],
  },
  {
    id: 'rename-conversation',
    group: 'conversation',
    labelKey: 'kbRenameConversation',
    keys: ['F2'],
  },
  {
    id: 'undo-archive',
    group: 'conversation',
    labelKey: 'kbUndoArchive',
    keys: ['Mod', 'z'],
  },
];
