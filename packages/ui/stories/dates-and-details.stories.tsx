import {
  Badge,
  Button,
  Calendar,
  CodeBlock,
  DatePicker,
  Field,
  Progress,
  RadioGroup,
  Switch,
  Tabs,
} from '@batonai/ui/components';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ComponentWorkbench, WorkbenchMatrix } from './component-workbench';

const meta = { title: 'Components/Dates and Details', tags: ['catalog'] } satisfies Meta;
export default meta;

const today = new Date(2026, 10, 19);
const defaultDeadline = new Date(2026, 10, 24);
const unavailable = { before: today };
const schedules = [
  { value: 'once', label: '执行一次' },
  { value: 'repeat', label: '重复执行' },
  { value: 'manual', label: '手动运行', disabled: true },
];
const sampleLog = [
  '[12:01:04] 开始校验工作区',
  '[12:01:05] 已定位任务和关联工作区',
  '[12:01:09] 构建校验完成',
].join('\n');

function RunScenario() {
  const [progress, setProgress] = useState<number | null>(0);
  const [cadence, setCadence] = useState('once');
  const [tab, setTab] = useState('run');
  const advance = () => setProgress((value) => Math.min(100, (value ?? 0) + 25));
  const tabs = [
    {
      value: 'run',
      label: '运行概览',
      content: (
        <div className="grid gap-3">
          <Progress label="检查构建进度" value={progress} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={advance} disabled={progress === 100}>
              推进一步
            </Button>
            <Button size="sm" variant="outline" onClick={() => setProgress(null)}>
              预估中
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setProgress(0)}>
              重置进度
            </Button>
          </div>
        </div>
      ),
    },
    {
      value: 'logs',
      label: '运行日志',
      content: <CodeBlock title="构建日志" language="text" code={sampleLog} />,
    },
    { value: 'artifacts', label: '产物', content: null, disabled: true },
  ];

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <RadioGroup
          label="运行方式"
          orientation="horizontal"
          options={schedules}
          value={cadence}
          onValueChange={setCadence}
        />
        <Badge variant={progress === 100 ? 'success' : 'secondary'}>
          {progress === 100 ? '已完成' : progress === 0 ? '待运行' : '运行中'}
        </Badge>
      </div>
      <Tabs label="运行视图" value={tab} onValueChange={setTab} items={tabs} />
    </div>
  );
}

function DatesAndDetailsWorkbench() {
  const [deadline, setDeadline] = useState<Date | undefined>(defaultDeadline);
  const [disabled, setDisabled] = useState(false);
  const [restrict, setRestrict] = useState(true);
  const [revision, setRevision] = useState(0);
  const reset = () => {
    setDeadline(defaultDeadline);
    setDisabled(false);
    setRestrict(true);
    setRevision((value) => value + 1);
  };

  return (
    <ComponentWorkbench
      title="日期与运行详情"
      description="为任务设置截止日期，在运行详情里对照进度、日志与输入状态。"
      source="Calendar · DatePicker · Progress · Tabs · RadioGroup · CodeBlock"
      status={deadline ? `截止日期 · ${deadline.toLocaleDateString('zh-CN')}` : '未设置截止日期'}
      onReset={reset}
      preview={
        <Field label="截止日期" optional>
          {(control) => (
            <DatePicker
              {...control}
              label="选择截止日期"
              value={deadline}
              onValueChange={setDeadline}
              defaultMonth={today}
              disabled={disabled}
              disabledDates={restrict ? unavailable : undefined}
              clearable
            />
          )}
        </Field>
      }
      inspector={
        <>
          <Field label="禁用选择器" layout="inline">
            {(control) => <Switch {...control} checked={disabled} onCheckedChange={setDisabled} />}
          </Field>
          <Field label="禁用 11 月 19 日前的日期" layout="inline">
            {(control) => <Switch {...control} checked={restrict} onCheckedChange={setRestrict} />}
          </Field>
        </>
      }
      matrix={
        <WorkbenchMatrix
          examples={[
            {
              label: '日历范围',
              sample: (
                <Calendar
                  mode="range"
                  defaultMonth={today}
                  today={today}
                  selected={{ from: today, to: defaultDeadline }}
                  showOutsideDays={false}
                />
              ),
            },
            {
              label: '进度状态',
              sample: (
                <div className="grid gap-3">
                  <Progress label="生成中" value={null} />
                  <Progress label="上传中" value={42} />
                  <Progress label="已完成" value={100} />
                </div>
              ),
            },
            {
              label: '禁用单选',
              sample: (
                <RadioGroup label="运行方式" options={schedules} defaultValue="once" disabled />
              ),
            },
          ]}
        />
      }
      scenario={<RunScenario key={revision} />}
      specification="Calendar 支持单日和范围选择。DatePicker 组合 Popover 与 Calendar，日期值由调用方持有。Progress 缺少数值时表示不确定进度，CodeBlock 提供原文复制和结果提示。"
      code={`<DatePicker
  label="选择截止日期"
  value={deadline}
  onValueChange={setDeadline}
  disabledDates={{ before: today }}
  clearable
/>`}
    />
  );
}

export const Workbench: StoryObj<typeof meta> = { render: () => <DatesAndDetailsWorkbench /> };
