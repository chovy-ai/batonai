import { usePersistCallback } from '@batonai/ui';
import { Button, MarkdownEditor, Textarea, UnsavedBar } from '@batonai/ui/components';
import { Save } from '@batonai/ui/icons';
import { memo, useState } from 'react';
import { instructions, skill } from './sample-documents';

export const DocumentExample = memo(function DocumentExample({
  variant,
}: {
  variant: 'markdown' | 'unsaved' | 'file';
}) {
  const [value, setValue] = useState(variant === 'file' ? skill : instructions);
  const [saved, setSaved] = useState(instructions);
  const [count, setCount] = useState(1);
  const save = usePersistCallback(() => setSaved(value));
  const clear = usePersistCallback(() => setCount(0));
  if (variant === 'file') {
    return <MarkdownEditor variant="file" label="SKILL.md" value={value} onChange={setValue} />;
  }
  if (variant === 'markdown') {
    const dirty = value !== saved;
    return (
      <div className="baton-scrollbar h-77 overflow-auto">
        <MarkdownEditor
          label="指令"
          value={value}
          onChange={setValue}
          actions={
            <Button
              variant={dirty ? 'default' : 'outline'}
              size="sm"
              disabled={!dirty}
              onClick={save}
            >
              <Save aria-hidden="true" />
              保存
            </Button>
          }
        />
      </div>
    );
  }
  return (
    <section aria-label="SKILL.md" className="flex h-170 flex-col bg-card">
      <header className="flex h-10 items-center justify-between border-b border-border px-4 text-caption text-muted-foreground">
        <code>SKILL.md</code>
        <span className="rounded-lg bg-muted p-1">预览　编辑</span>
      </header>
      <div className="flex-1 px-4 py-3">
        <Textarea aria-label="SKILL.md" variant="markdown" defaultValue={skill} />
      </div>
      <div className="pb-6">
        <UnsavedBar count={count} onDiscard={clear} onSave={clear} />
      </div>
    </section>
  );
});
