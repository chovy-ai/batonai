import { Empty, PageHeader } from '@batonai/ui/components';
import { memo } from 'react';
import type { PageSlotProps } from '../ui-configuration.interface';

export const UnavailablePage = memo(function UnavailablePage({ title, icon: Icon }: PageSlotProps) {
  return (
    <>
      <PageHeader title={title} icon={<Icon />} />
      <div className="baton-scrollbar min-h-0 flex-1 overflow-auto px-(--baton-page-padding-x)">
        <Empty title={`${title}页面尚未接入`} />
      </div>
    </>
  );
});
