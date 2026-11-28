import {
  Avatar,
  Button,
  FilePickerButton,
  MessageComposer,
  ProjectIcon,
  SearchInput,
  Select,
  Separator,
  TaskPropertyLabel,
  Textarea,
} from '@batonai/ui/components';
import {
  ChevronDown,
  ChevronRight,
  Paperclip,
  Plus,
  TaskCircle,
  TaskCircleCheck,
  TaskEye,
  TaskPin,
} from '@batonai/ui/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Components/Task density',
  parameters: { layout: 'padded' },
} satisfies Meta;
export default meta;

const noop = () => undefined;

export const Panels: StoryObj<typeof meta> = {
  render: () => (
    <div className="task-board-surface mx-auto flex max-w-159 flex-col gap-4">
      <div className="flex items-center gap-2">
        <ProjectIcon size="compact" monogram="BA" colorKey="/batonai" />
        <Button size="toolbar" variant="outline">
          <Plus />
          添加子任务
        </Button>
        <Button size="compact-wide" variant="outline">
          打开编辑器
        </Button>
        <Button size="compact" variant="destructive" disabled>
          清理
        </Button>
      </div>
      <div className="flex items-center gap-2">
        <TaskCircle size={14} />
        <TaskCircleCheck size={14} strokeWidth={1.9} />
        <TaskEye size={14} />
        <TaskPin size={12} strokeWidth={1.75} />
        <Button size="toolbar" variant="outline">
          状态
          <ChevronDown size={12} className="size-3" />
        </Button>
        <Select
          appearance="toolbar"
          size="sm"
          showChevron
          defaultValue="position"
          aria-label="排序方式"
          options={[
            { value: 'position', label: '位置' },
            { value: 'priority', label: '优先级' },
          ]}
        />
      </div>
      <Button size="inline-compact" variant="subtle">
        <ChevronRight />
        查看思考过程
      </Button>
      <div className="grid grid-cols-2 gap-0.5 rounded-md bg-muted p-0.5">
        <Button size="segment" variant="outline" aria-pressed>
          Git Worktree
        </Button>
        <Button size="segment" variant="subtle" aria-pressed={false}>
          In-place
        </Button>
      </div>
      <div className="grid rounded-lg bg-sidebar ring-shadow">
        <Button size="list" variant="ghost">
          <span className="flex w-full flex-col gap-0.5 text-left">
            <span>运行记录 · 已完成</span>
            <span className="font-mono text-task-code leading-3.5 text-muted-foreground">
              3m 12s
            </span>
          </span>
        </Button>
      </div>
      <div className="flex items-center gap-1.75 text-task-body leading-4.5">
        <Avatar name="陈晨" fallback="陈" size="micro" tone="accent" decorative />
        陈晨
      </div>
      <SearchInput
        size="compact"
        aria-label="搜索任务"
        value=""
        onValueChange={noop}
        placeholder="Search issues…"
      />
      <Separator tone="subtle" />
      <div className="flex gap-1.75">
        <FilePickerButton
          label="添加附件"
          icon={<Paperclip size={15} className="size-3.75" />}
          onFilesAdded={noop}
          size="property-icon"
          variant="pill"
        />
        <Select
          appearance="pill"
          aria-label="Status"
          value="todo"
          options={[{ value: 'todo', label: 'Todo' }]}
          selectedLabel={<TaskPropertyLabel label="Todo" icon={<TaskCircle />} />}
        />
        <Button size="property-pill" variant="property">
          <TaskPropertyLabel
            label="一个较长的项目名称"
            icon={<ProjectIcon size="xs" monogram="BA" />}
          />
        </Button>
      </div>
      <MessageComposer
        appearance="comment"
        label="评论"
        editor={
          <Textarea
            variant="comment"
            aria-label="评论"
            placeholder="评论或提及智能体以继续…"
            rows={1}
          />
        }
        tools={
          <Button size="icon-xs" variant="ghost" aria-label="附加文件">
            <Paperclip />
          </Button>
        }
        submitAction={{ label: '发送', status: 'disabled', intent: 'send', onActivate: noop }}
      />
    </div>
  ),
};
