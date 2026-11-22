import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback } from '@batonai/ui';
import { IconRailItem } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IUiConfigurationService } from '../ui-configuration.interface';

interface NavigationEntryProps {
  readonly pageId: string;
  readonly active: boolean;
}

export const NavigationEntry = observer(function NavigationEntry({
  pageId,
  active,
}: NavigationEntryProps) {
  const configuration = useService(IUiConfigurationService);
  const open = usePersistCallback(() => configuration.openPage(pageId));
  const page = configuration.getPage(pageId);
  if (!page) {
    return null;
  }
  const Icon = page.icon;
  return <IconRailItem label={page.title} icon={<Icon />} active={active} onClick={open} />;
});
