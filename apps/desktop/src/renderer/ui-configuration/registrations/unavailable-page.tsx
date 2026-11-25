import { useTranslator } from '@batonai/ui';
import { Empty, PageHeader } from '@batonai/ui/components';
import { memo } from 'react';
import { desktopMessages } from '../../desktop-i18n';
import type { PageSlotProps } from '../ui-configuration.interface';

export const UnavailablePage = memo(function UnavailablePage({ title, icon: Icon }: PageSlotProps) {
  const t = useTranslator(desktopMessages);
  return (
    <>
      <PageHeader title={title} icon={<Icon />} />
      <div className="baton-scrollbar min-h-0 flex-1 overflow-auto px-(--baton-page-padding-x)">
        <Empty title={t('pageUnavailable', { title })} />
      </div>
    </>
  );
});
