import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTheme, useTranslator } from '@batonai/ui';
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
  Button,
  SettingsDialog,
  SettingsNav,
} from '@batonai/ui/components';
import { RotateCcw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { useMemo, useState } from 'react';
import { ISettingsService, type SettingsSectionId } from '../settings/contract/settings.interface';
import { SettingsAboutPanel } from './settings-about-panel';
import { SettingsAgentsPanel } from './settings-agents-panel';
import { SettingsAppearancePanel } from './settings-appearance-panel';
import { SettingsChatPanel } from './settings-chat-panel';
import { SettingsDiffsPanel } from './settings-diffs-panel';
import { SettingsGeneralPanel } from './settings-general-panel';
import { settingsMessages } from './settings-i18n';
import { SettingsKeybindingsPanel } from './settings-keybindings-panel';
import { buildSettingsNavGroups, buildSettingsSectionLabels } from './settings-nav-config';
import { SettingsProvidersPanel } from './settings-providers-panel';

function renderSectionPanel(section: SettingsSectionId) {
  switch (section) {
    case 'general':
      return <SettingsGeneralPanel />;
    case 'appearance':
      return <SettingsAppearancePanel />;
    case 'chat':
      return <SettingsChatPanel />;
    case 'diffs':
      return <SettingsDiffsPanel />;
    case 'keybindings':
      return <SettingsKeybindingsPanel />;
    case 'agents':
      return <SettingsAgentsPanel />;
    case 'providers':
      return <SettingsProvidersPanel />;
    case 'about':
      return <SettingsAboutPanel />;
  }
}

export const SettingsModal = observer(function SettingsModal() {
  const settings = useService(ISettingsService);
  const theme = useTheme();
  const t = useTranslator(settingsMessages);
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);

  const navGroups = useMemo(() => buildSettingsNavGroups(t), [t]);
  const sectionLabelMap = useMemo(() => buildSettingsSectionLabels(t), [t]);

  const handleOpenChange = usePersistCallback((open: boolean) => {
    if (!open) {
      setSearchQuery('');
      settings.close();
    }
  });
  const handleSelectSection = usePersistCallback((id: string) => {
    settings.setActiveSection(id as SettingsSectionId);
  });
  const handleOpenRestore = usePersistCallback(() => {
    setConfirmRestoreOpen(true);
  });
  const handleConfirmRestore = usePersistCallback(() => {
    settings.restoreDefaults();
    setConfirmRestoreOpen(false);
  });

  const canRestore = settings.model.hasModifiedDefaults || theme.mode !== 'system';
  const activeSection = settings.model.activeSection;

  const sidebar = (
    <SettingsNav
      groups={navGroups}
      activeId={activeSection}
      searchQuery={searchQuery}
      searchPlaceholder={t('searchPlaceholder')}
      clearSearchLabel={t('clearSearch')}
      emptySearchLabel={t('noSearchMatches')}
      navLabel={t('settingsNavLabel')}
      onSelect={handleSelectSection}
      onSearchQueryChange={setSearchQuery}
    />
  );

  const headerActions =
    activeSection === 'general' ? (
      <Button size="xs" variant="ghost" disabled={!canRestore} onClick={handleOpenRestore}>
        <RotateCcw className="size-3.5" aria-hidden />
        <span className="max-sm:sr-only">{t('restoreDefaults')}</span>
      </Button>
    ) : null;

  return (
    <>
      <SettingsDialog
        open={settings.model.open}
        onOpenChange={handleOpenChange}
        rootLabel={t('settingsTitle')}
        sectionLabel={sectionLabelMap[activeSection]}
        closeLabel={t('closeLabel')}
        closeTooltip={t('closeTooltip')}
        sidebar={sidebar}
        headerActions={headerActions}
      >
        {renderSectionPanel(activeSection)}
      </SettingsDialog>

      <AlertDialog open={confirmRestoreOpen} onOpenChange={setConfirmRestoreOpen}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('restoreDefaultsTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('restoreDefaultsDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>{t('cancel')}</AlertDialogClose>
            <Button variant="destructive" onClick={handleConfirmRestore}>
              {t('confirmRestore')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </>
  );
});
