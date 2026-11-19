import { Input, Select, Table, TableCell, TableHead, TableRow } from '@batonai/ui/components';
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

export function FormControlSizes() {
  const { values } = usePreviewTokens(sizeTokens);

  return (
    <Table aria-label="输入与选择控件尺寸">
      <thead>
        <TableRow>
          <TableHead>尺寸</TableHead>
          <TableHead>单行输入</TableHead>
          <TableHead>下拉选择</TableHead>
        </TableRow>
      </thead>
      <tbody>
        {sizes.map(({ size, label, token }) => (
          <TableRow key={size}>
            <TableHead scope="row">
              <span className="block text-foreground">{label}</span>
              <code className="text-caption">{values[token]?.replace(/px$/, ' px')}</code>
            </TableHead>
            <TableCell>
              <div className="min-w-32">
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
          </TableRow>
        ))}
      </tbody>
    </Table>
  );
}
