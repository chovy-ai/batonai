import {
  AssistantMessageRow,
  SubagentRow,
  SystemEventRow,
  UserMessageBubble,
  WorkActivityGroup,
} from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta: Meta<typeof WorkActivityGroup> = {
  title: 'Workspace/ConversationStream',
  component: WorkActivityGroup,
};

export default meta;

type Story = StoryObj<typeof WorkActivityGroup>;

const noop = () => undefined;

const SAMPLE_ASSISTANT_MARKDOWN = `已完成对话流组件对齐，核心变更如下：

| 组件 | 改动说明 |
| --- | --- |
| \`WorkActivityGroup\` | 去除嵌套卡片边框，改用 T3 极简平铺日志行与 \`live-tool-shine\` 扫光 |
| \`SystemEventRow\` | 改为居中水平细分割线 |
| \`MarkdownCodeBlock\` | 无底部分割线浮动顶栏，支持自动换行切换与复制确认 |

\`\`\`ts
export function formatElapsed(startedAt: string, nowMs: number): string {
  const seconds = Math.max(0, Math.floor((nowMs - Date.parse(startedAt)) / 1000));
  return seconds < 60 ? \`\${seconds}s\` : \`\${Math.floor(seconds / 60)}m \${seconds % 60}s\`;
}
\`\`\``;

export const FullConversationStream: Story = {
  render: () => (
    <div className="mx-auto flex max-w-(--baton-chat-content-max-width) flex-col gap-4 bg-background p-6">
      <SystemEventRow kind="compaction" title="已压缩更早的对话上下文" detail="保留最近 6 轮" />
      <UserMessageBubble
        text="帮我把对话流里的工具调用、代码块、系统分隔线和消息操作栏全部对齐 T3 Code 风格，去掉原本的卡片嵌套。"
        paths={[{ path: 'packages/ui/src/components/work-activity', kind: 'directory' }]}
        timestamp="18:10"
      />
      <WorkActivityGroup
        summary="3 项活动"
        status="in_progress"
        startedAt={new Date(Date.now() - 8000).toISOString()}
        items={[
          {
            id: 'r1',
            kind: 'reasoning',
            status: 'completed',
            title: 'Reasoning',
            text: 'Checking T3 WorkLog borderless layout and live-tool-shine utility in styles.css.',
          },
          {
            id: 'c1',
            kind: 'command',
            status: 'completed',
            title: 'pnpm typecheck && pnpm test',
            command: 'pnpm typecheck && pnpm test',
            output: 'Tasks: 8 successful, 8 total',
            exitCode: 0,
          },
          {
            id: 'f1',
            kind: 'file_change',
            status: 'in_progress',
            title: 'packages/ui/src/components/work-activity/work-item-row.tsx',
            changes: [
              {
                path: 'packages/ui/src/components/work-activity/work-item-row.tsx',
                kind: 'update',
                diff: '@@ -1,2 +1,2 @@\n-rounded-lg border\n+min-h-6 text-secondary-label',
              },
            ],
          },
        ]}
      />
      <SubagentRow
        id="sub-1"
        title="核对 Storybook 与暗黑模式对比度"
        provider="codex"
        status="in_progress"
        inspectLabel="查看子任务"
        onInspect={noop}
      />
      <AssistantMessageRow
        text={SAMPLE_ASSISTANT_MARKDOWN}
        alwaysShowMeta
        timestamp="18:12"
        copyLabel="复制"
        copiedLabel="已复制"
        quoteLabel="引用回复"
        forkLabel="从此条回复分叉"
        wrapLabel="切换自动换行"
        onQuote={noop}
        onFork={noop}
      />
    </div>
  ),
};
