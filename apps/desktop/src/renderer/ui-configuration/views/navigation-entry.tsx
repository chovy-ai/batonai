import { useService } from '@batonai/bedrock/di/react';
import { useLocale, usePersistCallback } from '@batonai/ui';
import { IconRailItem } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { resolveDesktopPageTitle } from '../../desktop-i18n';
import { IUiConfigurationService } from '../ui-configuration.interface';

interface NavigationEntryProps {
  readonly pageId: string;
  readonly active: boolean;
}

export const NavigationEntry = observer(function NavigationEntry({
  pageId,
  active,
}: NavigationEntryProps) {
  const locale = useLocale();
  const configuration = useService(IUiConfigurationService);
  const open = usePersistCallback(() => {
    const current = configuration.model.tabs.find(
      ({ id }) => id === configuration.model.activeTabId,
    );
    const target = configuration.getPage(pageId);
    if (target?.navigation?.keepChildRoute && current?.ownerPageId === pageId) {
      return;
    }
    configuration.navigatePage(pageId);
  });
  const page = configuration.getPage(pageId);
  if (!page) {
    return null;
  }
  void locale;
  const Icon = page.icon;
  return (
    <IconRailItem
      label={resolveDesktopPageTitle(page.id, page.title)}
      icon={<Icon />}
      active={active}
      onClick={open}
    />
  );
});
