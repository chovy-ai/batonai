import { Inbox } from '@batonai/ui/icons';
import type { UIPageRegistration } from '../ui-configuration.interface';
import { UnavailablePage } from './unavailable-page';

export const plannedPages = [
  {
    id: 'inbox',
    path: '/inbox',
    title: '收件箱',
    icon: Inbox,
    navigation: { area: 'primary', order: 20 },
    component: UnavailablePage,
  },
] satisfies readonly UIPageRegistration[];
