import { Bot, Folder, Inbox, ListChecks, User } from '@batonai/ui/icons';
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
  {
    id: 'tasks',
    path: '/tasks',
    title: '任务',
    icon: ListChecks,
    navigation: { area: 'primary', order: 30 },
    component: UnavailablePage,
  },
  {
    id: 'agents',
    path: '/agents',
    title: '智能体',
    icon: Bot,
    navigation: { area: 'primary', order: 40 },
    component: UnavailablePage,
  },
  {
    id: 'projects',
    path: '/projects',
    title: '项目',
    icon: Folder,
    navigation: { area: 'primary', order: 50 },
    component: UnavailablePage,
  },
  {
    id: 'account',
    path: '/account',
    title: '账号',
    icon: User,
    navigation: { area: 'footer', order: 20 },
    component: UnavailablePage,
  },
] satisfies readonly UIPageRegistration[];
