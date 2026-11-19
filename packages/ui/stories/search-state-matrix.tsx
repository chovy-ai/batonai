import {
  Combobox,
  type CommandOption,
  Field,
  Table,
  TableCell,
  TableHead,
  TableRow,
} from '@batonai/ui/components';
import { useState } from 'react';

const people: readonly CommandOption[] = [
  {
    value: 'lin',
    label: '林晓',
    description: '产品工程',
    group: '工作区成员',
    keywords: ['lin xiao', 'chan pin'],
  },
  {
    value: 'chen',
    label: '陈扬',
    description: '运行平台',
    group: '工作区成员',
    keywords: ['chen yang', 'yun xing'],
  },
  {
    value: 'archived',
    label: '吴明',
    description: '已退出工作区',
    group: '工作区成员',
    disabled: true,
  },
  { value: 'unassigned', label: '未分配', group: '分配', keywords: ['none'] },
];

function AssigneeExample({
  label,
  initialValue,
  disabled,
  required,
}: {
  label: string;
  initialValue?: string;
  disabled?: boolean;
  required?: boolean;
}) {
  const [value, setValue] = useState(initialValue);
  const props = {
    label: '搜索负责人',
    searchPlaceholder: '输入姓名或拼音…',
    emptyText: '没有匹配的成员',
    options: people,
    value,
    onValueChange: setValue,
    disabled,
  };

  return required ? (
    <Field label="负责人" error={value ? undefined : '请选择负责人。'}>
      {(control) => <Combobox {...props} {...control} />}
    </Field>
  ) : (
    <Combobox {...props} aria-label={label} />
  );
}

export function SearchStateMatrix() {
  return (
    <Table aria-label="负责人选择器状态">
      <thead>
        <TableRow>
          <TableHead>选择器</TableHead>
          <TableHead>未选择</TableHead>
          <TableHead>已选择</TableHead>
          <TableHead>必填校验</TableHead>
          <TableHead>禁用</TableHead>
        </TableRow>
      </thead>
      <tbody>
        <TableRow>
          <TableHead scope="row">负责人</TableHead>
          <TableCell>
            <AssigneeExample label="选择负责人" />
          </TableCell>
          <TableCell>
            <AssigneeExample label="更改负责人" initialValue="lin" />
          </TableCell>
          <TableCell>
            <div className="min-w-24">
              <AssigneeExample label="负责人" required />
            </div>
          </TableCell>
          <TableCell>
            <AssigneeExample label="负责人选择已禁用" initialValue="chen" disabled />
          </TableCell>
        </TableRow>
      </tbody>
    </Table>
  );
}
