import { Button, Carousel, GuideEmptyState } from '@batonai/ui/components';
import { BookOpenText, Bot, ClaudeLogo, FileText, Monitor, Plus } from '@batonai/ui/icons';
import { memo } from 'react';

const agentArt = (
  <div className="w-full rounded-lg border border-border bg-card p-3">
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

const skillArt = (
  <div className="w-full rounded-lg border border-border bg-card p-3">
    <p className="flex items-center gap-2 font-mono text-caption">
      <FileText size={14} aria-hidden="true" />
      SKILL.md
    </p>
    <p className="mt-2 border-t border-border pt-2 text-caption text-muted-foreground">
      检查页面是否可用键盘操作，并记录每个无法到达的控件。
    </p>
  </div>
);

const assignmentArt = (
  <div className="w-full rounded-lg border border-border bg-card p-3">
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
    description: '填写指令并选择 Provider 和模型。创建后可以继续调整指令和技能。',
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
    title: '编写技能说明',
    description: '在 SKILL.md 记录操作步骤和验收条件。',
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

const agentColumns = ['智能体', '状态', 'Provider', '模型', '创建时间'];
const skillColumns = ['名称', '被谁使用', '更新时间'];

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
      title={skill ? '把做事方法写成技能' : '创建第一个智能体'}
      description={
        skill
          ? '技能是一份可复用的做事说明，可以分配给一个或多个智能体。'
          : '配置指令和技能，让智能体在本机使用 Claude Code 或 Codex 完成工作。'
      }
      action={
        <Button>
          <Plus aria-hidden="true" />
          {skill ? '创建技能' : '创建智能体'}
        </Button>
      }
      columns={skill ? skillColumns : agentColumns}
      illustration={carousel}
    />
  );
});
