import { DaemonStatusPanel } from '@batonai/feature-daemon-status/views';
import { PageHeader } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import type { PageSlotProps } from '../ui-configuration.interface';

export const SettingsPage = observer(function SettingsPage({ title, icon: Icon }: PageSlotProps) {
  return (
    <>
      <PageHeader title={title} icon={<Icon />} />
      <div className="baton-scrollbar min-h-0 flex-1 overflow-auto px-(--baton-page-padding-x)">
        <div className="mx-auto w-full max-w-(--baton-reading-width) py-6">
          <DaemonStatusPanel />
        </div>
      </div>
    </>
  );
});
