import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { WorkspaceRightPanel, type WorkspaceRightPanelTab } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ReactNode, useMemo } from 'react';
import { desktopMessages } from '../../desktop-i18n';
import { IShellService } from '../shell.interface';

interface RightPanelHostProps {
  readonly subtasksContent?: ReactNode;
}

export const RightPanelHost = observer(function RightPanelHost({
  subtasksContent,
}: RightPanelHostProps) {
  const shell = useService(IShellService);
  const t = useTranslator(desktopMessages);

  const labels = useMemo(
    () => ({
      subtasks: t('rightPanelSubtasks'),
      diff: t('rightPanelDiff'),
      files: t('rightPanelFiles'),
      preview: t('rightPanelPreview'),
      terminal: t('rightPanelTerminal'),
      close: t('rightPanelClose'),
      maximize: t('rightPanelMaximize'),
      restore: t('rightPanelRestore'),
      resize: t('rightPanelResize'),
      placeholderTitle: t('rightPanelPlaceholderTitle'),
      placeholderDescription: t('rightPanelPlaceholderDescription'),
    }),
    [t],
  );

  const handleSelectTab = usePersistCallback((tab: WorkspaceRightPanelTab) => {
    shell.setRightPanelTab(tab);
  });
  const handleClose = usePersistCallback(() => {
    shell.closeRightPanel();
  });
  const handleWidthChange = usePersistCallback((width: number) => {
    shell.setRightPanelWidth(width);
  });
  const handleToggleMaximized = usePersistCallback(() => {
    shell.toggleRightPanelMaximized();
  });

  return (
    <WorkspaceRightPanel
      open={shell.model.rightPanelOpen}
      activeTab={shell.model.rightPanelTab}
      width={shell.model.rightPanelWidth}
      maximized={shell.model.rightPanelMaximized}
      labels={labels}
      onSelectTab={handleSelectTab}
      onClose={handleClose}
      onWidthChange={handleWidthChange}
      onToggleMaximized={handleToggleMaximized}
      subtasksContent={subtasksContent}
    />
  );
});
