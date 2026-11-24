import {
  Combobox,
  DatePicker,
  Input,
  Select,
  Table,
  TableCell,
  TableHead,
  TableRow,
  TimePicker,
} from '@batonai/ui/components';
import { useId, useState } from 'react';
import { usePreviewTokens } from './preview-tokens';

const sizes = [
  { size: 'sm', label: 'S', token: '--baton-control-height-sm' },
  { size: 'default', label: 'M', token: '--baton-control-height-md' },
  { size: 'lg', label: 'L', token: '--baton-control-height-lg' },
] as const;
const sizeTokens = sizes.map(({ token }) => token);
const categories = [
  { value: 'development', label: '开发' },
  { value: 'maintenance', label: '维护' },
] as const;
const assignees = [
  { value: 'lin', label: '林晓' },
  { value: 'chen', label: '陈扬' },
] as const;
const initialDate = new Date(2026, 10, 19);

function SizeRow({
  size,
  label,
  tokenValue,
  separator,
}: {
  size: (typeof sizes)[number]['size'];
  label: string;
  tokenValue?: string;
  separator: boolean;
}) {
  const sizeId = useId();
  const [assignee, setAssignee] = useState('lin');
  const [date, setDate] = useState<Date | undefined>(initialDate);
  const [time, setTime] = useState<string | undefined>('14:30');

  return (
    <TableRow separator={separator}>
      <TableHead id={sizeId} scope="row">
        <span className="block text-foreground">{label}</span>
        <code className="text-caption tabular-nums">{tokenValue?.replace(/px$/, ' px')}</code>
      </TableHead>
      <TableCell>
        <div className="min-w-28">
          <Input aria-label={`${label} 尺寸的任务名称`} size={size} defaultValue="检查构建" />
        </div>
      </TableCell>
      <TableCell>
        <div className="min-w-24">
          <Select
            aria-label={`${label} 尺寸的分类`}
            size={size}
            options={categories}
            defaultValue="development"
          />
        </div>
      </TableCell>
      <TableCell>
        <div className="min-w-28">
          <Combobox
            label="选择负责人"
            aria-describedby={sizeId}
            size={size}
            options={assignees}
            value={assignee}
            onValueChange={setAssignee}
          />
        </div>
      </TableCell>
      <TableCell>
        <div className="min-w-36">
          <DatePicker
            label="选择日期"
            aria-describedby={sizeId}
            size={size}
            value={date}
            onValueChange={setDate}
          />
        </div>
      </TableCell>
      <TableCell>
        <div className="min-w-24">
          <TimePicker
            label="选择时间"
            aria-describedby={sizeId}
            size={size}
            value={time}
            onValueChange={setTime}
          />
        </div>
      </TableCell>
    </TableRow>
  );
}

export function FormControlSizes() {
  const { values } = usePreviewTokens(sizeTokens);

  return (
    <Table aria-label="输入与选择控件尺寸">
      <thead>
        <TableRow>
          <TableHead width="compact">尺寸</TableHead>
          <TableHead>单行输入</TableHead>
          <TableHead>下拉选择</TableHead>
          <TableHead>可搜索选择</TableHead>
          <TableHead>日期选择</TableHead>
          <TableHead>时间选择</TableHead>
        </TableRow>
      </thead>
      <tbody>
        {sizes.map(({ size, label, token }, index) => (
          <SizeRow
            key={size}
            size={size}
            label={label}
            tokenValue={values[token]}
            separator={index < sizes.length - 1}
          />
        ))}
      </tbody>
    </Table>
  );
}
