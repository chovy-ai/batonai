import {
  DatePicker,
  type DateRange,
  DateRangePicker,
  Field,
  Table,
  TableCell,
  TableHead,
  TableRow,
  TimePicker,
} from '@batonai/ui/components';
import { useId, useState } from 'react';

interface PickerExample {
  label: string;
  filled?: boolean;
  clearable?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  customPlaceholder?: boolean;
}

const examples: readonly PickerExample[] = [
  { label: '默认空值' },
  { label: '自定义占位', customPlaceholder: true },
  { label: '已选，可清除', filled: true, clearable: true },
  { label: '已选，不可清除', filled: true },
  { label: '禁用（空值）', disabled: true },
  { label: '禁用（有值）', filled: true, disabled: true },
  { label: '必填错误', invalid: true },
];

interface PickerValues {
  defaultMonth: Date;
  defaultDate: Date;
  defaultTime: string;
}

function PickerStateRow({
  example,
  defaultMonth,
  defaultDate,
  defaultTime,
}: PickerValues & { example: PickerExample }) {
  const stateId = useId();
  const { label, filled, clearable, disabled, invalid, customPlaceholder } = example;
  const [date, setDate] = useState(filled ? defaultDate : undefined);
  const [time, setTime] = useState(filled ? defaultTime : undefined);
  const [range, setRange] = useState<DateRange | undefined>(
    filled
      ? {
          from: new Date(defaultDate.getFullYear(), defaultDate.getMonth(), 18),
          to: new Date(defaultDate.getFullYear(), defaultDate.getMonth(), 20),
        }
      : undefined,
  );
  const dateProps = {
    label: '选择日期',
    value: date,
    onValueChange: setDate,
    defaultMonth,
    clearable,
    disabled,
    placeholder: customPlaceholder ? '选择截止日期' : undefined,
  };
  const timeProps = {
    label: '选择时间',
    value: time,
    onValueChange: setTime,
    clearable,
    disabled,
    placeholder: customPlaceholder ? '设置提醒时间' : undefined,
  };
  const rangeProps = {
    label: '选择日期范围',
    value: range,
    onValueChange: setRange,
    defaultMonth,
    now: defaultMonth,
    clearable: Boolean(clearable),
    disabled,
    placeholder: customPlaceholder ? '选择统计区间' : undefined,
  };

  return (
    <TableRow>
      <TableHead id={stateId} scope="row">
        {label}
      </TableHead>
      <TableCell>
        {invalid ? (
          <Field label="截止日期" error={date ? undefined : '请选择截止日期。'}>
            {(control) => <DatePicker {...dateProps} {...control} />}
          </Field>
        ) : (
          <DatePicker {...dateProps} aria-describedby={stateId} />
        )}
      </TableCell>
      <TableCell>
        {invalid ? (
          <Field label="提醒时间" error={time ? undefined : '请选择提醒时间。'}>
            {(control) => <TimePicker {...timeProps} {...control} />}
          </Field>
        ) : (
          <TimePicker {...timeProps} aria-describedby={stateId} />
        )}
      </TableCell>
      <TableCell>
        {invalid ? (
          <Field label="统计区间" error={range?.from ? undefined : '请选择日期范围。'}>
            {(control) => <DateRangePicker {...rangeProps} {...control} />}
          </Field>
        ) : (
          <DateRangePicker {...rangeProps} aria-describedby={stateId} />
        )}
      </TableCell>
    </TableRow>
  );
}

export function DateAndTimeMatrix(values: PickerValues) {
  return (
    <Table aria-label="日期与时间选择器状态">
      <thead>
        <TableRow>
          <TableHead>状态</TableHead>
          <TableHead>日期选择器</TableHead>
          <TableHead>时间选择器</TableHead>
          <TableHead>日期范围选择器</TableHead>
        </TableRow>
      </thead>
      <tbody>
        {examples.map((example) => (
          <PickerStateRow key={example.label} example={example} {...values} />
        ))}
      </tbody>
    </Table>
  );
}
