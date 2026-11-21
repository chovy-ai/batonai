import type { ReactNode } from 'react';
import type { DateInput } from '../../format';
import type { CommandOption } from '../command/command';
import type { ComposerAction } from '../message-composer/message-composer';
import type { SelectOption } from '../select/select';

export interface ComposerAttachment {
  id: string;
  name: string;
}

export interface ComposerSelection {
  value: string;
  selectedLabel?: string;
  options: readonly SelectOption[];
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
  disabled?: boolean;
}

export interface ComposerReferenceCategory {
  value: string;
  label: string;
  options: readonly CommandOption[];
}

export interface ComposerUsageDetails {
  context: {
    usedTokens: number;
    limitTokens: number;
  };
  weeklyQuota?: {
    remainingPercent: number;
    resetAt?: DateInput;
  };
}

export interface ConversationComposerProps {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  readOnly?: boolean;
  submitAction: ComposerAction;
  secondaryAction?: ComposerAction;
  attachments?: readonly ComposerAttachment[];
  onFilesAdded?: (files: readonly File[]) => void;
  onRemoveAttachment?: (id: string) => void;
  /** References from the caller. A flat list appears in one category. */
  references?: readonly CommandOption[] | { categories: readonly ComposerReferenceCategory[] };
  permission?: ComposerSelection;
  model?: ComposerSelection | ComposerModelSelection;
  agent?: ComposerSelection;
  usage?: ComposerUsageDetails | { contextPercent: number; remainingPercent?: number };
  feedback?: ReactNode;
}
