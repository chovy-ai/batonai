import { Button, Carousel, GuideEmptyState } from '@batonai/ui/components';
import { BookOpenText, Bot, Check, Plus } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { skillColumnLabels } from './skill-list-design';

const columns = Object.values(skillColumnLabels);
const slides = [
  {
    id: 'assign',
    title: '分配给智能体',
    description: '一个技能可以给多个智能体用。改动将在智能体下次启动时生效。',
    content: (
      <div className="grid w-full gap-2 rounded-lg border border-border bg-card p-3">
        <div className="flex items-center gap-2 font-mono text-label font-medium">
          <BookOpenText size={14} /> a11y-review
        </div>
        <p className="text-caption text-muted-foreground">先跑测试，再看可访问性和性能。</p>
        <ul className="grid gap-2 border-t border-border pt-2 text-caption">
          <li className="flex items-center gap-2">
            <Bot size={14} /> 代码审查员
            <Check size={14} className="ml-auto text-success-foreground" />
          </li>
          <li className="flex items-center gap-2">
            <Bot size={14} /> 全栈
            <Check size={14} className="ml-auto text-success-foreground" />
          </li>
        </ul>
      </div>
    ),
  },
];

export const SkillListGuide = observer(function SkillListGuide({
  onCreate,
}: {
  onCreate: () => void;
}) {
  return (
    <GuideEmptyState
      label="技能"
      icon={<BookOpenText size={14} />}
      title="把做事方法写成技能"
      description="技能是一份可复用的做事说明（SKILL.md）。创建后，可以分配给一个或多个智能体，让它们照着做。"
      columns={columns}
      action={
        <Button onClick={onCreate}>
          <Plus />
          创建技能
        </Button>
      }
      illustration={<Carousel label="技能示例" slides={slides} />}
    />
  );
});
