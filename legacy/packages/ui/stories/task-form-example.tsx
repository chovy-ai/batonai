import { formatShortcut } from '@batonai/ui';
import { Button, Field, Input, Kbd, Select, Textarea } from '@batonai/ui/components';
import { useId, useRef, useState } from 'react';

const locations = [
  { value: 'local', label: '本地工作区' },
  { value: 'sandbox', label: '隔离环境' },
  { value: 'cloud', label: '云端工作区', disabled: true },
] as const;

export function TaskFormExample() {
  const headingId = useId();
  const shortcutId = useId();
  const nameInput = useRef<HTMLInputElement>(null);
  const [location, setLocation] = useState('');
  const [errors, setErrors] = useState({ name: false, location: false });
  const [result, setResult] = useState('');

  return (
    <form
      aria-labelledby={headingId}
      noValidate
      className="grid min-w-0 content-start gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const name = nameInput.current?.value.trim() ?? '';
        setErrors({ name: !name, location: !location });

        if (!name || !location) {
          setResult('');
          if (!name) {
            nameInput.current?.focus();
          } else {
            event.currentTarget.querySelector<HTMLElement>('[role=combobox]')?.focus();
          }
          return;
        }
        setResult(`已创建任务「${name}」`);
      }}
    >
      <h3 id={headingId} className="text-body font-medium">
        创建任务
      </h3>
      <div className="grid min-w-0 items-start gap-3 @lg:grid-cols-2">
        <Field label="任务名称" error={errors.name ? '请输入任务名称。' : undefined}>
          {(control) => (
            <Input
              {...control}
              ref={nameInput}
              required
              placeholder="例如，检查构建结果"
              onChange={(event) => {
                if (errors.name && event.currentTarget.value.trim()) {
                  setErrors((current) => ({ ...current, name: false }));
                }
              }}
            />
          )}
        </Field>
        <Field label="执行位置" error={errors.location ? '请选择执行位置。' : undefined}>
          {(control) => (
            <Select
              {...control}
              options={locations}
              required
              value={location}
              onValueChange={(value) => {
                setLocation(value);
                setErrors((current) => ({ ...current, location: false }));
              }}
            />
          )}
        </Field>
      </div>
      <Field label="说明" optional>
        {(control) => (
          <Textarea
            {...control}
            aria-describedby={shortcutId}
            rows={2}
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                (event.metaKey || event.ctrlKey) &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
        )}
      </Field>
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-2 border-t border-divider pt-2">
        <p id={shortcutId} className="mr-auto text-caption text-muted-foreground">
          按 <Kbd>{formatShortcut(['Mod', 'Enter'])}</Kbd> 提交
        </p>
        <Button type="submit">创建任务</Button>
      </div>
      <p
        role="status"
        className={result ? 'text-caption wrap-break-word text-muted-foreground' : 'sr-only'}
      >
        {result}
      </p>
    </form>
  );
}
