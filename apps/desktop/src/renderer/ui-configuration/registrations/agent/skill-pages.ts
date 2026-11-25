import { getService } from '@batonai/bedrock/di';
import { DisposableStore } from '@batonai/bedrock/dispose';
import { IAgentService } from '@batonai/feature-agent';
import { BookOpen } from '@batonai/ui/icons';
import { desktopMessages } from '../../../desktop-i18n';
import type { UIPageRegistration } from '../../ui-configuration.interface';
import { skillRoutes } from './agent-routes';
import { SkillRoute } from './skill-route';

export const skillPages = [
  {
    id: skillRoutes.list,
    path: '/skills',
    title: '技能',
    icon: BookOpen,
    navigation: { area: 'primary', order: 45 },
    component: SkillRoute,
    retain: (_params, services) => {
      const service = getService(services, IAgentService);
      const holds = new DisposableStore();
      holds.add(service.openList('agents'));
      holds.add(service.openList('skills'));
      return holds;
    },
  },
  {
    id: skillRoutes.detail,
    path: '/skills/:skillId',
    title: '技能详情',
    icon: BookOpen,
    ownerPageId: skillRoutes.list,
    component: SkillRoute,
    resolveTitle: ({ skillId }, services) => {
      const service = getService(services, IAgentService);
      return skillId
        ? (service.skill(skillId)?.skill?.name ?? service.skills.skills.get(skillId)?.skill.name)
        : undefined;
    },
    retain: ({ skillId }, services) => {
      if (!skillId) {
        return undefined;
      }
      const service = getService(services, IAgentService);
      const holds = new DisposableStore();
      holds.add(service.openList('agents'));
      holds.add(service.openList('skills'));
      holds.add(service.openSkill(skillId));
      return holds;
    },
    canClose: ({ skillId }, services) =>
      !skillId || !getService(services, IAgentService).skill(skillId)?.saving,
    confirmLeave: ({ skillId }, services) => {
      const service = getService(services, IAgentService);
      return skillId && service.skill(skillId)?.dirtyCount
        ? {
            description: desktopMessages.t('confirmSkillLeave'),
            discard: () => service.discardSkill(skillId),
          }
        : undefined;
    },
  },
] satisfies readonly UIPageRegistration[];
