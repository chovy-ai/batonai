import { type ComponentProps, type CSSProperties, memo, useState } from 'react';

const PLACEMENT_KEYS = ['position', 'top', 'right', 'bottom', 'left', 'transform'] as const;

type Placement = Pick<CSSProperties, (typeof PLACEMENT_KEYS)[number]>;

export const ClosingPositioner = memo(function ClosingPositioner({
  open,
  style,
  ...props
}: ComponentProps<'div'> & { open: boolean }) {
  const [openPlacement, setOpenPlacement] = useState<Placement>({});
  if (open && style && PLACEMENT_KEYS.some((key) => style[key] !== openPlacement[key])) {
    const { position, top, right, bottom, left, transform } = style;
    setOpenPlacement({ position, top, right, bottom, left, transform });
  }
  return <div {...props} style={open ? style : { ...style, ...openPlacement }} />;
});
