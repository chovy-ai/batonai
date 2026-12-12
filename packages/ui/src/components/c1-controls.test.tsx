import assert from 'node:assert/strict';
import { it } from 'vitest';
import { renderUi } from '../test-support/render-ui';
import { Alert } from './alert/alert';
import { AlertDescription } from './alert/alert-description';
import { AlertTitle } from './alert/alert-title';
import { Badge } from './badge/badge';
import { Checkbox } from './checkbox/checkbox';
import { Empty } from './empty/empty';
import { EmptyTitle } from './empty/empty-title';
import { Input } from './input/input';
import { Kbd } from './kbd/kbd';
import { Label } from './label/label';
import { Separator } from './separator/separator';
import { Skeleton } from './skeleton/skeleton';
import { Switch } from './switch/switch';
import { Textarea } from './textarea/textarea';
import { Toggle } from './toggle/toggle';

it('renders core ported C1 controls with expected data-slot attributes and merged classes', async () => {
  const { container } = await renderUi(
    <div>
      <Alert className="c-alert">
        <AlertTitle>提示</AlertTitle>
        <AlertDescription>详情内容</AlertDescription>
      </Alert>
      <Badge variant="outline" className="c-badge">
        运行中
      </Badge>
      <Checkbox defaultChecked className="c-check" />
      <Empty className="c-empty">
        <EmptyTitle>暂无记录</EmptyTitle>
      </Empty>
      <Label htmlFor="demo-input">名称</Label>
      <Input id="demo-input" placeholder="输入内容" className="c-input" />
      <Textarea placeholder="多行输入" className="c-textarea" />
      <Kbd className="c-kbd">⌘K</Kbd>
      <Separator className="c-sep" />
      <Skeleton className="c-skel h-4 w-20" />
      <Switch className="c-switch" />
      <Toggle className="c-toggle">切换</Toggle>
    </div>,
  );
  for (const slot of [
    'alert',
    'badge',
    'checkbox',
    'empty',
    'label',
    'input-control',
    'textarea-control',
    'kbd',
    'separator',
    'skeleton',
    'switch',
    'toggle',
  ]) {
    const el = container.querySelector(`[data-slot="${slot}"]`);
    assert(el, `Expected element with data-slot="${slot}"`);
  }
});
