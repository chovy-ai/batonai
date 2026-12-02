import type { ReactElement, ReactNode, Ref } from 'react';
import type { ComposerAction } from './composer-action-button';

export interface MessageComposerProps {
  label: string;
  /** A controlled multiline editor with its own accessible name. */
  editor: ReactElement;
  /** Optional context strip rendered inside the outer tray above the inner editor card in dock mode. */
  header?: ReactNode;
  editorHeader?: ReactNode;
  attachments?: ReactNode;
  tools?: ReactNode;
  endTools?: ReactNode;
  appearance?: 'default' | 'dock' | 'comment';
  compact?: boolean;
  commentSize?: 'sm' | 'md';
  /** Emphasizes the dock inner hairline ring when the draft has content. */
  active?: boolean;
  surfaceRef?: Ref<HTMLDivElement>;
  /** Auxiliary controls directly beneath the bordered editor surface. */
  accessory?: ReactNode;
  feedback?: ReactNode;
  submitAction: ComposerAction;
  secondaryAction?: ComposerAction;
  stopAction?: ComposerAction;
  shortcutKeys?: readonly string[];
  alternateKeys?: readonly string[];
  editorHandlesShortcuts?: boolean;
  /** Replaces the Mod+Enter target, e.g. steering a running turn whose control lives outside the toolbar. */
  shortcutAction?: ComposerAction;
}
