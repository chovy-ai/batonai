import { Skeleton, Spinner } from '@batonai/ui/components';

const spinnerSizes = [
  { size: 'sm', label: '紧凑' },
  { size: 'default', label: '标准' },
  { size: 'lg', label: '宽松' },
] as const;
const skeletonShapes = [
  { shape: 'line', label: '文本行' },
  { shape: 'row', label: '列表行' },
  { shape: 'block', label: '内容块' },
  { shape: 'avatar', label: '头像' },
] as const;

export function FeedbackLoadingExamples() {
  return (
    <div className="catalog-panel-flow grid min-w-0 gap-4 @min-[42rem]:grid-cols-2">
      <div>
        <h3 className="border-b border-(--baton-border-divider) pb-2 text-label font-medium">
          骨架
        </h3>
        <dl className="divide-y divide-(--baton-border-divider)">
          {skeletonShapes.map(({ shape, label }) => (
            <div key={shape} className="grid grid-cols-2 items-center gap-3 py-2">
              <dt className="text-caption text-muted-foreground">{label}</dt>
              <dd className="min-w-0 max-w-56">
                <Skeleton shape={shape} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div>
        <h3 className="border-b border-(--baton-border-divider) pb-2 text-label font-medium">
          加载图标
        </h3>
        <dl className="divide-y divide-(--baton-border-divider)">
          {spinnerSizes.map(({ size, label }) => (
            <div key={size} className="grid grid-cols-2 items-center gap-3 py-2">
              <dt className="text-caption text-muted-foreground">{label}</dt>
              <dd>
                <Spinner size={size} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
