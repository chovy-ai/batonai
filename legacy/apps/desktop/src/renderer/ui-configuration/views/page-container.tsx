import { useService } from '@batonai/bedrock/di/react';
import { observer } from 'mobx-react-lite';
import { RouterProvider } from 'react-router/dom';
import { IUiConfigurationService } from '../ui-configuration.interface';

interface PageContainerProps {
  readonly panelId: string;
}

export const PageContainer = observer(function PageContainer({ panelId }: PageContainerProps) {
  const configuration = useService(IUiConfigurationService);
  const { activeTabId, tabs } = configuration.model;
  const active = tabs.find((tab) => tab.id === activeTabId);
  const router = active && configuration.getRouter(active.id);
  return router && active ? (
    <section
      id={panelId}
      role="tabpanel"
      aria-label={active.title}
      className="flex min-h-0 flex-1 flex-col"
    >
      <RouterProvider key={active.id} router={router} />
    </section>
  ) : null;
});
