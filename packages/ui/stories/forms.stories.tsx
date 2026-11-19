import {
  Button,
  Checkbox,
  Field,
  Input,
  Label,
  Select,
  Separator,
  Switch,
  Textarea,
} from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useId, useState } from 'react';
import { ComponentWorkbench, WorkbenchMatrix } from './component-workbench';

const meta = { title: 'Components/Forms', tags: ['catalog'] } satisfies Meta;
export default meta;

const priorities = [
  { value: 'normal', label: '普通' },
  { value: 'high', label: '高优先级' },
  { value: 'critical', label: '紧急', disabled: true },
] as const;
const sizes = [
  { value: 'sm', label: '紧凑' },
  { value: 'default', label: '标准' },
  { value: 'lg', label: '宽松' },
] as const;

function FormScenario() {
  const [name, setName] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState('');
  const error = submitted && !name.trim() ? '请输入任务名称' : undefined;

  return (
    <form
      className="mx-auto grid max-w-md gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
        if (name.trim()) {
          setResult(`已创建任务「${name.trim()}」`);
        } else {
          setResult('');
          event.currentTarget.querySelector('input')?.focus();
        }
      }}
    >
      <Field label="任务名称" error={error}>
        {(control) => (
          <Input
            {...control}
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
            placeholder="例如，检查构建结果"
          />
        )}
      </Field>
      <Field label="说明" optional>
        {(control) => <Textarea {...control} rows={2} />}
      </Field>
      <Field label="优先级">
        {(control) => <Select {...control} options={priorities} defaultValue="normal" />}
      </Field>
      <Separator />
      <Field layout="inline" label="完成后通知我" description="收到任务运行结果时显示通知">
        {(control) => <Switch {...control} name="notify" defaultChecked />}
      </Field>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <span role="status" className="text-label text-muted-foreground">
          {result}
        </span>
        <Button type="submit">创建任务</Button>
      </div>
    </form>
  );
}

function FormsWorkbench() {
  const [priority, setPriority] = useState('normal');
  const [size, setSize] = useState<(typeof sizes)[number]['value']>('default');
  const [disabled, setDisabled] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const id = useId();
  const reset = () => {
    setPriority('normal');
    setSize('default');
    setDisabled(false);
    setInvalid(false);
  };

  return (
    <ComponentWorkbench
      title="表单控件"
      description="配置任务属性和个人偏好，查看字段、选项与开关在各状态下的表现。"
      source="Field · Select · Checkbox · Switch · Label"
      status={`选中 ${priorities.find((option) => option.value === priority)?.label ?? '—'} · ${disabled ? '禁用' : invalid ? '校验失败' : '可编辑'}`}
      onReset={reset}
      preview={
        <div className="max-w-sm">
          <Field
            label="优先级"
            description="选择任务在队列中的优先级"
            error={invalid ? '当前工作区限制了该优先级' : undefined}
          >
            {(control) => (
              <Select
                {...control}
                options={priorities}
                value={priority}
                size={size}
                onValueChange={setPriority}
                disabled={disabled}
              />
            )}
          </Field>
        </div>
      }
      inspector={
        <>
          <Field label="尺寸">
            {(control) => (
              <Select
                {...control}
                options={sizes}
                value={size}
                onValueChange={(value) =>
                  setSize(sizes.find((item) => item.value === value)?.value ?? 'default')
                }
              />
            )}
          </Field>
          <Field layout="inline" label="禁用">
            {(control) => <Switch {...control} checked={disabled} onCheckedChange={setDisabled} />}
          </Field>
          <Field layout="inline" label="显示校验错误">
            {(control) => <Switch {...control} checked={invalid} onCheckedChange={setInvalid} />}
          </Field>
        </>
      }
      matrix={
        <WorkbenchMatrix
          examples={[
            ...sizes.map(({ value, label }) => ({
              label,
              sample: (
                <Select
                  aria-label={label}
                  size={value}
                  options={priorities}
                  defaultValue="normal"
                />
              ),
            })),
            {
              label: '校验失败',
              sample: (
                <Field label="优先级" error="请选择一项">
                  {(control) => <Select {...control} options={priorities} />}
                </Field>
              ),
            },
            {
              label: '部分选中',
              sample: (
                <div className="flex items-center gap-2">
                  <Checkbox id={id} defaultChecked="indeterminate" />
                  <Label htmlFor={id}>选择任务</Label>
                </div>
              ),
            },
            {
              label: '禁用',
              sample: (
                <div className="flex items-center gap-3">
                  <Checkbox aria-label="选择任务（禁用）" disabled defaultChecked />
                  <Switch aria-label="任务通知（禁用）" disabled defaultChecked />
                </div>
              ),
            },
          ]}
        />
      }
      scenario={<FormScenario />}
      specification="Field 将标签、说明和错误与控件关联。Select 使用共享的三档控件高度，选项支持方向键、回车和 Esc。Checkbox 支持部分选中，Switch 适用于立即生效的设置。"
      code={`<Field label="优先级" error={error}>
  {(control) => (
    <Select {...control} options={priorities} value={priority} onValueChange={setPriority} />
  )}
</Field>`}
    />
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <FormsWorkbench /> };
