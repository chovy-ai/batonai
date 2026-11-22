import { Button, Carousel, GuideEmptyState } from '@batonai/ui/components';
import {
  BookOpen,
  BookOpenText,
  Bot,
  ClaudeLogo,
  Download,
  FileText,
  Link,
  Monitor,
  Plus,
} from '@batonai/ui/icons';
import { memo } from 'react';

const agentArt = (
  <div className="w-full rounded-lg border border-border bg-card p-3 shadow-card">
    <p className="text-body font-medium">这个智能体需要做什么？</p>
    <p className="mt-2 min-h-14 rounded-md border border-border p-2 text-caption">
      审查前端 PR，重点看可访问性和性能，结论写在 PR 评论里。
      <span aria-hidden="true" className="ml-0.5 inline-block h-3 w-px bg-link align-middle" />
    </p>
    <div className="mt-2.5 flex flex-wrap gap-1.5 text-micro text-muted-foreground">
      <span className="flex items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5">
        <Monitor size={12} />
        studio-mbp
      </span>
      <span className="flex items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5">
        <ClaudeLogo size={12} />
        Claude Code
      </span>
      <span className="rounded-sm bg-muted px-1.5 py-0.5">Sonnet 4.5</span>
    </div>
  </div>
);

const methods = [
  { title: '手动创建', description: '从空白的 SKILL.md 开始写。', Icon: Plus },
  {
    title: '从本地导入',
    description: '选择包含 SKILL.md 的文件夹、单个 skill / ZIP 包。',
    Icon: FileText,
  },
  { title: '从 URL 导入', description: '通过 URL 拉取已有的 skill。', Icon: Download },
  { title: '从运行时复制', description: '把本地运行时已安装的 skill 复制到工作区。', Icon: Link },
];

const skillArt = (
  <div className="w-full rounded-lg border border-border bg-card p-1.5 shadow-card">
    {methods.map(({ title, description, Icon }, index) => (
      <div
        key={title}
        className={
          index === 2
            ? 'flex items-center gap-2.5 rounded-md bg-muted p-1.5'
            : 'flex items-center gap-2.5 p-1.5'
        }
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-md border border-border bg-card">
          <Icon size={14} aria-hidden="true" />
        </span>
        <span className="min-w-0 text-caption">
          <span className="block truncate font-medium">{title}</span>
          <span className="block truncate text-micro text-muted-foreground">{description}</span>
        </span>
      </div>
    ))}
  </div>
);

const assignmentArt = (
  <div className="w-full rounded-lg border border-border bg-card p-3 shadow-card">
    <p className="mb-2 text-caption font-medium">a11y-review</p>
    <p className="border-t border-border py-2 text-caption text-muted-foreground">分配给智能体</p>
    <p className="py-1 text-caption">🌈 代码审查员</p>
    <p className="py-1 text-caption">⚡ 性能分析师</p>
  </div>
);

const agents = [
  {
    id: 'describe',
    title: '一句话说清它做什么',
    description: '描述职责，选好运行时和模型，就能创建。之后随时改指令、加 skill。',
    content: agentArt,
  },
  {
    id: 'assign',
    title: '分配给智能体',
    description: '为智能体分配可复用的技能。',
    content: assignmentArt,
  },
  {
    id: 'deliver',
    title: '检查结果',
    description: '审查可访问性和性能，结论写在 PR 评论里。',
    content: agentArt,
  },
];

const skills = [
  {
    id: 'methods',
    title: '四种方式添加',
    description: '从空白的 SKILL.md 写起，或从本地文件夹、URL、运行时导入已有的 skill。',
    content: skillArt,
  },
  {
    id: 'assign',
    title: '分配给智能体',
    description: '为多个智能体分配同一个技能。',
    content: assignmentArt,
  },
  {
    id: 'local',
    title: '在本机使用',
    description: '使用本机 Provider 已有的技能。',
    content: skillArt,
  },
];

const agentColumns = ['智能体', '状态', 'owner', '运行时', '模型', '最近活跃'];
const skillColumns = ['名称', '被谁使用', '来源', '添加者', '更新时间'];

export const GuideExample = memo(function GuideExample({
  kind,
}: {
  kind: 'agent' | 'skill' | 'carousel';
}) {
  const skill = kind === 'skill';
  const carousel = (
    <Carousel label={skill ? '技能示例' : '智能体示例'} slides={skill ? skills : agents} />
  );
  if (kind === 'carousel') {
    return carousel;
  }
  return (
    <GuideEmptyState
      label={skill ? '技能' : '智能体'}
      icon={
        skill ? <BookOpenText size={14} aria-hidden="true" /> : <Bot size={14} aria-hidden="true" />
      }
      title={skill ? '把团队的做事方法写成 skill' : '招第一位 AI 队友'}
      description={
        skill
          ? 'Skill 是一份可复用的做事说明（SKILL.md）。在工作区里添加一次，分配给哪个智能体，它就会照着做。'
          : '智能体像团队成员一样接任务：在你的运行时上用 Claude Code、Codex 等工具动手做，做完在评论里交付。'
      }
      action={
        <Button>
          <Plus aria-hidden="true" />
          {skill ? '新建 skill' : '新建智能体'}
        </Button>
      }
      secondaryAction={
        <Button variant="ghost">
          <BookOpen aria-hidden="true" />
          阅读文档
        </Button>
      }
      footer={
        !skill && (
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {['接入运行时', '创建智能体', '给它分配一个任务'].map((label, index) => (
              <li key={label} className="flex h-11 items-center gap-2.5 px-3 text-label">
                <span
                  aria-hidden="true"
                  className="size-3.5 rounded-full border border-muted-foreground"
                />
                {label}
                {index === 0 && (
                  <span className="ml-auto px-2 text-caption font-medium">去接入</span>
                )}
              </li>
            ))}
          </ul>
        )
      }
      columns={skill ? skillColumns : agentColumns}
      illustration={carousel}
    />
  );
});
