import { Button, Checkbox, Field, RadioGroup, Switch } from '@batonai/ui/components';
import { useId, useRef, useState } from 'react';
import { TaskFormExample } from './task-form-example';

const checks = ['类型检查', '单元测试', '构建产物'] as const;
type Check = (typeof checks)[number];

function BatchChecks() {
  const headingId = useId();
  const errorId = useId();
  const selectAll = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState<readonly Check[]>(['类型检查']);
  const [invalid, setInvalid] = useState(false);
  const [result, setResult] = useState('');
  const allChecked = selected.length === checks.length;
  const checked = allChecked || (selected.length ? 'indeterminate' : false);

  function changeSelection(next: readonly Check[]) {
    setSelected(next);
    setInvalid(false);
    setResult('');
  }

  return (
    <form
      aria-labelledby={headingId}
      className="grid min-w-0 content-start gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        setInvalid(selected.length === 0);
        if (selected.length) {
          setResult(`已启动 ${selected.length} 项检查`);
        } else {
          selectAll.current?.focus();
        }
      }}
    >
      <h3 id={headingId} className="text-label font-semibold">
        批量检查
      </h3>
      <Field label="全选检查" layout="inline">
        {(control) => (
          <Checkbox
            {...control}
            ref={selectAll}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? errorId : undefined}
            checked={checked}
            onCheckedChange={(next) => changeSelection(next === true ? checks : [])}
          />
        )}
      </Field>
      <div className="grid gap-2 border-t border-border pt-2">
        {checks.map((check) => (
          <Field key={check} label={check} layout="inline">
            {(control) => (
              <Checkbox
                {...control}
                checked={selected.includes(check)}
                onCheckedChange={(next) =>
                  changeSelection(
                    next === true
                      ? [...selected, check]
                      : selected.filter((item) => item !== check),
                  )
                }
              />
            )}
          </Field>
        ))}
      </div>
      {invalid && (
        <p id={errorId} className="text-caption text-destructive">
          至少选择一项检查。
        </p>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <p role="status" className="text-caption text-muted-foreground">
          {result}
        </p>
        <Button type="submit">运行检查</Button>
      </div>
    </form>
  );
}

const notificationOptions = [
  { value: 'failure', label: '仅失败时' },
  { value: 'all', label: '每次运行' },
  { value: 'digest', label: '每日汇总', disabled: true },
] as const;

function NotificationSettings() {
  const [enabled, setEnabled] = useState(true);

  return (
    <section className="grid min-w-0 content-start gap-3">
      <h3 className="text-label font-semibold">通知设置</h3>
      <Field layout="inline" label="运行通知">
        {(control) => <Switch {...control} checked={enabled} onCheckedChange={setEnabled} />}
      </Field>
      <RadioGroup
        label="通知规则"
        options={notificationOptions}
        defaultValue="failure"
        orientation="horizontal"
        disabled={!enabled}
      />
    </section>
  );
}

export function FormScenarios() {
  return (
    <div className="grid gap-x-8 gap-y-6 @min-[40rem]:grid-cols-2 @min-[59rem]:grid-cols-3">
      <TaskFormExample />
      <BatchChecks />
      <NotificationSettings />
    </div>
  );
}
