import type { ConversationPart, ConversationTurn } from './conversation/preview-conversation-types';

export const conversationHistory: readonly ConversationTurn[] = [
  {
    id: 'example-context',
    prompt: '搜索功能的验证情况怎么样？',
    elapsedMs: 12_000,
    submittedAt: '2026-11-21T06:08:00+08:00',
    completedAt: '2026-11-21T06:08:12+08:00',
    parts: [
      {
        id: 'context-reply',
        kind: 'reply',
        final: true,
        markdown:
          '已验证关键词搜索、排序和清除筛选。\n\n还需要确认搜索无结果时的说明，以及清除筛选后列表是否恢复。',
      },
    ],
    status: 'completed',
  },
  {
    id: 'example-delegation',
    prompt: '把排序改好，测试让 Codex 去补。',
    elapsedMs: 18_000,
    submittedAt: '2026-11-21T06:09:00+08:00',
    completedAt: '2026-11-21T06:09:18+08:00',
    parts: [
      {
        id: 'delegation-read',
        kind: 'tool',
        title: '读取排序实现',
        status: 'completed',
        output: 'src/search/sort.ts',
      },
      {
        id: 'delegation-card',
        kind: 'delegation',
        title: '补齐排序的单测',
        provider: 'Codex',
        status: 'completed',
      },
      {
        id: 'delegation-reply',
        kind: 'reply',
        final: true,
        markdown: '排序已经改好，测试交给了 Codex，完成后我再验收。',
      },
    ],
    status: 'completed',
  },
  {
    id: 'example-delegation-result',
    notice: '子任务「补齐排序的单测」已完成',
    elapsedMs: 9_000,
    completedAt: '2026-11-21T06:09:40+08:00',
    parts: [
      {
        id: 'delegation-result',
        kind: 'reply',
        final: true,
        markdown: 'Codex 加了 3 条测试，我看过了，都通过。',
      },
    ],
    status: 'completed',
  },
  {
    id: 'example-1',
    prompt: '帮我检查搜索结果为空时的提示，并补一条回归测试。',
    elapsedMs: 613_000,
    submittedAt: '2026-11-21T06:10:00+08:00',
    completedAt: '2026-11-21T06:20:13+08:00',
    parts: [
      { id: 'example-thinking', kind: 'thinking', text: '先检查搜索空状态，再验证清除筛选。' },
      {
        id: 'example-read',
        kind: 'tool',
        title: '读取搜索结果组件',
        status: 'completed',
        output: 'src/search/search-results.tsx',
      },
      {
        id: 'example-tool',
        kind: 'tool',
        title: '运行搜索结果测试',
        status: 'completed',
        command:
          'pnpm test search-results --run --include src/search/search-results.test.tsx --include src/search/search-empty-state.test.tsx --reporter=verbose',
        output: '4 tests passed',
      },
      {
        id: 'example-reply',
        kind: 'reply',
        final: true,
        markdown:
          '已补齐搜索无结果的提示。现在可以在 `search-results.tsx` 中查看空状态，并在原处清除筛选。\n\n这次处理了两种情况。\n\n- 搜索词没有匹配结果时，显示简短提示，保留已经输入的关键词。\n- 应用筛选后列表为空时，可以清除筛选并查看恢复后的结果。\n\n**验证结果**：搜索相关的 4 条测试通过。\n\n可以在 [Storybook](https://storybook.js.org/) 中查看这两种交互。',
      },
    ],
    status: 'completed',
  },
];

export const longConversationHistory: readonly ConversationTurn[] = [
  ...Array.from({ length: 240 }, (_, index): ConversationTurn => {
    const number = index + 1;
    return {
      id: `history-${number}`,
      prompt: `第 ${number} 个历史回合`,
      status: 'completed',
      elapsedMs: 42_000,
      parts: [
        {
          id: 'checks',
          kind: 'tool',
          title: '检查历史输出',
          status: 'completed',
          output: `第 ${number} 轮检查通过。\n`.repeat(8),
        },
        {
          id: 'answer',
          kind: 'reply',
          final: true,
          markdown: `第 ${number} 轮的验证已完成。\n\n${'已记录验证结果和后续处理。'.repeat((index % 7) + 1)}`,
        },
      ],
    };
  }),
  ...conversationHistory,
];

const thinking = {
  id: 'thinking',
  kind: 'thinking',
  text: '检查搜索区的空状态和清除筛选的反馈，再运行相关测试。',
} satisfies ConversationPart;

const tool = {
  id: 'tool',
  kind: 'tool',
  title: '检查搜索测试',
  command: 'pnpm test search-results',
} as const;

const reply = (markdown: string, final = false): ConversationPart => ({
  id: 'reply',
  kind: 'reply',
  markdown,
  final,
});
const result = '我检查了搜索结果的空状态和清除筛选流程。两种状态都可以在原处继续操作。';
const completedTool = { ...tool, status: 'completed', output: '4 tests passed' } as const;

export const conversationPreviewSteps: readonly (readonly ConversationPart[])[] = [
  [thinking, { ...tool, status: 'running' }],
  [thinking, completedTool, reply('我检查了搜索结果的空状态')],
  [thinking, completedTool, reply(result)],
  [
    thinking,
    completedTool,
    reply(
      `${result}\n\n可以用以下命令复查：\n\n\`\`\`bash\npnpm test search-results\n\`\`\``,
      true,
    ),
  ],
];
