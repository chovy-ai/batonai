import {
  configureDaemonStatusFeature,
  daemonStatusJobs,
  daemonStatusServiceIds,
} from '@batonai/feature-daemon-status/register';
import { Settings } from '@batonai/ui/icons';
import type { UIPageRegistration } from '../ui-configuration.interface';
import { SettingsPage } from './settings-page';

export const daemonStatusModule = {
  configureServices: configureDaemonStatusFeature,
  serviceIds: daemonStatusServiceIds,
  jobs: daemonStatusJobs,
  pages: [
    {
      id: 'settings',
      path: '/settings',
      title: '设置',
      icon: Settings,
      navigation: { area: 'footer', order: 10 },
      component: SettingsPage,
    },
  ] satisfies readonly UIPageRegistration[],
};
