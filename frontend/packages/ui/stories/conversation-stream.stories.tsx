import {
  type AssistantCitation,
  AssistantCitationChip,
  AssistantMessageRow,
  AssistantSelectionToolbar,
  ImageLightbox,
  type ImageLightboxItem,
  MarkdownContent,
  SubagentRow,
  SystemEventRow,
  TimelineFindBar,
  TimelineMinimap,
  type TimelineMinimapItem,
  TimelineViewport,
  TurnFoldTimelineRow,
  triggerAssistantCitationPulse,
  UserMessageBubble,
  WorkActivityGroup,
  WorkingTimelineRow,
} from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useRef, useState } from 'react';

const meta: Meta<typeof WorkActivityGroup> = {
  title: 'Workspace/ConversationStream',
  component: WorkActivityGroup,
};

export default meta;

type Story = StoryObj<typeof WorkActivityGroup>;

const noop = () => undefined;

const SAMPLE_SVG_1 =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="100%" height="100%" fill="SlateGray"/><text x="50%" y="50%" fill="White" font-size="28" text-anchor="middle" dominant-baseline="middle">Architecture Diagram 1</text></svg>',
  );
const SAMPLE_SVG_2 =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="100%" height="100%" fill="Teal"/><text x="50%" y="50%" fill="White" font-size="28" text-anchor="middle" dominant-baseline="middle">Timeline Benchmark 2</text></svg>',
  );
const SAMPLE_SVG_3 =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="100%" height="100%" fill="Indigo"/><text x="50%" y="50%" fill="White" font-size="28" text-anchor="middle" dominant-baseline="middle">Visual Diff 3</text></svg>',
  );

const GALLERY_IMAGES: readonly ImageLightboxItem[] = [
  { src: SAMPLE_SVG_1, alt: 'Architecture diagram', name: 'architecture.svg' },
  { src: SAMPLE_SVG_2, alt: 'Timeline benchmark', name: 'benchmark.svg' },
  { src: SAMPLE_SVG_3, alt: 'Visual diff', name: 'visual-diff.svg' },
];

const SAMPLE_ASSISTANT_MARKDOWN = `已完成对话流组件对齐，核心变更如下：

| 组件 | 改动说明 |
| --- | --- |
| \`WorkActivityGroup\` | 去除嵌套卡片边框，改用极简平铺日志行与 \`live-tool-shine\` 扫光 |
| \`SystemEventRow\` | 改为居中水平细分割线 |
| \`MarkdownCodeBlock\` | 无底部分割线浮动顶栏，支持 Shiki 高亮、自动换行切换与复制确认 |

\`\`\`ts title="src/format-elapsed.ts"
export function formatElapsed(startedAt: string, nowMs: number): string {
  const seconds = Math.max(0, Math.floor((nowMs - Date.parse(startedAt)) / 1000));
  return seconds < 60 ? \`\${seconds}s\` : \`\${Math.floor(seconds / 60)}m \${seconds % 60}s\`;
}
\`\`\``;

const KITCHEN_SINK_MARKDOWN = `# Heading Level 1

## Heading Level 2

### Heading Level 3

#### Heading Level 4

##### Heading Level 5

###### Heading Level 6 (Muted)

Check \`packages/ui/src/components/markdown/markdown-content.tsx:42\` and \`packages/session-base/src/views/session-timeline.tsx\` along with \`src/a/index.ts\` vs \`src/b/index.ts\`, or visit [GitHub](https://github.com) and [TypeScript Docs](https://www.typescriptlang.org/docs/).

Inline code wrapping across lines stays cohesive: \`const veryLongInlineCodeIdentifier = computeNormalizedMarkdownTokenOffset(source, start, end)\`[^1].

- Level 1 bullet
  - Level 2 circle bullet
    - Level 3 square bullet

99. Ninety-ninth item with tabular-nums gutter
100. Hundredth item aligned cleanly
    1. Nested alpha item
        1. Nested roman item

- [x] Port Diagnostics borderless table with 5-format copy menu
- [x] Support KaTeX inline & block math formulas
- [ ] Add interactive terminal runner hook

> [!NOTE]
> Useful context that users should keep in mind when reviewing markdown blocks.

> [!TIP]
> Press Cmd+F to jump across occurrences without mutating the rendered DOM.

> [!IMPORTANT]
> Virtualized rows pin active find matches and citation targets automatically.

> [!WARNING]
> Very wide tables scroll horizontally with edge fade masks.

> [!CAUTION]
> Always sanitize raw HTML blocks before rendering user-supplied content.

> ★ Insight
> Splitting top-level markdown blocks while streaming avoids re-parsing completed fences.

Inline formula $E = mc^2$ and display equation:

$$
\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}
$$

| Metric | Module | Baseline | Target | Owner | Notes |
| --- | --- | --- | --- | --- | --- |
| Shiki Highlight | M4.2 | Plain text | LRU 500 cache | UI | Syncs Light and Dark themes |
| Diagnostics Table | M4.3 | Boxed border | Row dividers | UI | ScrollArea fade + 5 copy formats |
| Math Rendering | M4.4 | None | $O(n \\log n)$ | UI | Preserves TeX on copy |

\`\`\`bash
pnpm --filter @batonai/ui test
\`\`\`

\`\`\`markdown
### Embedded Markdown Preview
Click the **Eye** button in the top-right toolbar to toggle between *source* and *preview*.
\`\`\`

\`\`\`text
Plaintext block inherits prose foreground color cleanly.
\`\`\`

\`\`\`mermaid
flowchart LR
  Selection[Select Assistant Text] --> Toolbar[Floating Cite Button]
  Toolbar --> Chip[Composer Citation Chip]
  Chip --> Jump[Jump + 2-Pulse Highlight]
\`\`\`

\`\`\`mermaid
flowchart LR
  A --> --> BrokenSyntax
\`\`\`

<details>
<summary>Expandable diagnostic details</summary>

Hidden details expand automatically when matched by Cmd+F via \`beforematch\`.

</details>

[^1]: Footnote section styled with top divider and smooth fragment scrolling.`;

const LONG_USER_MESSAGE = Array.from(
  { length: 14 },
  (_, i) =>
    `${i + 1}. Detailed architectural review requirement covering virtualization, scroll memory, minimap clustering, CSS custom highlights, and markdown fidelity for long user prompts.`,
).join('\n');

const SAMPLE_CITATION: AssistantCitation = {
  id: 'cite-demo-1',
  messageId: 'assistant-cite-demo',
  text: 'CSS.highlights paints non-invasive ranges without mutating the rendered Markdown DOM.',
  start: 35,
  end: 120,
  prefix: 'When searching or citing passages, ',
  suffix: ' This keeps selection and copy intact.',
  comment: 'Can we also make sure folded user bubbles auto-expand on match?',
};

const MINIMAP_ITEMS: readonly TimelineMinimapItem[] = [
  {
    id: 'm1',
    rowIndex: 0,
    userText: 'Audit Module M4 markdown and timeline parity',
    assistantText:
      'Identified 10 alignment items across typography, Shiki, tables, math, mermaid, and find.',
  },
  {
    id: 'm2',
    rowIndex: 2,
    userText: 'Add virtualized TimelineViewport with scroll memory',
    assistantText:
      'Switched to @tanstack/react-virtual with 40px follow re-arm and zero-jump prepend anchoring.',
  },
  {
    id: 'm3',
    rowIndex: 4,
    userText: 'Wire Cmd+F CSS Custom Highlights and Cite workflow',
    assistantText:
      'Implemented per-occurrence counting, baton-thread-find highlights, and floating Cite toolbar.',
  },
  {
    id: 'm4',
    rowIndex: 6,
    userText: 'Verify light and dark themes in Storybook',
    assistantText: 'All stories pass arch checks and unit tests cleanly.',
  },
];

export const FullConversationStream: Story = {
  render: () => (
    <div className="mx-auto flex max-w-(--baton-chat-content-max-width) flex-col gap-4 bg-background p-6">
      <SystemEventRow kind="compaction" title="已压缩更早的对话上下文" detail="保留最近 6 轮" />
      <UserMessageBubble
        text="帮我把对话流里的工具调用、代码块、系统分隔线和消息操作栏全部对齐 T3 Code 风格，去掉原本的卡片嵌套。"
        paths={[{ path: 'packages/ui/src/components/work-activity', kind: 'directory' }]}
        timestamp="18:10"
        fullTimestamp="2026-12-12 18:10:04"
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
            text: 'Checking borderless layout and live-tool-shine utility in styles.css.',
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
        itemId="assistant-main-1"
        text={SAMPLE_ASSISTANT_MARKDOWN}
        alwaysShowMeta
        timestamp="18:12"
        fullTimestamp="2026-12-12 18:12:30"
        copyLabel="复制"
        copiedLabel="已复制"
        quoteLabel="引用回复"
        forkLabel="从此条回复分叉"
        wrapLabel="切换自动换行"
        onQuote={noop}
        onFork={noop}
        onOpenLink={noop}
      />
    </div>
  ),
};

export const MarkdownKitchenSink: Story = {
  render: () => {
    const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
    return (
      <div className="mx-auto max-w-(--baton-chat-content-max-width) bg-background p-6">
        <MarkdownContent
          text={KITCHEN_SINK_MARKDOWN}
          cwd="/repo/baton-ai"
          onOpenLink={noop}
          onRunShellCommand={noop}
          onPreviewImage={() => setLightboxIndex(0)}
        />
        <ImageLightbox
          images={lightboxIndex !== null ? GALLERY_IMAGES : undefined}
          initialIndex={lightboxIndex ?? 0}
          onClose={() => setLightboxIndex(null)}
        />
      </div>
    );
  },
};

export const UserAndAssistantStates: Story = {
  render: () => {
    const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
    return (
      <div className="mx-auto flex max-w-(--baton-chat-content-max-width) flex-col gap-4 bg-background p-6">
        <UserMessageBubble
          text=""
          attachments={[
            { id: 'only-1', name: 'architecture.svg', isImage: true, url: SAMPLE_SVG_1 },
            { id: 'only-2', name: 'benchmark.svg', isImage: true, url: SAMPLE_SVG_2 },
            { id: 'only-3', name: 'visual-diff.svg', isImage: true, url: SAMPLE_SVG_3 },
          ]}
          timestamp="10:14"
          onPreviewImage={(_src, _alt, idx) => setLightboxIdx(idx ?? 0)}
        />
        <UserMessageBubble
          text="Here are the release notes and design spec files attached above the bubble."
          attachments={[
            { id: 'f1', name: 'design-spec.pdf', isImage: false, sizeBytes: 248_320, url: '#f1' },
            { id: 'f2', name: 'benchmarks.csv', isImage: false, sizeBytes: 14_200, url: '#f2' },
          ]}
          groupedWithNext
          timestamp="10:15"
        />
        <UserMessageBubble
          text="Focus on the virtualization scroll anchor first."
          steered
          groupedWithPrevious
          groupedWithNext
          timestamp="10:16"
        />
        <UserMessageBubble
          text="Second steer message continues the steer group without repeating the label."
          steered
          continuesSteer
          groupedWithPrevious
          timestamp="10:17"
        />
        <UserMessageBubble
          text={LONG_USER_MESSAGE}
          timestamp="10:18"
          fullTimestamp="2026-12-12 10:18:00"
        />
        <AssistantMessageRow
          itemId="a-streaming"
          text="Streaming response text renders cleanly without a trailing spinner or empty toolbar placeholder."
          streaming
        />
        <AssistantMessageRow
          itemId="a-interrupted"
          text="Started refactoring the viewport before receiving an interrupt signal."
          status="interrupted"
          alwaysShowMeta
          timestamp="10:20"
        />
        <AssistantMessageRow
          itemId="a-empty"
          text=""
          status="failed"
          alwaysShowMeta
          timestamp="10:21"
        />
        <ImageLightbox
          images={lightboxIdx !== null ? GALLERY_IMAGES : undefined}
          initialIndex={lightboxIdx ?? 0}
          onClose={() => setLightboxIdx(null)}
        />
      </div>
    );
  },
};

export const TimelineMinimapAndFindBar: Story = {
  render: () => {
    const [query, setQuery] = useState('virtualized');
    const [activeIdx, setActiveIdx] = useState(1);
    const [foldExpanded, setFoldExpanded] = useState(false);
    return (
      <div className="relative flex h-[32rem] flex-col border border-border bg-background">
        <TimelineViewport
          hasOlder
          topFadeEnabled
          loadOlderError="Offline — showing cached turns only."
          bottomSummary="Streaming"
          labels={{
            loadOlder: 'Load earlier turns',
            loadingOlder: 'Loading…',
            jumpToBottom: 'Scroll to end',
          }}
          onLoadOlder={noop}
          footerSlot={
            <WorkingTimelineRow startedAt={new Date(Date.now() - 12_000).toISOString()} />
          }
          overlay={
            <>
              <TimelineFindBar
                open
                query={query}
                matchCount={query.trim() === 'none' ? 0 : 7}
                activeMatchIndex={activeIdx}
                labels={{
                  placeholder: 'Find in conversation…',
                  previous: 'Previous match',
                  next: 'Next match',
                  close: 'Close find',
                }}
                onQueryChange={setQuery}
                onPrevious={() => setActiveIdx((i) => (i + 6) % 7)}
                onNext={() => setActiveIdx((i) => (i + 1) % 7)}
                onClose={noop}
              />
              <TimelineMinimap
                items={MINIMAP_ITEMS}
                visibleStart={2}
                visibleEnd={4}
                onSelect={noop}
              />
            </>
          }
        >
          <TurnFoldTimelineRow
            label="Worked for 14s · 5 tool calls"
            expanded={foldExpanded}
            createdAt="2026-12-12T10:15:00Z"
            onToggle={() => setFoldExpanded((v) => !v)}
          />
          {MINIMAP_ITEMS.map((item) => (
            <div key={item.id} className="space-y-2">
              <UserMessageBubble text={item.userText ?? ''} />
              <AssistantMessageRow
                itemId={item.id}
                text={item.assistantText ?? ''}
                alwaysShowMeta
              />
            </div>
          ))}
        </TimelineViewport>
      </div>
    );
  },
};

export const CiteWorkflowShowcase: Story = {
  render: () => {
    const viewportRef = useRef<HTMLDivElement | null>(null);
    const [citations, setCitations] = useState<readonly AssistantCitation[]>([SAMPLE_CITATION]);
    const [editingId, setEditingId] = useState<string | undefined>(SAMPLE_CITATION.id);

    const handleJump = (citation: AssistantCitation) => {
      const source = viewportRef.current?.querySelector<HTMLElement>(
        `[data-assistant-citation-source="${citation.messageId}"]`,
      );
      if (source) {
        triggerAssistantCitationPulse(source, citation, viewportRef.current);
      }
    };

    return (
      <div className="mx-auto flex max-w-(--baton-chat-content-max-width) flex-col gap-4 bg-background p-6">
        <div ref={viewportRef} data-assistant-citation-viewport="true" className="space-y-4">
          <AssistantMessageRow
            itemId="assistant-cite-demo"
            text="When searching or citing passages, CSS.highlights paints non-invasive ranges without mutating the rendered Markdown DOM. This keeps selection and copy intact. Highlight any text here to test the floating Cite button."
            alwaysShowMeta
            timestamp="14:30"
          />
          <UserMessageBubble
            text="Looks great — let us wire this into SessionTimeline as well."
            citations={[SAMPLE_CITATION]}
            replyRecord={{
              id: 'reply-demo-1',
              label: 'Architecture summary',
              citation: { ...SAMPLE_CITATION, prefix: '', suffix: '', comment: undefined },
              subagents: [{ id: 's1', title: 'Codebase Researcher' }],
            }}
            onJumpToCitation={handleJump}
            timestamp="14:31"
          />
        </div>

        <div className="rounded-2xl border border-border bg-card p-3">
          <div className="mb-2 text-2xs font-medium text-muted-foreground">
            Composer Citation Chips
          </div>
          <div className="flex flex-wrap gap-1.5">
            {citations.map((citation) => (
              <AssistantCitationChip
                key={citation.id}
                citation={citation}
                commentOpen={editingId === citation.id}
                onJumpToSource={handleJump}
                onCommentOpenChange={(open) => setEditingId(open ? citation.id : undefined)}
                onSaveComment={(comment) =>
                  setCitations((prev) =>
                    prev.map((c) => (c.id === citation.id ? { ...c, comment } : c)),
                  )
                }
                onRemove={() => setCitations((prev) => prev.filter((c) => c.id !== citation.id))}
              />
            ))}
          </div>
        </div>

        <AssistantSelectionToolbar
          viewport={viewportRef.current}
          onCite={(citation) => {
            setCitations((prev) => [...prev.filter((c) => c.id !== citation.id), citation]);
            setEditingId(citation.id);
            return true;
          }}
        />
      </div>
    );
  },
};
