import type { ListDisplay } from '../../agent/agent.interface';

const updatedAt = 'updated_at';
const createdAt = 'created_at';
export const skillColumnLabels = {
  name: '名称',
  agents: '被谁使用',
  [updatedAt]: '更新时间',
  [createdAt]: '创建时间',
};
export const skillColumns = ['agents', updatedAt, createdAt] as const;
export const skillSortFields = [updatedAt, createdAt, 'name'] as const;
export const isSkillSortField = (value: string): value is ListDisplay['skills']['sort']['field'] =>
  skillSortFields.some((field) => field === value);
