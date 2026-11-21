import { usePersistCallback } from '@batonai/ui';
import { Badge, Button, Input, Tooltip } from '@batonai/ui/components';
import { Paperclip, SmilePlus, X } from '@batonai/ui/icons';
import { type ChangeEvent, memo, useRef } from 'react';
import type { ExampleTask } from './kanban-example-data';

interface KanbanExampleDetailDocumentToolsProps {
  task: ExampleTask;
  readOnly: boolean;
  onChange: (patch: Partial<ExampleTask>) => void;
}

const emptyAttachments: readonly string[] = [];

export const KanbanExampleDetailDocumentTools = memo(function KanbanExampleDetailDocumentTools({
  task,
  readOnly,
  onChange,
}: KanbanExampleDetailDocumentToolsProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const names = task.attachmentNames ?? emptyAttachments;
  const attach = usePersistCallback(() => fileInput.current?.click());
  const react = usePersistCallback(() => onChange({ reacted: !task.reacted }));
  const choose = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(event.currentTarget.files ?? [], ({ name }) => name);
    if (chosen.length) {
      onChange({ attachmentNames: [...new Set([...names, ...chosen])] });
    }
    event.currentTarget.value = '';
  });

  if (readOnly && names.length === 0 && !task.reacted) {
    return null;
  }

  return (
    <div data-slot="kanban-document-tools" className="flex flex-wrap items-center gap-1.5">
      {!readOnly && (
        <>
          <Tooltip content={task.reacted ? '取消表态' : '表态'}>
            <Button
              size="icon-xs"
              variant={task.reacted ? 'selected' : 'ghost'}
              aria-label="表态"
              aria-pressed={task.reacted ?? false}
              onClick={react}
            >
              <SmilePlus aria-hidden="true" />
            </Button>
          </Tooltip>
          <Tooltip content="添加附件">
            <Button size="icon-xs" variant="ghost" aria-label="添加附件" onClick={attach}>
              <Paperclip aria-hidden="true" />
            </Button>
          </Tooltip>
          <Input
            ref={fileInput}
            type="file"
            aria-label="选择任务附件"
            multiple
            hidden
            onChange={choose}
          />
        </>
      )}
      {task.reacted && <Badge variant="secondary">1 次表态</Badge>}
      {names.map((name) => (
        <div
          key={name}
          className="flex min-w-0 items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-caption"
        >
          <Paperclip size={12} aria-hidden="true" />
          <span className="truncate">{name}</span>
          {!readOnly && (
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={`移除附件 ${name}`}
              onClick={() => onChange({ attachmentNames: names.filter((entry) => entry !== name) })}
            >
              <X aria-hidden="true" />
            </Button>
          )}
        </div>
      ))}
    </div>
  );
});
