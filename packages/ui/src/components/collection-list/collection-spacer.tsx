import { memo } from 'react';

export const CollectionSpacer = memo(function CollectionSpacer({
  height,
  colSpan,
}: {
  height: number;
  colSpan: number;
}) {
  return (
    height > 0 && (
      <tr inert>
        <td colSpan={colSpan} style={{ height, padding: 0 }} />
      </tr>
    )
  );
});
