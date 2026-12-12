import { getService } from '@batonai/bedrock/di';
import { IDelegationBaseService } from '@batonai/delegation-base';
import { Bot } from '@batonai/ui/icons';
import type { UIPageRegistration } from '../../ui-configuration.interface';
import { DelegationRoute } from './delegation-route';
export const delegationPages = [
  {
    id: 'delegation',
    path: '/delegations/:taskId',
    title: '子任务',
    icon: Bot,
    component: DelegationRoute,
    resolveTitle: ({ taskId }, services) =>
      taskId ? getService(services, IDelegationBaseService).task(taskId)?.title : undefined,
    retain: ({ taskId }, services) =>
      taskId ? getService(services, IDelegationBaseService).openTask(taskId) : undefined,
  },
] satisfies readonly UIPageRegistration[];
