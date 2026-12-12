import { useService } from '@batonai/bedrock/di/react';
import { useLocale, useTranslator } from '@batonai/ui';
import { Empty } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMatches, useParams } from 'react-router';
import { desktopMessages, resolveDesktopPageTitle } from '../../desktop-i18n';
import { IUiConfigurationService } from '../ui-configuration.interface';

export const RegisteredPage = observer(function RegisteredPage() {
  const locale = useLocale();
  const t = useTranslator(desktopMessages);
  const configuration = useService(IUiConfigurationService);
  const pageId = useMatches().at(-1)?.id;
  const params = useParams();
  const { activeTabId } = configuration.model;
  const scope = activeTabId && configuration.getTabScope(activeTabId);
  const page = pageId ? configuration.getPage(pageId) : undefined;
  if (!page || !scope) {
    return <Empty title={t('pageNotFound')} />;
  }

  void locale;
  const { component: Page, id, icon, title } = page;
  return (
    <Page
      tabScope={scope}
      pageId={id}
      title={resolveDesktopPageTitle(id, title)}
      icon={icon}
      params={params}
    />
  );
});
