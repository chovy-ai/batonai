import { formatShortcut, usePersistCallback, useTranslator } from '@batonai/ui';
import { Input, Kbd, SettingsRow, SettingsSection } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useMemo, useState } from 'react';
import { settingsMessages } from './settings-i18n';
import { KEYBINDING_ENTRIES, type KeybindingGroupId } from './settings-keybindings-data';

const GROUP_ORDER: readonly KeybindingGroupId[] = ['navigation', 'workspace', 'conversation'];

export const SettingsKeybindingsPanel = observer(function SettingsKeybindingsPanel() {
  const t = useTranslator(settingsMessages);
  const [query, setQuery] = useState('');

  const handleQueryChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value);
  });

  const groupLabels = useMemo<Record<KeybindingGroupId, string>>(
    () => ({
      navigation: t('kbGroupNavigation'),
      workspace: t('kbGroupWorkspace'),
      conversation: t('kbGroupConversation'),
    }),
    [t],
  );

  const grouped = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return GROUP_ORDER.map((groupId) => ({
      groupId,
      label: groupLabels[groupId],
      entries: KEYBINDING_ENTRIES.filter((entry) => {
        if (entry.group !== groupId) {
          return false;
        }
        if (!needle) {
          return true;
        }
        const label = t(entry.labelKey).toLowerCase();
        const shortcut = formatShortcut(entry.keys).toLowerCase();
        return label.includes(needle) || shortcut.includes(needle);
      }),
    })).filter((section) => section.entries.length > 0);
  }, [groupLabels, query, t]);

  return (
    <div className="flex flex-col gap-6">
      <Input
        value={query}
        onChange={handleQueryChange}
        placeholder={t('keybindingsSearchPlaceholder')}
        aria-label={t('keybindingsSearchPlaceholder')}
      />
      {grouped.length === 0 ? (
        <p className="px-2 py-6 text-center text-sm text-muted-foreground">
          {t('keybindingsEmpty')}
        </p>
      ) : (
        grouped.map((section) => (
          <SettingsSection key={section.groupId} title={section.label}>
            {section.entries.map((entry) => (
              <SettingsRow
                key={entry.id}
                title={t(entry.labelKey)}
                control={
                  <div className="flex items-center gap-1.5">
                    <Kbd>{formatShortcut(entry.keys)}</Kbd>
                    {entry.secondaryKeys ? <Kbd>{formatShortcut(entry.secondaryKeys)}</Kbd> : null}
                  </div>
                }
              />
            ))}
          </SettingsSection>
        ))
      )}
    </div>
  );
});
