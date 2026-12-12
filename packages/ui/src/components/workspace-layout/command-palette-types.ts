import type { ReactNode } from 'react';

export type CommandPaletteItemKind = 'action' | 'submenu' | 'conversation' | 'project';

export interface CommandPaletteGroup {
  readonly id: string;
  readonly label: string;
  readonly items: readonly CommandPaletteItem[];
}

export interface CommandPaletteItem {
  readonly id: string;
  readonly kind: CommandPaletteItemKind;
  readonly title: string;
  readonly description?: string;
  readonly searchTerms?: readonly string[];
  readonly shortcut?: string;
  readonly timestamp?: string;
  readonly archived?: boolean;
  readonly archivedLabel?: string;
  readonly selected?: boolean;
  readonly icon?: ReactNode;
  readonly projectIconDataUrl?: string;
  readonly submenuTitle?: string;
  readonly submenuPlaceholder?: string;
  readonly submenuGroups?: readonly CommandPaletteGroup[];
  readonly onSelect?: () => void;
}

export interface CommandPaletteLabels {
  readonly placeholder: string;
  readonly commandModePlaceholder?: string;
  readonly emptyTitle: string;
  readonly emptyDescription: string;
  readonly back: string;
  readonly navigate: string;
  readonly select: string;
  readonly close: string;
  readonly commandModeHint?: string;
}
