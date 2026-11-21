import { usePersistCallback } from '@batonai/ui';
import {
  Avatar,
  Button,
  DropdownMenu,
  Input,
  KanbanPreviewPanel,
  Textarea,
} from '@batonai/ui/components';
import { Circle, Ellipsis, Pin, Plus, Send } from '@batonai/ui/icons';
import { type FormEvent, memo, useState } from 'react';
import type { ExampleTask } from './kanban-example-data';
import { KanbanExamplePreviewProperties } from './kanban-example-preview-properties';

interface KanbanExamplePreviewProps {
  task: ExampleTask;
  subtasks: readonly ExampleTask[];
  position: number;
  total: number;
  readOnly: boolean;
  onNavigate: (direction: 'previous' | 'next') => void;
  onClose: () => void;
  onOpen: (id: string) => void;
  onComment: (taskId: string, text: string) => void;
  onAddSubtask: (title: string, parent: ExampleTask) => void;
  onUpdate: (id: string, patch: Partial<ExampleTask>) => void;
}

export const KanbanExamplePreview = memo(function KanbanExamplePreview({
  task,
  subtasks,
  position,
  total,
  readOnly,
  onNavigate,
  onClose,
  onOpen,
  onComment,
  onAddSubtask,
  onUpdate,
}: KanbanExamplePreviewProps) {
  const [comment, setComment] = useState('');
  const [childTitle, setChildTitle] = useState('');
  const [creatingChild, setCreatingChild] = useState(false);
  const showChildForm = usePersistCallback(() => setCreatingChild(true));
  const closeChildForm = usePersistCallback(() => setCreatingChild(false));
  const addChild = usePersistCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = childTitle.trim();
    if (title) {
      onAddSubtask(title, task);
      setChildTitle('');
      closeChildForm();
    }
  });
  const open = usePersistCallback(() => onOpen(task.id));
  const submit = usePersistCallback((event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (comment.trim()) {
      onComment(task.id, comment.trim());
      setComment('');
    }
  });
  const update = usePersistCallback((patch: Partial<ExampleTask>) => onUpdate(task.id, patch));

  return (
    <KanbanPreviewPanel
      title={task.title}
      identifier={task.id}
      position={position}
      total={total}
      onClose={onClose}
      onNavigate={onNavigate}
      onOpen={open}
      properties={
        <KanbanExamplePreviewProperties task={task} readOnly={readOnly} onChange={update} />
      }
      actions={
        <>
          <Button size="icon-xs" variant="ghost" disabled aria-label="固定到侧边栏">
            <Pin aria-hidden="true" />
          </Button>
          <DropdownMenu
            align="end"
            items={[
              { id: 'open', label: '打开任务', onSelect: open },
              { id: 'subtask', label: '添加子任务', disabled: readOnly, onSelect: showChildForm },
            ]}
            trigger={
              <Button size="icon-xs" variant="ghost" aria-label="预览操作">
                <Ellipsis aria-hidden="true" />
              </Button>
            }
          />
        </>
      }
    >
      {task.description && <p className="mt-5 text-body whitespace-pre-wrap">{task.description}</p>}
      <section aria-label="子任务" className="mt-16 border-b border-border pb-8">
        {!readOnly && !creatingChild && (
          <Button size="xs" variant="ghost" onClick={showChildForm}>
            <Plus aria-hidden="true" />
            添加子任务
          </Button>
        )}
        {creatingChild && (
          <form className="flex gap-2" onSubmit={addChild}>
            <Input
              aria-label="子任务标题"
              placeholder="子任务标题"
              value={childTitle}
              onChange={(event) => setChildTitle(event.currentTarget.value)}
            />
            <Button type="submit" size="sm" disabled={!childTitle.trim()}>
              添加
            </Button>
            <Button size="sm" variant="ghost" onClick={closeChildForm}>
              取消
            </Button>
          </form>
        )}
        {subtasks.map((child) => (
          <div key={child.id} className="mt-2 flex items-center gap-2 text-caption">
            <Circle className="size-3 text-muted-foreground" aria-hidden="true" />
            <span className="text-muted-foreground">{child.id}</span>
            <span>{child.title}</span>
          </div>
        ))}
      </section>
      <section aria-label="动态" className="mt-7">
        <h3 className="text-body font-medium">动态</h3>
        <p className="mt-4 text-caption text-muted-foreground">
          {1 + (task.comments?.length ?? 0)} 条动态
        </p>
        <div className="mt-3 flex items-center gap-2 text-caption text-muted-foreground">
          <Avatar size="sm" name="本地用户" decorative /> 创建了这个任务
        </div>
        {task.comments?.map((text, index) => (
          <div key={`${index}-${text}`} className="mt-3 flex items-start gap-2 text-caption">
            <Avatar size="sm" name="本地用户" decorative />
            <p className="pt-1 whitespace-pre-wrap">{text}</p>
          </div>
        ))}
      </section>
      {readOnly ? undefined : (
        <form
          onSubmit={submit}
          className="mt-5 flex items-end gap-2 rounded-lg border border-border bg-card p-2"
        >
          <div className="min-w-0 flex-1">
            <Textarea
              variant="plain"
              rows={2}
              placeholder="留下评论…"
              aria-label="留下评论"
              value={comment}
              onChange={(event) => setComment(event.currentTarget.value)}
            />
          </div>
          <Button size="icon-sm" type="submit" disabled={!comment.trim()} aria-label="发送评论">
            <Send aria-hidden="true" />
          </Button>
        </form>
      )}
    </KanbanPreviewPanel>
  );
});
