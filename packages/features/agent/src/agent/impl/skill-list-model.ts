import type { ListDisplay, ListedSkill } from '@batonai/data-service';
import { computed, makeAutoObservable, observable } from 'mobx';
import type { AgentError, ISkillListModel, LoadStatus } from '../agent.interface';
import { compareListRows, matchesQuery } from './list-display';

export class SkillListModel implements ISkillListModel {
  readonly skills = new Map<string, ListedSkill>();
  status: LoadStatus = 'idle';
  error: AgentError | undefined = undefined;
  display: ListDisplay['skills'] = {
    sort: { field: 'updated_at', direction: 'desc' },
    columns: ['agents', 'updated_at', 'created_at'],
    filters: { agentIds: [] },
  };
  query = '';

  constructor() {
    makeAutoObservable(this, {
      skills: observable.shallow,
      display: observable.ref,
      error: observable.ref,
      ids: computed.struct,
    });
  }

  get catalog(): readonly ListedSkill[] {
    return [...this.skills.values()];
  }

  get ids(): readonly string[] {
    const { agentIds } = this.display.filters;
    const query = this.query.trim().toLowerCase();
    return [...this.skills.values()]
      .filter(
        ({ skill, agents }) =>
          (!agentIds.length || agents.some((agent) => agentIds.includes(agent.agentId))) &&
          matchesQuery(query, skill.name, skill.description),
      )
      .sort(
        ({ skill: a }, { skill: b }) =>
          compareListRows(a, b, this.display.sort) || a.skillId.localeCompare(b.skillId),
      )
      .map(({ skill }) => skill.skillId);
  }
}
