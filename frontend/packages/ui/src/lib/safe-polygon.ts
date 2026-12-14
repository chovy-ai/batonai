export type SafePolygonSide = 'top' | 'bottom' | 'left' | 'right';

export interface SafePolygonRect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly width: number;
  readonly height: number;
}

export interface SafePolygonPoint {
  readonly x: number;
  readonly y: number;
}

export interface SafePolygonLeaveEvent {
  readonly type: string;
  readonly clientX: number;
  readonly clientY: number;
  readonly target: EventTarget | null;
  readonly relatedTarget: EventTarget | null;
}

export type SafePolygonRegion = 'trough' | 'polygon' | 'outside';

const CURSOR_SPEED_THRESHOLD = 0.1;
const CURSOR_SPEED_THRESHOLD_SQUARED = CURSOR_SPEED_THRESHOLD * CURSOR_SPEED_THRESHOLD;
const POLYGON_BUFFER = 0.5;
const IDLE_CLOSE_MS = 40;

function hasIntersectingEdge(
  pointX: number,
  pointY: number,
  xi: number,
  yi: number,
  xj: number,
  yj: number,
) {
  return yi >= pointY !== yj >= pointY && pointX <= ((xj - xi) * (pointY - yi)) / (yj - yi) + xi;
}

function isPointInQuadrilateral(
  pointX: number,
  pointY: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  x4: number,
  y4: number,
) {
  let inside = false;
  if (hasIntersectingEdge(pointX, pointY, x1, y1, x2, y2)) {
    inside = !inside;
  }
  if (hasIntersectingEdge(pointX, pointY, x2, y2, x3, y3)) {
    inside = !inside;
  }
  if (hasIntersectingEdge(pointX, pointY, x3, y3, x4, y4)) {
    inside = !inside;
  }
  if (hasIntersectingEdge(pointX, pointY, x4, y4, x1, y1)) {
    inside = !inside;
  }
  return inside;
}

function isInsideAxisAlignedRect(
  pointX: number,
  pointY: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
) {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  return pointX >= minX && pointX <= maxX && pointY >= minY && pointY <= maxY;
}

function containsTarget(container: HTMLElement, target: EventTarget | null) {
  return target instanceof Node && container.contains(target);
}

function isInsideTrough(
  clientX: number,
  clientY: number,
  refRect: SafePolygonRect,
  rect: SafePolygonRect,
  side: SafePolygonSide,
): boolean {
  const isFloatingWider = rect.width > refRect.width;
  const isFloatingTaller = rect.height > refRect.height;
  const left = (isFloatingWider ? refRect : rect).left;
  const right = (isFloatingWider ? refRect : rect).right;
  const top = (isFloatingTaller ? refRect : rect).top;
  const bottom = (isFloatingTaller ? refRect : rect).bottom;

  switch (side) {
    case 'top':
      return isInsideAxisAlignedRect(
        clientX,
        clientY,
        left,
        refRect.top + 1,
        right,
        rect.bottom - 1,
      );
    case 'bottom':
      return isInsideAxisAlignedRect(
        clientX,
        clientY,
        left,
        rect.top + 1,
        right,
        refRect.bottom - 1,
      );
    case 'left':
      return isInsideAxisAlignedRect(
        clientX,
        clientY,
        rect.right - 1,
        bottom,
        refRect.left + 1,
        top,
      );
    case 'right':
      return isInsideAxisAlignedRect(
        clientX,
        clientY,
        refRect.right - 1,
        bottom,
        rect.left + 1,
        top,
      );
  }
}

function isInsideVerticalPolygon(
  clientX: number,
  clientY: number,
  x: number,
  y: number,
  refRect: SafePolygonRect,
  rect: SafePolygonRect,
  side: 'top' | 'bottom',
): boolean {
  const cursorLeaveFromRight = x > rect.right - rect.width / 2;
  const isFloatingWider = rect.width > refRect.width;
  const cursorXOffset = isFloatingWider ? POLYGON_BUFFER / 2 : POLYGON_BUFFER * 4;
  const p1X = isFloatingWider || cursorLeaveFromRight ? x + cursorXOffset : x - cursorXOffset;
  const p2X = isFloatingWider
    ? x - cursorXOffset
    : cursorLeaveFromRight
      ? x + cursorXOffset
      : x - cursorXOffset;
  const edgeY = side === 'top' ? rect.bottom - POLYGON_BUFFER : rect.top + POLYGON_BUFFER;
  const farY = side === 'top' ? rect.top : rect.bottom;
  const pY = side === 'top' ? y + POLYGON_BUFFER + 1 : y - POLYGON_BUFFER;
  const commonYLeft = cursorLeaveFromRight || isFloatingWider ? edgeY : farY;
  const commonYRight = cursorLeaveFromRight ? (isFloatingWider ? edgeY : farY) : edgeY;
  return isPointInQuadrilateral(
    clientX,
    clientY,
    p1X,
    pY,
    p2X,
    pY,
    rect.left,
    commonYLeft,
    rect.right,
    commonYRight,
  );
}

function isInsideHorizontalPolygon(
  clientX: number,
  clientY: number,
  x: number,
  y: number,
  refRect: SafePolygonRect,
  rect: SafePolygonRect,
  side: 'left' | 'right',
): boolean {
  const cursorLeaveFromBottom = y > rect.bottom - rect.height / 2;
  const isFloatingTaller = rect.height > refRect.height;
  const cursorYOffset = isFloatingTaller ? POLYGON_BUFFER / 2 : POLYGON_BUFFER * 4;
  const p1Y = isFloatingTaller || cursorLeaveFromBottom ? y + cursorYOffset : y - cursorYOffset;
  const p2Y = isFloatingTaller
    ? y - cursorYOffset
    : cursorLeaveFromBottom
      ? y + cursorYOffset
      : y - cursorYOffset;
  const edgeX = side === 'left' ? rect.right - POLYGON_BUFFER : rect.left + POLYGON_BUFFER;
  const farX = side === 'left' ? rect.left : rect.right;
  const pX = side === 'left' ? x + POLYGON_BUFFER + 1 : x - POLYGON_BUFFER;
  const commonXTop = cursorLeaveFromBottom || isFloatingTaller ? edgeX : farX;
  const commonXBottom = cursorLeaveFromBottom ? (isFloatingTaller ? edgeX : farX) : edgeX;
  if (side === 'left') {
    return isPointInQuadrilateral(
      clientX,
      clientY,
      commonXTop,
      rect.top,
      commonXBottom,
      rect.bottom,
      pX,
      p1Y,
      pX,
      p2Y,
    );
  }
  return isPointInQuadrilateral(
    clientX,
    clientY,
    pX,
    p1Y,
    pX,
    p2Y,
    commonXTop,
    rect.top,
    commonXBottom,
    rect.bottom,
  );
}

export function isPointInSafePolygon(input: {
  readonly point: SafePolygonPoint;
  readonly origin: SafePolygonPoint;
  readonly refRect: SafePolygonRect;
  readonly floatingRect: SafePolygonRect;
  readonly side: SafePolygonSide;
}): SafePolygonRegion {
  const { point, origin, refRect, floatingRect: rect, side } = input;
  const { x, y } = origin;
  const { x: clientX, y: clientY } = point;

  if (
    (side === 'top' && y >= refRect.bottom - 1) ||
    (side === 'bottom' && y <= refRect.top + 1) ||
    (side === 'left' && x >= refRect.right - 1) ||
    (side === 'right' && x <= refRect.left + 1)
  ) {
    return 'outside';
  }

  if (isInsideTrough(clientX, clientY, refRect, rect, side)) {
    return 'trough';
  }

  const insidePolygon =
    side === 'top' || side === 'bottom'
      ? isInsideVerticalPolygon(clientX, clientY, x, y, refRect, rect, side)
      : isInsideHorizontalPolygon(clientX, clientY, x, y, refRect, rect, side);

  return insidePolygon ? 'polygon' : 'outside';
}

export function trackSafePolygon(options: {
  readonly reference: HTMLElement;
  readonly referenceRect?: SafePolygonRect | undefined;
  readonly floating: HTMLElement;
  readonly side: SafePolygonSide;
  readonly origin: SafePolygonPoint;
  readonly leaveEvent: SafePolygonLeaveEvent;
  readonly hasOpenChild?: () => boolean;
  readonly onLand?: () => void;
  readonly onClose: () => void;
}) {
  const { reference, floating, side, origin, hasOpenChild, onLand, onClose } = options;
  const doc = reference.ownerDocument;
  const moveEventName = options.leaveEvent.type.startsWith('pointer') ? 'pointermove' : 'mousemove';
  let active = true;
  let listenerAttached = false;
  let lastX: number | null = null;
  let lastY: number | null = null;
  let lastCursorTime = performance.now();
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = () => {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
  };

  const stop = () => {
    if (!active) {
      return;
    }
    active = false;
    clearTimer();
    if (listenerAttached) {
      doc.removeEventListener(moveEventName, onMove);
      listenerAttached = false;
    }
  };

  const land = () => {
    if (!active) {
      return;
    }
    stop();
    onLand?.();
  };

  const close = () => {
    if (!active) {
      return;
    }
    stop();
    onClose();
  };

  const closeIfNoOpenChild = () => {
    if (!hasOpenChild?.()) {
      close();
    }
  };

  const isCursorMovingSlowly = (nextX: number, nextY: number) => {
    const currentTime = performance.now();
    const elapsedTime = currentTime - lastCursorTime;
    if (lastX === null || lastY === null || elapsedTime === 0) {
      lastX = nextX;
      lastY = nextY;
      lastCursorTime = currentTime;
      return false;
    }
    const deltaX = nextX - lastX;
    const deltaY = nextY - lastY;
    const distanceSquared = deltaX * deltaX + deltaY * deltaY;
    const thresholdSquared = elapsedTime * elapsedTime * CURSOR_SPEED_THRESHOLD_SQUARED;
    lastX = nextX;
    lastY = nextY;
    lastCursorTime = currentTime;
    return distanceSquared < thresholdSquared;
  };

  const evaluate = (event: SafePolygonLeaveEvent) => {
    clearTimer();
    if (!active) {
      return;
    }

    const isLeave = event.type === 'mouseleave' || event.type === 'pointerleave';
    if (
      !isLeave &&
      (containsTarget(floating, event.target) || containsTarget(reference, event.target))
    ) {
      land();
      return;
    }
    if (isLeave && containsTarget(floating, event.relatedTarget)) {
      land();
      return;
    }
    if (hasOpenChild?.()) {
      return;
    }

    const refRect = options.referenceRect ?? reference.getBoundingClientRect();
    const floatingRect = floating.getBoundingClientRect();
    const region = isPointInSafePolygon({
      point: { x: event.clientX, y: event.clientY },
      origin,
      refRect,
      floatingRect,
      side,
    });
    if (region === 'trough') {
      return;
    }
    if (!isLeave && isCursorMovingSlowly(event.clientX, event.clientY)) {
      closeIfNoOpenChild();
      return;
    }
    if (region === 'outside') {
      closeIfNoOpenChild();
      return;
    }
    timeoutId = setTimeout(closeIfNoOpenChild, IDLE_CLOSE_MS);
  };

  const onMove = (event: MouseEvent) => {
    evaluate({
      type: event.type,
      clientX: event.clientX,
      clientY: event.clientY,
      target: event.target,
      relatedTarget: event.relatedTarget,
    });
  };

  evaluate(options.leaveEvent);
  if (active) {
    doc.addEventListener(moveEventName, onMove);
    listenerAttached = true;
  }

  return { active, stop };
}
