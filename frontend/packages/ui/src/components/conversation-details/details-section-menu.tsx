import { memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Menu } from '../menu/menu';
import { MenuCheckboxItem } from '../menu/menu-checkbox-item';
import { MenuGroup } from '../menu/menu-group';
import { MenuGroupLabel } from '../menu/menu-group-label';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuSeparator } from '../menu/menu-separator';
import {
  ALL_DETAILS_SECTIONS,
  type ConversationDetailsPanelLabels,
  type DetailsSectionId,
} from './conversation-details-types';
import type { HeaderMenuAnchorPoint } from './conversation-header-types';

export interface DetailsSectionMenuProps {
  readonly open: boolean;
  readonly anchorPoint: HeaderMenuAnchorPoint | null;
  readonly visibleSections: Readonly<Partial<Record<DetailsSectionId, boolean>>>;
  readonly labels: ConversationDetailsPanelLabels;
  readonly onOpenChange: (open: boolean) => void;
  readonly onToggleSection: (section: DetailsSectionId, visible: boolean) => void;
  readonly onResetSections?: () => void;
}

function labelForSection(
  section: DetailsSectionId,
  labels: ConversationDetailsPanelLabels,
): string {
  switch (section) {
    case 'workspace':
      return labels.workingDirectory;
    case 'relationships':
      return labels.relationships ?? labels.subtasks;
    case 'tasks':
      return labels.tasks ?? 'Tasks';
    case 'context':
      return labels.context ?? 'Context';
    case 'limits':
      return labels.usageLimits ?? labels.usage;
    case 'resources':
      return labels.resources;
  }
}

export const DetailsSectionMenu = memo(function DetailsSectionMenu({
  open,
  anchorPoint,
  visibleSections,
  labels,
  onOpenChange,
  onToggleSection,
  onResetSections,
}: DetailsSectionMenuProps) {
  const virtualAnchor = useMemo(() => {
    if (!anchorPoint) {
      return undefined;
    }
    const { x, y } = anchorPoint;
    return {
      getBoundingClientRect: () => ({
        x,
        y,
        top: y,
        left: x,
        right: x,
        bottom: y,
        width: 0,
        height: 0,
        toJSON: () => ({}),
      }),
    };
  }, [anchorPoint]);

  const handleToggleWorkspace = usePersistCallback((checked: boolean) =>
    onToggleSection('workspace', checked),
  );
  const handleToggleRelationships = usePersistCallback((checked: boolean) =>
    onToggleSection('relationships', checked),
  );
  const handleToggleTasks = usePersistCallback((checked: boolean) =>
    onToggleSection('tasks', checked),
  );
  const handleToggleContext = usePersistCallback((checked: boolean) =>
    onToggleSection('context', checked),
  );
  const handleToggleLimits = usePersistCallback((checked: boolean) =>
    onToggleSection('limits', checked),
  );
  const handleToggleResources = usePersistCallback((checked: boolean) =>
    onToggleSection('resources', checked),
  );
  const handleReset = usePersistCallback(() => {
    if (onResetSections) {
      onResetSections();
      return;
    }
    for (const section of ALL_DETAILS_SECTIONS) {
      if (visibleSections[section] === false) {
        onToggleSection(section, true);
      }
    }
  });

  const isDefault = ALL_DETAILS_SECTIONS.every((section) => visibleSections[section] !== false);

  const handlers: Record<DetailsSectionId, (checked: boolean) => void> = {
    workspace: handleToggleWorkspace,
    relationships: handleToggleRelationships,
    tasks: handleToggleTasks,
    context: handleToggleContext,
    limits: handleToggleLimits,
    resources: handleToggleResources,
  };

  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuPopup align="start" side="bottom" anchor={virtualAnchor}>
        <MenuGroup>
          <MenuGroupLabel>{labels.customizeSections ?? labels.title}</MenuGroupLabel>
          {ALL_DETAILS_SECTIONS.map((section) => (
            <MenuCheckboxItem
              key={section}
              checked={visibleSections[section] !== false}
              onCheckedChange={handlers[section]}
            >
              {labelForSection(section, labels)}
            </MenuCheckboxItem>
          ))}
        </MenuGroup>
        <MenuSeparator />
        <MenuItem disabled={isDefault} onClick={handleReset}>
          {labels.resetToDefault ?? 'Reset to default'}
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
});
