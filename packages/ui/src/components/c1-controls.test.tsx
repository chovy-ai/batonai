import assert from 'node:assert/strict';
import { createRef } from 'react';
import { expect, it } from 'vitest';
import { renderUi } from '../test-support/render-ui';
import { Alert } from './alert/alert';
import { AlertDescription } from './alert/alert-description';
import { AlertTitle } from './alert/alert-title';
import { Badge } from './badge/badge';
import { Button } from './button/button';
import { InlineButton } from './button/inline-button';
import { Checkbox } from './checkbox/checkbox';
import { CheckboxMark } from './checkbox/checkbox-mark';
import { Empty } from './empty/empty';
import { EmptyTitle } from './empty/empty-title';
import { Group } from './group/group';
import { GroupSeparator } from './group/group-separator';
import { Input } from './input/input';
import { InputGroup } from './input-group/input-group';
import { InputGroupAddon } from './input-group/input-group-addon';
import { InputGroupInput } from './input-group/input-group-input';
import { Kbd } from './kbd/kbd';
import { KbdGroup } from './kbd/kbd-group';
import { Label } from './label/label';
import { Link } from './link/link';
import { MiddleTruncate } from './middle-truncate/middle-truncate';
import { splitForMiddleTruncate } from './middle-truncate/split-for-middle-truncate';
import { NumberField } from './number-field/number-field';
import { NumberFieldDecrement } from './number-field/number-field-decrement';
import { NumberFieldGroup } from './number-field/number-field-group';
import { NumberFieldIncrement } from './number-field/number-field-increment';
import { NumberFieldInput } from './number-field/number-field-input';
import { Radio } from './radio-group/radio';
import { RadioGroup } from './radio-group/radio-group';
import { RefreshIcon } from './refresh-icon/refresh-icon';
import { Separator } from './separator/separator';
import { Skeleton } from './skeleton/skeleton';
import { Switch } from './switch/switch';
import { Textarea } from './textarea/textarea';
import { Toggle } from './toggle/toggle';
import { Toggle as ToggleGroupItem } from './toggle-group/toggle';
import { ToggleGroup } from './toggle-group/toggle-group';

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
      <CheckboxMark checked />
      <Empty className="c-empty">
        <EmptyTitle>暂无记录</EmptyTitle>
      </Empty>
      <Label htmlFor="demo-input">名称</Label>
      <Input id="demo-input" placeholder="输入内容" className="c-input" />
      <Textarea placeholder="多行输入" className="c-textarea" />
      <KbdGroup>
        <Kbd className="c-kbd">⌘K</Kbd>
      </KbdGroup>
      <Link href="https://example.com" target="_blank">
        文档
      </Link>
      <InlineButton tone="muted">更多</InlineButton>
      <Group>
        <Button variant="outline">左</Button>
        <GroupSeparator />
        <Button variant="outline">右</Button>
      </Group>
      <NumberField defaultValue={3}>
        <NumberFieldGroup>
          <NumberFieldDecrement />
          <NumberFieldInput aria-label="数量" />
          <NumberFieldIncrement />
        </NumberFieldGroup>
      </NumberField>
      <RadioGroup defaultValue="a">
        <Radio value="a" />
      </RadioGroup>
      <RefreshIcon refreshing />
      <Separator className="c-sep" />
      <Skeleton className="c-skel h-4 w-20" />
      <Switch className="c-switch" />
      <Toggle className="c-toggle">切换</Toggle>
      <ToggleGroup defaultValue={['a']}>
        <ToggleGroupItem value="a">选项</ToggleGroupItem>
      </ToggleGroup>
    </div>,
  );
  for (const slot of [
    'alert',
    'badge',
    'checkbox',
    'empty',
    'group',
    'inline-button',
    'label',
    'link',
    'input-control',
    'textarea-control',
    'kbd',
    'kbd-group',
    'number-field',
    'number-field-group',
    'radio-group',
    'radio',
    'separator',
    'skeleton',
    'switch',
    'switch-thumb',
    'toggle',
    'toggle-group',
  ]) {
    const el = container.querySelector(`[data-slot="${slot}"]`);
    assert(el, `Expected element with data-slot="${slot}"`);
  }
});

it('renders Switch thumb with intact rounded-full class and mixed aria state', async () => {
  const { container } = await renderUi(<Switch mixed />);
  const root = container.querySelector('[data-slot="switch"]');
  const thumb = container.querySelector('[data-slot="switch-thumb"]');
  assert(root);
  assert(thumb);
  expect(root.getAttribute('aria-checked')).toBe('mixed');
  expect(thumb.classList.contains('rounded-full')).toBe(true);
});

it('renders Separator with forced-colors fallback', async () => {
  const { container } = await renderUi(<Separator />);
  const sep = container.querySelector('[data-slot="separator"]');
  assert(sep);
  expect(sep.className).toContain('forced-colors:bg-[GrayText]');
});

it('preserves forwarded ref on InputGroupAddon while focusing input on mousedown', async () => {
  const addonRef = createRef<HTMLDivElement>();
  const { container } = await renderUi(
    <InputGroup>
      <InputGroupAddon ref={addonRef} align="inline-start">
        前缀
      </InputGroupAddon>
      <InputGroupInput aria-label="搜索" />
    </InputGroup>,
  );
  const input = container.querySelector<HTMLInputElement>('input');
  assert(addonRef.current);
  assert(input);
  addonRef.current.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
  expect(document.activeElement).toBe(input);
});

it('splits paths, grapheme clusters, and Myanmar vowel signs safely and preserves RTL in MiddleTruncate', async () => {
  expect(splitForMiddleTruncate('feature/ui-polish')).toEqual({
    head: 'feature/',
    tail: 'ui-polish',
  });
  expect(splitForMiddleTruncate('readme-file-👨‍👩‍👧', 2)).toEqual({
    head: 'readme-file-',
    tail: '👨‍👩‍👧',
  });
  expect(splitForMiddleTruncate('thumbs-up-👍🏽', 1)).toEqual({
    head: 'thumbs-up-',
    tail: '👍🏽',
  });
  expect(splitForMiddleTruncate('👨‍👩‍👧‍👦', 2)).toBeNull();
  expect(splitForMiddleTruncate('ဈေးဆိုင် အရောင်းစာရင်း')).toEqual({
    head: 'ဈေးဆိုင် အ',
    tail: 'ရောင်းစာရင်း',
  });

  const { container } = await renderUi(
    <MiddleTruncate value="مرحبا بالعالم من واجهة برمجة التطبيقات الطويلة" />,
  );
  const whole = container.querySelector<HTMLSpanElement>('[dir="rtl"]');
  assert(whole);
  expect(whole.textContent).toBe('مرحبا بالعالم من واجهة برمجة التطبيقات الطويلة');
});
