import type { Agent, MemoryEntry, Skill } from '@batonai/data-service';
export const timestamp = '2026-11-24T10:00:00Z';
export const configAgent: Agent = {
  agentId: 'agt_9f2a8c1d4b',
  name: '代码审查员',
  description: '审查前端 PR 与架构边界，重点检查可访问性、状态流和性能回归。',
  provider: 'claude',
  instructions:
    '**角色职责**你是 BatonAI 的前端代码与架构审查员，负责在合并前核查改动质量。\n\n**审查重点**1) 检查五层单向依赖方向；2) 核对描边是否全量使用 ring-shadow* 且无 outline；  \n3) 检查 MobX 状态写入是否包裹在 runInAction 内，禁止跨 feature 引用 views。\n\n**输出格式**按「阻断问题 / 建议优化 / 验证缺口」三段给出具体文件路径与行号。',
  model: 'claude-opus-4-6',
  reasoningEffort: 'high',
  permissionMode: 'auto',
  customEnv: { EDITOR: 'code', REVIEW_MODE: 'strict', LANG: 'zh_CN.UTF-8' },
  customArgs: ['--verbose', '--debug'],
  mcpConfig: {
    mcpServers: {
      'playwright-local': {
        command: 'npx',
        args: ['-y', '@playwright/mcp@latest', '--headless'],
        env: {},
        url: '',
      },
      'figma-design-tokens': { command: '', args: [], env: {}, url: 'http://127.0.0.1:3845/mcp' },
    },
  },
  conversationStarters: [
    { label: '审查当前分支改动', prompt: '检查 git diff 的架构边界与潜在回归风险' },
    { label: '核对 design.md 规范', prompt: '检查描边、密度、对比度与术语一致性' },
  ],
  disabledRuntimeSkills: [],
  skills: [
    { skillId: 'verify-ui', enabled: true },
    { skillId: 'arch-boundary-check', enabled: true },
    { skillId: 'copy-polish', enabled: false },
  ],
  createdAt: timestamp,
  updatedAt: timestamp,
};
export const configSkills: Skill[] = (
  [
    ['verify-ui', '在真实 Chromium 中按 design.md 验收项核对 Storybook 截图与交互'],
    ['arch-boundary-check', '核查前端五层依赖边界与 daemon 微服务模块单向依赖'],
    ['copy-polish', '检查界面中文术语、全角标点与中英文空格规范'],
  ] as const
).map(([name, description]) => ({
  skillId: name,
  name,
  description,
  content: description,
  files: [],
  createdAt: timestamp,
  updatedAt: timestamp,
}));
export const reviewBody =
  '# PR 审查结论优先给出可执行修复方案\n\n先指出跨层依赖与视觉回归，再附带最小可执行改动建议。\n\n---\n\n## 审查原则\n\n1. 审查意见保持克制直接，每条问题附带具体文件路径与行号。\n2. 凡描边使用硬 border，统一替换为 `ring-shadow*` 语义 token。\n3. 聚焦禁止出现 `outline`，状态写入须包裹于 `runInAction` 内。\n\n## 推荐输出结构\n\n- **阻断问题：** 跨层依赖违规、状态竞态、可访问性或安全边界问题。\n- **建议优化：** 视觉色深层次、ring-shadow 一致性与组件职责拆分。\n- **验证缺口：** 缺失的边界单测、typecheck 或 1:1 截图核对项。\n\n> 修改内容后按 ⌘S 保存；如需编辑 title、description 等 Frontmatter 字段，  \n> 可切换至右上角「源码」模式。';
const memories = [
  ['feedback/pr-review-style.md', 'PR 审查优先给出可执行修复方案', '2026-11-27'],
  ['feedback/ring-shadow-rules.md', '描边统一使用 ring-shadow*', '2026-11-25'],
  ['project/general/frontend-layers.md', '前端五层单向依赖架构边界', '2026-11-24'],
  ['project/batonai/daemon-contracts.md', 'Daemon 模块间单向契约规范', '2026-11-22'],
  ['reference/mac14-scale-spec.md', 'Mac 14" 标尺与图标尺寸下限', '2026-11-20'],
  ['reference/queued-messages.md', '对话流排队消息原地编辑约定', '2026-11-18'],
] as const;
export const configMemory: MemoryEntry[] = memories.map(([path, title, date], index) => {
  const description = index === 0 ? '先指出跨层依赖与视觉回归，再附带最小可执行改动建议。' : title;
  const body = index === 0 ? reviewBody : `## 约定\n\n${title}。`;
  const document = `---\ntitle: ${JSON.stringify(title)}\ndescription: ${JSON.stringify(description)}\n---\n${body}`;
  return {
    path,
    title,
    description,
    body,
    source: 'user',
    createdAt: timestamp,
    updatedAt: `${date}T10:00:00Z`,
    document,
    size: new TextEncoder().encode(document).length,
  };
});
