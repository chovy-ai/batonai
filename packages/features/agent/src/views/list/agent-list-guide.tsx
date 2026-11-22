import { Button, Carousel, GuideEmptyState } from '@batonai/ui/components';
import { Bot, ClipboardList, FileText, Plus, Search } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';

const columns = ['智能体', '状态', 'Provider', '模型', '创建时间'];
const slides = [
  ['review', '审查代码', '审查前端 PR，重点看可访问性和性能，结论写在 PR 评论里。', ClipboardList],
  ['research', '整理调研结果', '对照原始资料，整理主要结论并附上来源。', Search],
  ['docs', '维护项目文档', '检查项目说明和代码是否一致，指出需要更新的地方。', FileText],
] as const;
const guideSlides = slides.map(([id, title, detail, Icon]) => ({
  id: String(id),
  title: String(title),
  description: String(detail),
  content: (
    <div className="w-full rounded-lg border border-border bg-card p-4">
      <p className="flex items-center gap-2 text-body font-medium">
        <Icon />
        {title}
      </p>
      <p className="mt-3 rounded-md border border-border p-3 text-caption">{detail}</p>
    </div>
  ),
}));

interface AgentListGuideProps {
  onCreate: () => void;
}

export const AgentListGuide = observer(function AgentListGuide({ onCreate }: AgentListGuideProps) {
  return (
    <GuideEmptyState
      label="智能体"
      icon={<Bot />}
      title="创建第一个智能体"
      description="配置专用指令和技能，让智能体在本机使用 Claude Code 或 Codex 完成工作。"
      columns={columns}
      action={
        <Button onClick={onCreate}>
          <Plus aria-hidden="true" />
          创建智能体
        </Button>
      }
      illustration={<Carousel label="智能体示例" slides={guideSlides} />}
    />
  );
});
