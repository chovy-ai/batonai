import type { FileTreeNode } from '@batonai/ui/components';

export const instructions = [
  '# 角色',
  '你是资深前端审查员。',
  '',
  '## 关注点',
  '- 可访问性：键盘、读屏、对比度',
  '- 性能：重渲染、包体积',
  '',
  '## 输出',
  '在 PR 评论里按严重程度列出问题。',
].join('\n');

export const memory = [
  '---',
  'title: 按严重程度排序问题',
  'description: 评论里先写阻塞问题，再写建议，最后写可选优化',
  'created_at: "2026-11-20T08:12:00Z"',
  'updated_at: "2026-11-20T08:12:00Z"',
  'source: task-1a2b',
  '---',
  '用户反馈：评论按严重程度分组，阻塞问题放最前面。',
  '',
  '**Why:** 评审者先看阻塞项决定是否合并。',
  '**How to apply:** 每次输出审查结论时按 阻塞 / 建议 / 可选 三组。',
  '',
].join('\n');

export const skill = [
  '---',
  'name: a11y-review',
  'description: 审查前端代码的可访问性',
  '---',
  '',
  '# 可访问性审查',
  '',
  '1. 检查所有交互元素能用键盘到达。',
  '2. 检查图标按钮有 aria-label。',
  '3. 用 checklist.md 里的对比度要求核对配色。',
].join('\n');

export const reviewerName = '代码审查员';
export const reviewerSummary = '审查前端 PR，重点看可访问性和性能，结论写在 PR 评论里。';

export const memoryFiles: readonly FileTreeNode[] = [
  { kind: 'file', id: 'index', label: 'MEMORY.md', icon: 'lock' },
  {
    id: 'feedback',
    kind: 'folder',
    label: 'feedback',
    count: 2,
    children: [
      { kind: 'file', id: 'format', label: 'no-nitpick-format.md' },
      { kind: 'file', id: 'severity', label: 'prefer-severity-order.md' },
    ],
  },
  {
    id: 'project',
    kind: 'folder',
    label: 'project',
    count: 1,
    children: [
      {
        id: 'general',
        kind: 'folder',
        label: 'general',
        count: 1,
        children: [{ kind: 'file', id: 'budget', label: 'perf-budget.md' }],
      },
    ],
  },
  {
    id: 'reference',
    kind: 'folder',
    label: 'reference',
    count: 1,
    children: [{ kind: 'file', id: 'checklist', label: 'a11y-checklist.md' }],
  },
  { id: 'trash', kind: 'folder', label: '.trash', icon: 'trash', count: 0, children: [] },
];
