import type { ListDisplay } from '../../agent/agent.interface';
import type { AgentMessageKey } from '../i18n';

const updatedAt = 'updated_at';
const createdAt = 'created_at';
export const skillColumnLabelKeys = {
  name: 'name',
  agents: 'skillUsedBy',
  [updatedAt]: 'updatedAt',
  [createdAt]: 'createdAt',
} satisfies Record<string, AgentMessageKey>;
export const skillColumns = ['agents', updatedAt, createdAt] as const;
export const skillSortFields = [updatedAt, createdAt, 'name'] as const;
export const isSkillSortField = (value: string): value is ListDisplay['skills']['sort']['field'] =>
  skillSortFields.some((field) => field === value);
