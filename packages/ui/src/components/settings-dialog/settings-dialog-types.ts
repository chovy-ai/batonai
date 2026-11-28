import type { ReactElement, ReactNode } from 'react';

export interface SettingsSectionLink {
  id: string;
  label: string;
  icon?: ReactNode;
  count?: number | string;
}
export interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger?: ReactElement;
  title?: string;
  description?: string;
  groups: readonly { id: string; label: string; sections: readonly SettingsSectionLink[] }[];
  section: string;
  onSectionChange: (section: string) => void;
  dirty?: boolean;
  onDiscard?: () => void;
  contentWidth?: 'standard' | 'full' | 'split';
  sectionStatus?: ReactNode;
  navigationHeader?: ReactNode;
  children: ReactNode;
}
