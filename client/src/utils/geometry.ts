import {
  AnchorSide,
  BoardElement,
  ElementBinding,
  GuideLine,
  Point,
  ResizeHandle,
  Viewport,
} from '../types/board';

export const GRID_SIZE = 20;

export const snapValue = (val: number, enabled: boolean, step = GRID_SIZE): number =>
  enabled ? Math.round(val / step) * step : val;

export const snapPoint = (pt: Point, enabled: boolean, step = GRID_SIZE): Point =>
  enabled ? { x: snapValue(pt.x, true, step), y: snapValue(pt.y, true, step) } : pt;

export const constrainBoxDelta = (dx: number, dy: number, keepSquare: boolean): Point => {
  if (!keepSquare) return { x: dx, y: dy };
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return {
    x: (dx < 0 ? -1 : 1) * side,
    y: (dy < 0 ? -1 : 1) * side,
  };
};

export const constrainLineDelta = (dx: number, dy: number, snapAngle: boolean): Point => {
  if (!snapAngle) return { x: dx, y: dy };
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x: 0, y: 0 };
  const step = Math.PI / 12;
  const snappedAngle = Math.round(Math.atan2(dy, dx) / step) * step;
  return {
    x: Math.cos(snappedAngle) * len,
    y: Math.sin(snappedAngle) * len,
  };
};

export const screenToWorld = (sx: number, sy: number, viewport: Viewport): Point => ({
  x: (sx - viewport.x) / viewport.zoom,
  y: (sy - viewport.y) / viewport.zoom,
});

export const worldToScreen = (wx: number, wy: number, viewport: Viewport): Point => ({
  x: wx * viewport.zoom + viewport.x,
  y: wy * viewport.zoom + viewport.y,
});

export const rotatePoint = (px: number, py: number, cx: number, cy: number, angle: number): Point => {
  if (!angle) return { x: px, y: py };
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = px - cx;
  const dy = py - cy;
  return {
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos,
  };
};

export const getElementBounds = (el: BoardElement) => {
  if (el.type === 'freedraw' && el.points && el.points.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of el.points) {
      const px = el.x + p.x;
      const py = el.y + p.y;
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
    return {
      minX,
      minY,
      maxX,
      maxY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    };
  }

  if ((el.type === 'line' || el.type === 'arrow') && el.points && el.points.length >= 2) {
    const p0 = el.points[0];
    const p1 = el.points[el.points.length - 1];
    const minX = Math.min(el.x + p0.x, el.x + p1.x);
    const minY = Math.min(el.y + p0.y, el.y + p1.y);
    const maxX = Math.max(el.x + p0.x, el.x + p1.x);
    const maxY = Math.max(el.y + p0.y, el.y + p1.y);
    return {
      minX,
      minY,
      maxX,
      maxY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    };
  }

  const minX = Math.min(el.x, el.x + el.width);
  const minY = Math.min(el.y, el.y + el.height);
  const maxX = Math.max(el.x, el.x + el.width);
  const maxY = Math.max(el.y, el.y + el.height);
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX,
    height: maxY - minY,
  };
};

export const getSceneBounds = (elements: BoardElement[]) => {
  const visible = elements.filter((el) => !el.hidden);
  const list = visible.length ? visible : elements;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of list) {
    const b = getElementBounds(el);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }

  if (!isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 100, maxY: 100, width: 100, height: 100 };
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(100, maxX - minX),
    height: Math.max(100, maxY - minY),
  };
};

export const computeFitViewport = (
  elements: BoardElement[],
  viewWidth: number,
  viewHeight: number
): Viewport => {
  if (elements.length === 0) return { x: 0, y: 0, zoom: 1 };
  const b = getSceneBounds(elements);
  const pad = 80;
  const zoom = Math.min(
    2,
    Math.max(0.2, Math.min((viewWidth - pad * 2) / b.width, (viewHeight - pad * 2) / b.height))
  );
  const centerX = b.minX + b.width / 2;
  const centerY = b.minY + b.height / 2;
  return {
    zoom,
    x: viewWidth / 2 - centerX * zoom,
    y: viewHeight / 2 - centerY * zoom,
  };
};

export const isConnectableShape = (el: BoardElement): boolean =>
  el.type === 'rectangle' ||
  el.type === 'diamond' ||
  el.type === 'ellipse' ||
  el.type === 'triangle' ||
  el.type === 'sticky';

export const getAnchorWorldPoint = (el: BoardElement, anchor: AnchorSide): Point => {
  const b = getElementBounds(el);
  const cx = b.minX + b.width / 2;
  const cy = b.minY + b.height / 2;

  let raw: Point;
  switch (anchor) {
    case 'top':
      raw = { x: cx, y: b.minY };
      break;
    case 'right':
      raw = { x: b.maxX, y: cy };
      break;
    case 'bottom':
      raw = { x: cx, y: b.maxY };
      break;
    case 'left':
      raw = { x: b.minX, y: cy };
      break;
    case 'center':
    default:
      raw = { x: cx, y: cy };
      break;
  }
  return el.angle ? rotatePoint(raw.x, raw.y, cx, cy, el.angle) : raw;
};

export const findShapeAnchorSnap = (
  pt: Point,
  elements: BoardElement[],
  zoom: number,
  excludeId?: string
): { point: Point; binding: ElementBinding } | null => {
  const threshold = 18 / zoom;
  let bestDist = threshold;
  let best: { point: Point; binding: ElementBinding } | null = null;
  const sides: AnchorSide[] = ['top', 'right', 'bottom', 'left'];

  for (const el of elements) {
    if (el.id === excludeId || el.hidden || !isConnectableShape(el)) continue;

    for (const side of sides) {
      const anchorPt = getAnchorWorldPoint(el, side);
      const d = Math.hypot(pt.x - anchorPt.x, pt.y - anchorPt.y);
      if (d < bestDist) {
        bestDist = d;
        best = {
          point: anchorPt,
          binding: { elementId: el.id, anchor: side },
        };
      }
    }
  }

  return best;
};

// Automatically reposition connectors attached to moved/resized shapes
export const updateBoundConnectors = (
  elements: BoardElement[],
  changedShapeIds: Set<string>
): { elements: BoardElement[]; updatedConnectors: BoardElement[] } => {
  if (changedShapeIds.size === 0) return { elements, updatedConnectors: [] };
  const byId = new Map(elements.map((e) => [e.id, e]));
  const updatedConnectors: BoardElement[] = [];

  const next = elements.map((el) => {
    if ((el.type !== 'arrow' && el.type !== 'line') || (!el.startBinding && !el.endBinding)) {
      return el;
    }

    const startHit = el.startBinding && changedShapeIds.has(el.startBinding.elementId);
    const endHit = el.endBinding && changedShapeIds.has(el.endBinding.elementId);
    if (!startHit && !endHit) return el;

    const pts = el.points || [{ x: 0, y: 0 }, { x: el.width, y: el.height }];
    let absStart = { x: el.x + pts[0].x, y: el.y + pts[0].y };
    let absEnd = {
      x: el.x + pts[pts.length - 1].x,
      y: el.y + pts[pts.length - 1].y,
    };

    if (el.startBinding) {
      const target = byId.get(el.startBinding.elementId);
      if (target) absStart = getAnchorWorldPoint(target, el.startBinding.anchor);
    }
    if (el.endBinding) {
      const target = byId.get(el.endBinding.elementId);
      if (target) absEnd = getAnchorWorldPoint(target, el.endBinding.anchor);
    }

    const updated: BoardElement = {
      ...el,
      x: absStart.x,
      y: absStart.y,
      width: absEnd.x - absStart.x,
      height: absEnd.y - absStart.y,
      points: [
        { x: 0, y: 0 },
        { x: absEnd.x - absStart.x, y: absEnd.y - absStart.y },
      ],
      updatedAt: Date.now(),
    };
    updatedConnectors.push(updated);
    return updated;
  });

  return { elements: next, updatedConnectors };
};

export const getElbowPoints = (x1: number, y1: number, x2: number, y2: number): Point[] => {
  const mx = (x1 + x2) / 2;
  return [
    { x: x1, y: y1 },
    { x: mx, y: y1 },
    { x: mx, y: y2 },
    { x: x2, y: y2 },
  ];
};

export const getCurvedControlPoint = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  curveOffset?: Point
): Point => {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  if (curveOffset) {
    return { x: mx + curveOffset.x, y: my + curveOffset.y };
  }
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const defaultOffset = Math.min(70, len * 0.22);
  return {
    x: mx - (dy / len) * defaultOffset,
    y: my + (dx / len) * defaultOffset,
  };
};

export const getCurvedMidpointOnCurve = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  curveOffset?: Point
): Point => {
  const cp = getCurvedControlPoint(x1, y1, x2, y2, curveOffset);
  return {
    x: 0.25 * x1 + 0.5 * cp.x + 0.25 * x2,
    y: 0.25 * y1 + 0.5 * cp.y + 0.25 * y2,
  };
};

// Smart alignment guides during drag
export const computeSmartGuides = (
  movingElements: BoardElement[],
  allElements: BoardElement[],
  selectedIds: Set<string>,
  dx: number,
  dy: number,
  zoom: number
): { snapDx: number; snapDy: number; guides: GuideLine[] } => {
  if (movingElements.length === 0) return { snapDx: dx, snapDy: dy, guides: [] };

  const shifted = movingElements.map((el) => ({ ...el, x: el.x + dx, y: el.y + dy }));
  const mb = getSceneBounds(shifted);
  const mCx = mb.minX + mb.width / 2;
  const mCy = mb.minY + mb.height / 2;

  const threshold = 7 / zoom;
  let bestDxOffset = 0;
  let bestDyOffset = 0;
  let minDiffX = threshold;
  let minDiffY = threshold;
  let matchedX: { pos: number; obMinY: number; obMaxY: number } | null = null;
  let matchedY: { pos: number; obMinX: number; obMaxX: number } | null = null;

  for (const other of allElements) {
    if (selectedIds.has(other.id) || other.hidden) continue;
    const ob = getElementBounds(other);
    const oCx = ob.minX + ob.width / 2;
    const oCy = ob.minY + ob.height / 2;

    const xPairs = [
      [mb.minX, ob.minX],
      [mCx, oCx],
      [mb.maxX, ob.maxX],
      [mb.minX, ob.maxX],
      [mb.maxX, ob.minX],
    ];
    for (const [mVal, oVal] of xPairs) {
      const diff = Math.abs(oVal - mVal);
      if (diff < minDiffX) {
        minDiffX = diff;
        bestDxOffset = oVal - mVal;
        matchedX = { pos: oVal, obMinY: ob.minY, obMaxY: ob.maxY };
      }
    }

    const yPairs = [
      [mb.minY, ob.minY],
      [mCy, oCy],
      [mb.maxY, ob.maxY],
      [mb.minY, ob.maxY],
      [mb.maxY, ob.minY],
    ];
    for (const [mVal, oVal] of yPairs) {
      const diff = Math.abs(oVal - mVal);
      if (diff < minDiffY) {
        minDiffY = diff;
        bestDyOffset = oVal - mVal;
        matchedY = { pos: oVal, obMinX: ob.minX, obMaxX: ob.maxX };
      }
    }
  }

  const guides: GuideLine[] = [];
  if (matchedX) {
    guides.push({
      axis: 'x',
      pos: matchedX.pos,
      start: Math.min(mb.minY, matchedX.obMinY) - 20,
      end: Math.max(mb.maxY, matchedX.obMaxY) + 20,
    });
  }
  if (matchedY) {
    guides.push({
      axis: 'y',
      pos: matchedY.pos,
      start: Math.min(mb.minX, matchedY.obMinX) - 20,
      end: Math.max(mb.maxX, matchedY.obMaxX) + 20,
    });
  }

  return {
    snapDx: dx + bestDxOffset,
    snapDy: dy + bestDyOffset,
    guides,
  };
};

export const alignElements = (
  elements: BoardElement[],
  selectedIds: Set<string>,
  mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'
): { elements: BoardElement[]; updated: BoardElement[] } => {
  const selected = elements.filter((el) => selectedIds.has(el.id) && !el.locked);
  if (selected.length < 2) return { elements, updated: [] };

  const group = getSceneBounds(selected);
  const updated: BoardElement[] = [];

  const next = elements.map((el) => {
    if (!selectedIds.has(el.id) || el.locked) return el;
    const b = getElementBounds(el);
    let dx = 0;
    let dy = 0;

    if (mode === 'left') dx = group.minX - b.minX;
    else if (mode === 'center') dx = group.minX + group.width / 2 - (b.minX + b.width / 2);
    else if (mode === 'right') dx = group.maxX - b.maxX;
    else if (mode === 'top') dy = group.minY - b.minY;
    else if (mode === 'middle') dy = group.minY + group.height / 2 - (b.minY + b.height / 2);
    else if (mode === 'bottom') dy = group.maxY - b.maxY;

    const moved = { ...el, x: el.x + dx, y: el.y + dy, updatedAt: Date.now() };
    updated.push(moved);
    return moved;
  });

  return { elements: next, updated };
};

export const distributeElements = (
  elements: BoardElement[],
  selectedIds: Set<string>,
  axis: 'horizontal' | 'vertical'
): { elements: BoardElement[]; updated: BoardElement[] } => {
  const selected = elements.filter((el) => selectedIds.has(el.id) && !el.locked);
  if (selected.length < 3) return { elements, updated: [] };

  const items = selected
    .map((el) => ({ el, b: getElementBounds(el) }))
    .sort((a, b) => (axis === 'horizontal' ? a.b.minX - b.b.minX : a.b.minY - b.b.minY));

  const first = items[0];
  const last = items[items.length - 1];
  const totalSpan =
    axis === 'horizontal' ? last.b.maxX - first.b.minX : last.b.maxY - first.b.minY;
  const totalSizes = items.reduce(
    (sum, item) => sum + (axis === 'horizontal' ? item.b.width : item.b.height),
    0
  );
  const gap = (totalSpan - totalSizes) / (items.length - 1);

  const offsets = new Map<string, { dx: number; dy: number }>();
  let cursor = axis === 'horizontal' ? first.b.minX : first.b.minY;
  for (const item of items) {
    if (axis === 'horizontal') {
      offsets.set(item.el.id, { dx: cursor - item.b.minX, dy: 0 });
      cursor += item.b.width + gap;
    } else {
      offsets.set(item.el.id, { dx: 0, dy: cursor - item.b.minY });
      cursor += item.b.height + gap;
    }
  }

  const updated: BoardElement[] = [];
  const next = elements.map((el) => {
    const off = offsets.get(el.id);
    if (!off) return el;
    const moved = { ...el, x: el.x + off.dx, y: el.y + off.dy, updatedAt: Date.now() };
    updated.push(moved);
    return moved;
  });

  return { elements: next, updated };
};

export const normalizeBoxElement = (el: BoardElement): BoardElement => {
  if (el.type === 'line' || el.type === 'arrow' || el.type === 'freedraw') {
    return el;
  }
  const x = el.width < 0 ? el.x + el.width : el.x;
  const y = el.height < 0 ? el.y + el.height : el.y;
  return {
    ...el,
    x,
    y,
    width: Math.abs(el.width),
    height: Math.abs(el.height),
  };
};

export const distanceToSegment = (
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
};

export const hitTestElement = (el: BoardElement, x: number, y: number, tolerance = 8): boolean => {
  if (el.hidden) return false;

  if (el.type === 'line' || el.type === 'arrow') {
    const pts = el.points || [{ x: 0, y: 0 }, { x: el.width, y: el.height }];
    const p0 = pts[0];
    const p1 = pts[pts.length - 1];
    const x1 = el.x + p0.x;
    const y1 = el.y + p0.y;
    const x2 = el.x + p1.x;
    const y2 = el.y + p1.y;

    if (el.connectorType === 'elbow') {
      const ep = getElbowPoints(x1, y1, x2, y2);
      for (let i = 0; i < ep.length - 1; i++) {
        if (distanceToSegment(x, y, ep[i].x, ep[i].y, ep[i + 1].x, ep[i + 1].y) <= tolerance) {
          return true;
        }
      }
      return false;
    }

    if (el.connectorType === 'curved') {
      const cp = getCurvedControlPoint(x1, y1, x2, y2, el.curveOffset);
      // Sample quadratic curve in 10 segments
      let prev = { x: x1, y: y1 };
      for (let t = 0.1; t <= 1.001; t += 0.1) {
        const omt = 1 - t;
        const curr = {
          x: omt * omt * x1 + 2 * omt * t * cp.x + t * t * x2,
          y: omt * omt * y1 + 2 * omt * t * cp.y + t * t * y2,
        };
        if (distanceToSegment(x, y, prev.x, prev.y, curr.x, curr.y) <= tolerance) return true;
        prev = curr;
      }
      return false;
    }

    return distanceToSegment(x, y, x1, y1, x2, y2) <= tolerance;
  }

  if (el.type === 'freedraw') {
    const pts = el.points || [];
    if (pts.length === 1) {
      return Math.hypot(x - (el.x + pts[0].x), y - (el.y + pts[0].y)) <= tolerance;
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (distanceToSegment(x, y, el.x + a.x, el.y + a.y, el.x + b.x, el.y + b.y) <= tolerance) {
        return true;
      }
    }
    return false;
  }

  const bounds = getElementBounds(el);
  const cx = bounds.minX + bounds.width / 2;
  const cy = bounds.minY + bounds.height / 2;
  const localPt = el.angle ? rotatePoint(x, y, cx, cy, -el.angle) : { x, y };
  const lx = localPt.x;
  const ly = localPt.y;
  const hasLabel = Boolean(el.text && el.text.trim().length > 0);

  if (el.type === 'ellipse') {
    const rx = Math.max(bounds.width / 2, 1);
    const ry = Math.max(bounds.height / 2, 1);
    const norm = ((lx - cx) ** 2) / ((rx + tolerance) ** 2) + ((ly - cy) ** 2) / ((ry + tolerance) ** 2);
    if (el.backgroundColor !== 'transparent' || hasLabel) return norm <= 1;
    const innerRx = Math.max(rx - tolerance, 0);
    const innerRy = Math.max(ry - tolerance, 0);
    const innerNorm =
      innerRx > 0 && innerRy > 0
        ? ((lx - cx) ** 2) / (innerRx ** 2) + ((ly - cy) ** 2) / (innerRy ** 2)
        : 2;
    return norm <= 1 && innerNorm >= 1;
  }

  if (el.type === 'diamond') {
    const hw = Math.max(bounds.width / 2, 1);
    const hh = Math.max(bounds.height / 2, 1);
    const dist = Math.abs(lx - cx) / hw + Math.abs(ly - cy) / hh;
    if (el.backgroundColor !== 'transparent' || hasLabel) return dist <= 1.08;
    return dist <= 1.12 && dist >= 0.78;
  }

  if (el.type === 'triangle') {
    const insideBox =
      lx >= bounds.minX - tolerance &&
      lx <= bounds.maxX + tolerance &&
      ly >= bounds.minY - tolerance &&
      ly <= bounds.maxY + tolerance;
    if (!insideBox) return false;
    // Check distance to 3 edges or interior
    const top = { x: cx, y: bounds.minY };
    const br = { x: bounds.maxX, y: bounds.maxY };
    const bl = { x: bounds.minX, y: bounds.maxY };
    const onEdge =
      distanceToSegment(lx, ly, top.x, top.y, br.x, br.y) <= tolerance ||
      distanceToSegment(lx, ly, br.x, br.y, bl.x, bl.y) <= tolerance ||
      distanceToSegment(lx, ly, bl.x, bl.y, top.x, top.y) <= tolerance;
    if (onEdge) return true;
    if (el.backgroundColor !== 'transparent' || hasLabel) {
      const denom = (br.y - bl.y) * (top.x - bl.x) + (bl.x - br.x) * (top.y - bl.y);
      const a = ((br.y - bl.y) * (lx - bl.x) + (bl.x - br.x) * (ly - bl.y)) / (denom || 1);
      const b = ((bl.y - top.y) * (lx - bl.x) + (top.x - bl.x) * (ly - bl.y)) / (denom || 1);
      const c = 1 - a - b;
      return a >= 0 && b >= 0 && c >= 0;
    }
    return false;
  }

  // Rectangle, Sticky, Image, Text
  const inside =
    lx >= bounds.minX - tolerance &&
    lx <= bounds.maxX + tolerance &&
    ly >= bounds.minY - tolerance &&
    ly <= bounds.maxY + tolerance;

  if (!inside) return false;

  if (
    el.type === 'text' ||
    el.type === 'sticky' ||
    el.type === 'image' ||
    el.backgroundColor !== 'transparent' ||
    hasLabel
  ) {
    return true;
  }

  const inner =
    lx > bounds.minX + tolerance &&
    lx < bounds.maxX - tolerance &&
    ly > bounds.minY + tolerance &&
    ly < bounds.maxY - tolerance;
  return !inner;
};

export const getResizeHandleAtPosition = (
  el: BoardElement,
  x: number,
  y: number,
  zoom: number
): ResizeHandle | null => {
  if (el.locked) return null;
  const threshold = 9 / zoom;

  if ((el.type === 'line' || el.type === 'arrow') && el.points && el.points.length >= 2) {
    const p0 = el.points[0];
    const p1 = el.points[el.points.length - 1];
    const x1 = el.x + p0.x;
    const y1 = el.y + p0.y;
    const x2 = el.x + p1.x;
    const y2 = el.y + p1.y;
    if (Math.hypot(x - x1, y - y1) <= threshold) return 'start';
    if (Math.hypot(x - x2, y - y2) <= threshold) return 'end';
    if (el.connectorType === 'curved') {
      const mid = getCurvedMidpointOnCurve(x1, y1, x2, y2, el.curveOffset);
      if (Math.hypot(x - mid.x, y - mid.y) <= threshold + 2 / zoom) return 'curve';
    }
    return null;
  }

  if (el.type === 'freedraw') return null;

  const { minX, minY, maxX, maxY } = getElementBounds(el);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const localPt = el.angle ? rotatePoint(x, y, cx, cy, -el.angle) : { x, y };

  const pad = 4 / zoom;
  const x1 = minX - pad;
  const y1 = minY - pad;
  const x2 = maxX + pad;
  const y2 = maxY + pad;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;

  // Rotation knob above top center
  const rotY = y1 - 22 / zoom;
  if (Math.hypot(localPt.x - mx, localPt.y - rotY) <= threshold + 2 / zoom) {
    return 'rotate';
  }

  const handles: { id: ResizeHandle; hx: number; hy: number }[] = [
    { id: 'nw', hx: x1, hy: y1 },
    { id: 'n', hx: mx, hy: y1 },
    { id: 'ne', hx: x2, hy: y1 },
    { id: 'e', hx: x2, hy: my },
    { id: 'se', hx: x2, hy: y2 },
    { id: 's', hx: mx, hy: y2 },
    { id: 'sw', hx: x1, hy: y2 },
    { id: 'w', hx: x1, hy: my },
  ];

  for (const h of handles) {
    if (Math.abs(localPt.x - h.hx) <= threshold && Math.abs(localPt.y - h.hy) <= threshold) {
      return h.id;
    }
  }
  return null;
};

export const computeProportionalFontSize = (
  shapeOrOpen: 'open' | BoardElement,
  zoom: number,
  fallback = 22
): number => {
  if (shapeOrOpen === 'open') {
    return Math.round(Math.max(12, Math.min(120, fallback / Math.max(0.15, zoom))));
  }
  const b = getElementBounds(shapeOrOpen);
  const shapeFit = Math.min(b.width * 0.16, b.height * 0.25);
  const zoomFloor = 15 / Math.max(0.15, zoom);
  return Math.round(Math.max(14, Math.min(72, Math.max(shapeFit, zoomFloor))));
};

export const resizeElementWithHandle = (
  orig: BoardElement,
  handle: ResizeHandle,
  dx: number,
  dy: number,
  keepAspect = false
): BoardElement => {
  if ((orig.type === 'line' || orig.type === 'arrow') && orig.points && orig.points.length >= 2) {
    const pts = orig.points.map((p) => ({ ...p }));
    if (handle === 'curve') {
      const x1 = orig.x + pts[0].x;
      const y1 = orig.y + pts[0].y;
      const x2 = orig.x + pts[pts.length - 1].x;
      const y2 = orig.y + pts[pts.length - 1].y;
      const straightMidX = (x1 + x2) / 2;
      const straightMidY = (y1 + y2) / 2;
      const origMid = getCurvedMidpointOnCurve(x1, y1, x2, y2, orig.curveOffset);
      return {
        ...orig,
        curveOffset: {
          x: 2 * (origMid.x + dx - straightMidX),
          y: 2 * (origMid.y + dy - straightMidY),
        },
        updatedAt: Date.now(),
      };
    }
    if (handle === 'start') {
      pts[0] = { x: pts[0].x + dx, y: pts[0].y + dy };
    } else if (handle === 'end') {
      const last = pts.length - 1;
      pts[last] = { x: pts[last].x + dx, y: pts[last].y + dy };
    }
    return {
      ...orig,
      points: pts,
      width: pts[pts.length - 1].x - pts[0].x,
      height: pts[pts.length - 1].y - pts[0].y,
      updatedAt: Date.now(),
    };
  }

  let { x, y, width, height } = orig;

  if (handle.includes('w')) {
    const nextW = Math.max(12, width - dx);
    x += width - nextW;
    width = nextW;
  }
  if (handle.includes('e')) {
    width = Math.max(12, width + dx);
  }
  if (handle.includes('n')) {
    const nextH = Math.max(12, height - dy);
    y += height - nextH;
    height = nextH;
  }
  if (handle.includes('s')) {
    height = Math.max(12, height + dy);
  }

  if (orig.type === 'text') {
    const fontSize = orig.fontSize || 22;
    const isCornerOrVertical = handle.length === 2 || handle === 'n' || handle === 's';
    if (isCornerOrVertical && orig.height > 0 && orig.width > 0) {
      const sx = width / orig.width;
      const sy = height / orig.height;
      const rawScale =
        handle === 'n' || handle === 's'
          ? sy
          : Math.abs(sx - 1) >= Math.abs(sy - 1)
            ? sx
            : sy;
      const scale = Math.max(0.2, Math.min(8, rawScale));
      const nextFont = Math.round(Math.max(10, Math.min(200, fontSize * scale)) * 10) / 10;
      const ratio = nextFont / fontSize;
      const scaledW = Math.max(32, orig.width * ratio);
      const scaledH = Math.max(16, orig.height * ratio);
      return normalizeBoxElement({
        ...orig,
        x: handle.includes('w') ? orig.x + orig.width - scaledW : orig.x,
        y: handle.includes('n') ? orig.y + orig.height - scaledH : orig.y,
        width: scaledW,
        height: scaledH,
        fontSize: nextFont,
        updatedAt: Date.now(),
      });
    }
    const nextW = Math.max(32, width);
    // Estimate wrapped height so box stays aligned with wrapped lines during live drag
    const avgCharW = fontSize * 0.56;
    const charsPerLine = Math.max(1, Math.floor(nextW / avgCharW));
    const linesCount = (orig.text || '').split('\n').reduce((sum, line) => {
      return sum + Math.max(1, Math.ceil((line.length || 1) / charsPerLine));
    }, 0);
    const nextH = Math.max(fontSize * 1.25, linesCount * fontSize * 1.25);
    return normalizeBoxElement({
      ...orig,
      x: handle.includes('w') ? orig.x + orig.width - nextW : orig.x,
      y,
      width: nextW,
      height: nextH,
      updatedAt: Date.now(),
    });
  }

  if (keepAspect && orig.width > 0 && orig.height > 0 && handle.length === 2) {
    const ratio = orig.width / orig.height;
    if (width / height > ratio) {
      height = Math.max(12, width / ratio);
    } else {
      width = Math.max(12, height * ratio);
    }
  }

  return normalizeBoxElement({
    ...orig,
    x,
    y,
    width,
    height,
    updatedAt: Date.now(),
  });
};
