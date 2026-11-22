import { useService } from '@batonai/bedrock/di/react';
import { Empty } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMatches, useParams } from 'react-router';
import { IUiConfigurationService } from '../ui-configuration.interface';

export const RegisteredPage = observer(function RegisteredPage() {
  const configuration = useService(IUiConfigurationService);
  const pageId = useMatches().at(-1)?.id;
  const params = useParams();
  const { activeTabId } = configuration.model;
  const scope = activeTabId && configuration.getTabScope(activeTabId);
  const page = pageId ? configuration.getPage(pageId) : undefined;
  if (!page || !scope) {
    return <Empty title="找不到页面" />;
  }

  const { component: Page, id, icon, title } = page;
  return <Page tabScope={scope} pageId={id} title={title} icon={icon} params={params} />;
});
