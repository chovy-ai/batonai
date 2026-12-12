import type { ReactNode } from 'react';
import type { RunStatusValue } from '../run-status/run-status-config';

export interface TabBarTab {
  readonly id: string;
  readonly title: string;
  readonly closable?: boolean;
  /** Leading icon for entry tabs (e.g. the 对话 list). Ignored when `status` is set. */
  readonly icon?: ReactNode;
  /** Agent run status for conversation and task tabs; shown as the leading icon. */
  readonly status?: RunStatusValue;
}

export interface TabBarHistory {
  readonly canGoBack: boolean;
  readonly canGoForward: boolean;
  readonly onBack: () => void;
  readonly onForward: () => void;
}
