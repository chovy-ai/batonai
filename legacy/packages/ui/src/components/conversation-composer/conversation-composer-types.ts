import type { ReactNode, RefObject } from 'react';
import type { DateInput } from '../../format';
import type { CommandOption } from '../command/command';
import type { ComposerSendShortcut } from '../message-composer/composer-surface-utils';
import type { ComposerAction } from '../message-composer/message-composer';
import type { SelectOption } from '../select/select';
import type { ComposerEditorHandle } from './composer-editor-types';

export interface ComposerAttachment {
  foldedPaste?: boolean;
  id: string;
  name: string;
  kind?: 'pasted' | 'image' | 'video' | 'file';
  previewText?: string;
  charCount?: number;
  previewUrl?: string;
  duration?: string;
  mimeType?: string;
  sizeBytes?: number;
  uploadFailed?: boolean;
}

export interface ComposerQuote {
  id: string;
  text: string;
  source?: string;
}

export interface ComposerSelectionOption extends SelectOption {
  selectedLabel?: string;
  description?: string;
}

export interface ComposerSelection {
  value: string;
  selectedLabel?: string;
  options: readonly ComposerSelectionOption[];
  onValueChange: (value: string) => void;
  disabled?: boolean;
}

export interface ComposerSlashCommand {
  id: string;
  /** Command name without leading slash, for example "compact" or "verify-ui". */
  name: string;
  category: 'skill' | 'builtin';
  description?: string;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface ComposerModelValue {
  providerId: string;
  modelId: string;
  effort?: string;
}

export interface ComposerModelOption {
  id: string;
  label: string;
  shortLabel?: string;
  efforts?: readonly { value: string; label: string }[];
  defaultEffort?: string;
  hiddenByDefault?: boolean;
  disabled?: boolean;
}

export interface ComposerModelProvider {
  id: string;
  label: string;
  icon?: ReactNode;
  models: readonly ComposerModelOption[];
}

export interface ComposerModelSelection {
  providers: readonly ComposerModelProvider[];
  value: ComposerModelValue;
  onValueChange: (value: ComposerModelValue) => void;
  onBrowseProvider?: (providerId: string) => void;
  /** Optional service tier selection rendered in the model panel footer bar. */
  serviceTier?: ComposerSelection;
  /** Optional permission mode selection shortcut rendered in the model panel footer bar. */
  permissionMode?: ComposerSelection;
  /** Optional context window selection rendered below reasoning efforts in the right column. */
  contextWindows?: ComposerSelection;
  /** Shows a lock badge in the provider rail when the session is bound to a single provider. */
  providerLocked?: boolean;
  disabled?: boolean;
}

export interface ComposerReferenceCategory {
  value: string;
  label: string;
  options: readonly CommandOption[];
  /** Related suggestions shown below this category, for example recent threads below files. */
  relatedOptions?: readonly CommandOption[];
  monospace?: boolean;
}

export interface ComposerUsageDetails {
  context?: {
    usedTokens: number;
    limitTokens?: number;
  };
  weeklyQuota?: {
    remainingPercent: number;
    resetAt?: DateInput;
  };
  windows?: readonly {
    id: string;
    label: string;
    usedPercent: number;
    resetsAt?: DateInput;
  }[];
  loading?: boolean;
  stale?: boolean;
  accountUnavailable?: boolean;
  error?: string;
  onOpenChange?: (open: boolean) => void;
  onRefresh?: () => void;
  compact?: { disabled: boolean; onActivate: () => void };
}

export interface ConversationComposerProps {
  /** Starts an empty running composer as one row; focusing restores all controls. */
  compact?: boolean;
  label: string;
  editorRef?: RefObject<ComposerEditorHandle | null>;
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  readOnly?: boolean;
  /** Newest first, from the current conversation. Unavailable while answering a question. */
  getPromptHistory?: () => readonly string[] | undefined;
  editing?: { label: string; cancelLabel: string; onCancel: () => void; disabled?: boolean };
  submitAction: ComposerAction;
  secondaryAction?: ComposerAction;
  stopAction?: ComposerAction;
  sendShortcut?: ComposerSendShortcut;
  onEditLatestQueued?: () => void;
  /** Replaces the Mod+Enter target; see MessageComposer. */
  shortcutAction?: ComposerAction;
  attachments?: readonly ComposerAttachment[];
  quote?: string;
  quoteSource?: string;
  onRemoveQuote?: () => void;
  /** Optional multi-quote list; takes precedence over single quote when non-empty. */
  quotes?: readonly ComposerQuote[];
  onRemoveQuoteItem?: (id: string) => void;
  onClearQuotes?: () => void;
  onJumpToQuote?: (id: string) => void;
  onFilesAdded?: (files: readonly File[]) => void;
  onRetryAttachment?: (id: string) => void;
  onRemoveAttachment?: (id: string) => void;
  onFoldPaste?: (text: string) => boolean;
  onRestorePaste?: (id: string) => void;
  /** References from the caller. A flat list appears in one category. */
  references?: readonly CommandOption[] | { categories: readonly ComposerReferenceCategory[] };
  onReferenceSelect?: (selection: {
    id: string;
    label: string;
    offset: number;
    text: string;
  }) => void;
  /** Optional slash commands triggered by typing "/" at the start or after whitespace. */
  commands?: readonly ComposerSlashCommand[];
  onCommandSelect?: (command: ComposerSlashCommand) => void;
  permission?: ComposerSelection;
  model?: ComposerSelection | ComposerModelSelection;
  agent?: ComposerSelection;
  serviceTier?: ComposerSelection;
  usage?: ComposerUsageDetails | { contextPercent: number; remainingPercent?: number };
  /** Optional context strip rendered inside the outer tray above the editor card. */
  header?: ReactNode;
  accessory?: ReactNode;
  feedback?: ReactNode;
}
