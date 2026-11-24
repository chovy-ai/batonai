import {
  Checkbox,
  ChoiceList,
  Field,
  Input,
  Select,
  Switch,
  Table,
  TableCell,
  TableHead,
  TableRow,
  Textarea,
} from '@batonai/ui/components';
import type { ReactNode } from 'react';

const taskName = '检查构建结果';
const taskNotes = '检查失败时保留构建日志。';

const textStates: readonly {
  label: string;
  empty?: boolean;
  readOnly?: boolean;
  disabled?: boolean;
}[] = [
  { label: '空值', empty: true },
  { label: '有值' },
  { label: '只读', readOnly: true },
  { label: '禁用', disabled: true },
];

const priorities = [
  { value: 'normal', label: '普通' },
  { value: 'high', label: '高优先级' },
] as const;

const runModes = [
  { value: 'manual', label: '手动' },
  { value: 'automatic', label: '自动' },
] as const;

const choiceStates = [
  { label: '未选', selected: false, disabled: false },
  { label: '已选', selected: true, disabled: false },
  { label: '禁用', selected: true, disabled: true },
] as const;

function TextStates() {
  return (
    <Table aria-label="文本输入状态">
      <thead>
        <TableRow>
          <TableHead width="compact">状态</TableHead>
          <TableHead>单行输入</TableHead>
          <TableHead>多行输入</TableHead>
        </TableRow>
      </thead>
      <tbody>
        {textStates.map(({ label, empty, readOnly, disabled }) => (
          <TableRow key={label}>
            <TableHead scope="row">{label}</TableHead>
            <TableCell>
              <div className="min-w-32">
                <Input
                  aria-label={`${label}的单行输入`}
                  placeholder={empty ? '例如，检查构建结果' : undefined}
                  defaultValue={empty ? undefined : taskName}
                  readOnly={readOnly}
                  disabled={disabled}
                />
              </div>
            </TableCell>
            <TableCell>
              <div className="min-w-36">
                <Textarea
                  aria-label={`${label}的多行输入`}
                  rows={2}
                  placeholder={empty ? '例如，失败时保留日志' : undefined}
                  defaultValue={empty ? undefined : taskNotes}
                  readOnly={readOnly}
                  disabled={disabled}
                />
              </div>
            </TableCell>
          </TableRow>
        ))}
        <TableRow separator={false}>
          <TableHead scope="row">校验失败</TableHead>
          <TableCell>
            <Field label="任务标签" error="标签不能包含斜杠。">
              {(control) => <Input {...control} defaultValue="项目/验收" />}
            </Field>
          </TableCell>
          <TableCell>
            <Field label="失败处理" error="请说明如何保存失败日志。">
              {(control) => <Textarea {...control} rows={2} defaultValue="待补充" />}
            </Field>
          </TableCell>
        </TableRow>
      </tbody>
    </Table>
  );
}

const choiceControls: readonly {
  label: string;
  render: (state: (typeof choiceStates)[number]) => ReactNode;
}[] = [
  {
    label: '下拉选择',
    render: ({ label, selected, disabled }) => (
      <div className="min-w-24">
        <Select
          aria-label={`${label}的优先级`}
          options={priorities}
          defaultValue={selected ? 'normal' : undefined}
          disabled={disabled}
        />
      </div>
    ),
  },
  {
    label: '列表选择',
    render: ({ selected, disabled }) => (
      <ChoiceList
        label="运行方式"
        options={runModes}
        defaultValue={selected ? 'manual' : undefined}
        disabled={disabled}
      />
    ),
  },
  {
    label: '复选框',
    render: ({ label, selected, disabled }) => (
      <Checkbox aria-label={`${label}的复选框`} defaultChecked={selected} disabled={disabled} />
    ),
  },
  {
    label: '开关',
    render: ({ label, selected, disabled }) => (
      <Switch aria-label={`${label}的开关`} defaultChecked={selected} disabled={disabled} />
    ),
  },
];

function ChoiceStates() {
  return (
    <Table aria-label="选择控件状态">
      <thead>
        <TableRow>
          <TableHead width="compact">控件</TableHead>
          {choiceStates.map(({ label }) => (
            <TableHead key={label}>{label}</TableHead>
          ))}
        </TableRow>
      </thead>
      <tbody>
        {choiceControls.map(({ label, render }, index) => (
          <TableRow key={label} separator={index < choiceControls.length - 1}>
            <TableHead scope="row">{label}</TableHead>
            {choiceStates.map((state) => (
              <TableCell key={state.label}>{render(state)}</TableCell>
            ))}
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}

export function FormControlStates() {
  return (
    <div className="grid min-w-0 gap-3 border-y border-divider">
      <TextStates />
      <div className="min-w-0 border-t border-divider">
        <ChoiceStates />
      </div>
    </div>
  );
}
