import type { ReactNode, RefObject } from 'react';
import type { DateInput } from '../../format';
import type { CommandOption } from '../command/command';
import type { ComposerAction } from '../message-composer/message-composer';
import type { SelectOption } from '../select/select';

export interface ComposerAttachment {
  foldedPaste?: boolean;
  id: string;
  name: string;
}

export interface ComposerSelection {
  value: string;
  selectedLabel?: string;
  options: readonly (SelectOption & { selectedLabel?: string })[];
  onValueChange: (value: string) => void;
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
  disabled?: boolean;
}

export interface ComposerReferenceCategory {
  value: string;
  label: string;
  options: readonly CommandOption[];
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
  label: string;
  editorRef?: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  readOnly?: boolean;
  submitAction: ComposerAction;
  secondaryAction?: ComposerAction;
  attachments?: readonly ComposerAttachment[];
  quote?: string;
  quoteSource?: string;
  onRemoveQuote?: () => void;
  onFilesAdded?: (files: readonly File[]) => void;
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
  permission?: ComposerSelection;
  model?: ComposerSelection | ComposerModelSelection;
  agent?: ComposerSelection;
  serviceTier?: ComposerSelection;
  usage?: ComposerUsageDetails | { contextPercent: number; remainingPercent?: number };
  accessory?: ReactNode;
  feedback?: ReactNode;
}
