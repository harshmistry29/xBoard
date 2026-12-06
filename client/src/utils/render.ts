import rough from 'roughjs';
import type { Drawable } from 'roughjs/bin/core';
import { getStroke } from 'perfect-freehand';
import {
  BoardElement,
  CommentThread,
  FontFamily,
  GuideLine,
  LaserTrail,
  Participant,
  Point,
  ResizeHandle,
  ThemeMode,
  Viewport,
} from '../types/board';
import {
  getCurvedControlPoint,
  getCurvedMidpointOnCurve,
  getElbowPoints,
  getElementBounds,
  getSceneBounds,
} from './geometry';
import {
  adjustFillForTheme,
  adjustStrokeForTheme,
  isColorDark,
  isDarkTheme,
  isDoodleTheme,
  THEMES,
} from './themes';
import { getActiveGifFrame, isGifSource } from './gifPlayer';

const generator = rough.generator();
const drawableCache = new Map<string, { sig: string; drawables: Drawable[] }>();
const imageCache = new Map<string, HTMLImageElement>();

export const getFontFamilyCss = (family: FontFamily = 'hand'): string => {
  switch (family) {
    case 'mono':
      return "'JetBrains Mono', monospace";
    case 'sans':
      return "'Inter', sans-serif";
    case 'hand':
    default:
      return "'Caveat', 'Comic Sans MS', cursive";
  }
};

export const getStrokeDash = (
  style: BoardElement['strokeStyle'],
  width: number
): number[] | undefined => {
  if (style === 'dashed') return [Math.max(8, width * 4), Math.max(6, width * 2.5)];
  if (style === 'dotted') return [Math.max(2, width), Math.max(4, width * 2)];
  return undefined;
};

const getSvgPathFromStroke = (stroke: number[][]): string => {
  if (!stroke.length) return '';
  const d = stroke.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ['M', ...stroke[0], 'Q'] as (string | number)[]
  );
  d.push('Z');
  return d.join(' ');
};

export const adjustColorForTheme = (color: string, theme: ThemeMode): string => {
  return adjustStrokeForTheme(color, theme);
};

const buildRoundedRectPath = (x: number, y: number, w: number, h: number, r: number): string => {
  const rad = Math.min(r, w / 2, h / 2);
  return [
    `M ${x + rad} ${y}`,
    `L ${x + w - rad} ${y}`,
    `Q ${x + w} ${y} ${x + w} ${y + rad}`,
    `L ${x + w} ${y + h - rad}`,
    `Q ${x + w} ${y + h} ${x + w - rad} ${y + h}`,
    `L ${x + rad} ${y + h}`,
    `Q ${x} ${y + h} ${x} ${y + h - rad}`,
    `L ${x} ${y + rad}`,
    `Q ${x} ${y} ${x + rad} ${y}`,
    'Z',
  ].join(' ');
};

const buildArrowHead = (
  tipX: number,
  tipY: number,
  fromX: number,
  fromY: number,
  seed: number,
  roughOpts: Record<string, unknown>
): Drawable[] => {
  if (Math.hypot(tipX - fromX, tipY - fromY) <= 4) return [];
  const angle = Math.atan2(tipY - fromY, tipX - fromX);
  const headLen = Math.min(20, Math.max(10, Math.hypot(tipX - fromX, tipY - fromY) * 0.22));
  const spread = Math.PI / 6.5;
  const ax1 = tipX - headLen * Math.cos(angle - spread);
  const ay1 = tipY - headLen * Math.sin(angle - spread);
  const ax2 = tipX - headLen * Math.cos(angle + spread);
  const ay2 = tipY - headLen * Math.sin(angle + spread);

  return [
    generator.line(tipX, tipY, ax1, ay1, {
      ...roughOpts,
      strokeLineDash: undefined,
      roughness: 0,
      bowing: 0,
      maxRandomnessOffset: 0,
      disableMultiStroke: true,
      seed: seed + 1,
    }),
    generator.line(tipX, tipY, ax2, ay2, {
      ...roughOpts,
      strokeLineDash: undefined,
      roughness: 0,
      bowing: 0,
      maxRandomnessOffset: 0,
      disableMultiStroke: true,
      seed: seed + 2,
    }),
  ];
};

const getDrawablesForElement = (el: BoardElement, theme: ThemeMode): Drawable[] => {
  const strokeColor = adjustStrokeForTheme(el.strokeColor, theme);
  const fillColor = adjustFillForTheme(el.backgroundColor, theme);
  const ptsSig =
    el.points && el.points.length >= 2
      ? `${el.points[0].x},${el.points[0].y}:${el.points[el.points.length - 1].x},${el.points[el.points.length - 1].y}`
      : '';
  const curveSig = el.curveOffset ? `${el.curveOffset.x},${el.curveOffset.y}` : '';
  const sig = `${el.type}|${el.x}|${el.y}|${el.width}|${el.height}|${el.roundness || 0}|${el.connectorType || 'straight'}|${curveSig}|${strokeColor}|${fillColor}|${el.fillStyle}|${el.strokeWidth}|${el.strokeStyle}|${el.roughness}|${el.seed}|${ptsSig}`;

  const cached = drawableCache.get(el.id);
  if (cached && cached.sig === sig) {
    return cached.drawables;
  }

  const hasFill = fillColor && fillColor !== 'transparent';
  const strokeLineDash = getStrokeDash(el.strokeStyle, el.strokeWidth);

  const roughOpts = {
    seed: el.seed,
    stroke: strokeColor,
    strokeWidth: el.strokeWidth,
    roughness: 0,
    bowing: 0,
    maxRandomnessOffset: 0,
    curveFitting: 1,
    hachureAngle: -41,
    disableMultiStroke: true,
    fill: hasFill ? fillColor : undefined,
    fillStyle: el.fillStyle,
    fillWeight: Math.max(1, el.strokeWidth * 0.6),
    hachureGap: Math.max(5, el.strokeWidth * 2.2),
    strokeLineDash,
  };

  const drawables: Drawable[] = [];

  if (el.type === 'rectangle') {
    const b = getElementBounds(el);
    const r = el.roundness || 0;
    if (r > 0) {
      drawables.push(
        generator.path(
          buildRoundedRectPath(b.minX, b.minY, Math.max(2, b.width), Math.max(2, b.height), r),
          roughOpts
        )
      );
    } else {
      drawables.push(
        generator.rectangle(b.minX, b.minY, Math.max(2, b.width), Math.max(2, b.height), roughOpts)
      );
    }
  } else if (el.type === 'ellipse') {
    const b = getElementBounds(el);
    drawables.push(
      generator.ellipse(
        b.minX + b.width / 2,
        b.minY + b.height / 2,
        Math.max(2, b.width),
        Math.max(2, b.height),
        roughOpts
      )
    );
  } else if (el.type === 'diamond') {
    const b = getElementBounds(el);
    const cx = b.minX + b.width / 2;
    const cy = b.minY + b.height / 2;
    drawables.push(
      generator.polygon(
        [
          [cx, b.minY],
          [b.maxX, cy],
          [cx, b.maxY],
          [b.minX, cy],
        ],
        roughOpts
      )
    );
  } else if (el.type === 'triangle') {
    const b = getElementBounds(el);
    const cx = b.minX + b.width / 2;
    drawables.push(
      generator.polygon(
        [
          [cx, b.minY],
          [b.maxX, b.maxY],
          [b.minX, b.maxY],
        ],
        roughOpts
      )
    );
  } else if (el.type === 'line' || el.type === 'arrow') {
    const pts = el.points || [{ x: 0, y: 0 }, { x: el.width, y: el.height }];
    const p0 = pts[0];
    const p1 = pts[pts.length - 1];
    const x1 = el.x + p0.x;
    const y1 = el.y + p0.y;
    const x2 = el.x + p1.x;
    const y2 = el.y + p1.y;
    const cType = el.connectorType || 'straight';

    if (cType === 'elbow') {
      const ep = getElbowPoints(x1, y1, x2, y2);
      drawables.push(
        generator.linearPath(
          ep.map((p) => [p.x, p.y]),
          { ...roughOpts, fill: undefined }
        )
      );
      if (el.type === 'arrow') {
        const prev = ep[ep.length - 2];
        drawables.push(...buildArrowHead(x2, y2, prev.x, prev.y, el.seed, roughOpts));
      }
    } else if (cType === 'curved') {
      const cp = getCurvedControlPoint(x1, y1, x2, y2, el.curveOffset);
      drawables.push(
        generator.path(`M ${x1} ${y1} Q ${cp.x} ${cp.y} ${x2} ${y2}`, {
          ...roughOpts,
          fill: undefined,
        })
      );
      if (el.type === 'arrow') {
        drawables.push(...buildArrowHead(x2, y2, cp.x, cp.y, el.seed, roughOpts));
      }
    } else {
      drawables.push(generator.line(x1, y1, x2, y2, { ...roughOpts, fill: undefined }));
      if (el.type === 'arrow') {
        drawables.push(...buildArrowHead(x2, y2, x1, y1, el.seed, roughOpts));
      }
    }
  }

  drawableCache.set(el.id, { sig, drawables });
  if (drawableCache.size > 1500) {
    const firstKey = drawableCache.keys().next().value;
    if (firstKey) drawableCache.delete(firstKey);
  }
  return drawables;
};

export const wrapTextLines = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] => {
  const paragraphs = text.split('\n');
  const wrapped: string[] = [];
  const limit = Math.max(24, maxWidth);

  for (const para of paragraphs) {
    if (!para) {
      wrapped.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= limit) {
        current = candidate;
      } else if (!current) {
        // Single long word exceeds width — break by character so narrow boxes squeeze cleanly
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width <= limit || !chunk) {
            chunk += ch;
          } else {
            wrapped.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        wrapped.push(current);
        if (ctx.measureText(word).width <= limit) {
          current = word;
        } else {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width <= limit || !chunk) {
              chunk += ch;
            } else {
              wrapped.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        }
      }
    }
    if (current) wrapped.push(current);
  }
  return wrapped;
};

const traceCrispShapePath = (ctx: CanvasRenderingContext2D, el: BoardElement) => {
  const b = getElementBounds(el);
  const w = Math.max(2, b.width);
  const h = Math.max(2, b.height);
  const cx = b.minX + w / 2;
  const cy = b.minY + h / 2;

  ctx.beginPath();
  if (el.type === 'rectangle') {
    const r = Math.min(el.roundness || 0, w / 2, h / 2);
    if (r > 0 && typeof ctx.roundRect === 'function') {
      ctx.roundRect(b.minX, b.minY, w, h, r);
    } else {
      ctx.rect(b.minX, b.minY, w, h);
    }
  } else if (el.type === 'ellipse') {
    ctx.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else if (el.type === 'diamond') {
    ctx.moveTo(cx, b.minY);
    ctx.lineTo(b.maxX, cy);
    ctx.lineTo(cx, b.maxY);
    ctx.lineTo(b.minX, cy);
    ctx.closePath();
  } else if (el.type === 'triangle') {
    ctx.moveTo(cx, b.minY);
    ctx.lineTo(b.maxX, b.maxY);
    ctx.lineTo(b.minX, b.maxY);
    ctx.closePath();
  }
};

export const drawShapeLabel = (
  ctx: CanvasRenderingContext2D,
  el: BoardElement,
  theme: ThemeMode
) => {
  if (!el.text || !el.text.trim()) return;
  const b = getElementBounds(el);
  const fontSize = el.fontSize || 20;
  const fontCss = getFontFamilyCss(el.fontFamily);

  const renderedFill =
    el.type === 'sticky'
      ? adjustFillForTheme(
          el.backgroundColor && el.backgroundColor !== 'transparent' ? el.backgroundColor : '#fef08a',
          theme
        )
      : adjustFillForTheme(el.backgroundColor, theme);

  const hasSolidFill =
    renderedFill &&
    renderedFill !== 'transparent' &&
    (el.fillStyle === 'solid' || el.type === 'sticky');
  const baseInk = adjustStrokeForTheme(el.strokeColor, theme);
  let color = baseInk;
  if (el.type === 'sticky') {
    color = isColorDark(renderedFill) ? '#fef9c3' : '#1e293b';
  } else if (hasSolidFill) {
    const fillDark = isColorDark(renderedFill);
    if (fillDark && isColorDark(baseInk)) color = '#f8fafc';
    else if (!fillDark && !isColorDark(baseInk)) color = '#111827';
  }

  ctx.save();
  ctx.font = `500 ${fontSize}px ${fontCss}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const padX = el.type === 'diamond' ? b.width * 0.28 : 16;
  const lines = wrapTextLines(ctx, el.text, b.width - padX);
  const lineHeight = fontSize * 1.22;
  const totalHeight = lines.length * lineHeight;
  const cx = b.minX + b.width / 2;
  const cyOffset = el.type === 'triangle' ? b.height * 0.14 : 0;
  const startY = b.minY + b.height / 2 + cyOffset - totalHeight / 2 + lineHeight / 2;

  lines.forEach((line, idx) => {
    ctx.fillText(line, cx, startY + idx * lineHeight);
  });
  ctx.restore();
};

const drawConnectorLabel = (
  ctx: CanvasRenderingContext2D,
  el: BoardElement,
  theme: ThemeMode
) => {
  if (!el.text || !el.text.trim()) return;
  const pts = el.points || [{ x: 0, y: 0 }, { x: el.width, y: el.height }];
  const x1 = el.x + pts[0].x;
  const y1 = el.y + pts[0].y;
  const x2 = el.x + pts[pts.length - 1].x;
  const y2 = el.y + pts[pts.length - 1].y;

  let mx = (x1 + x2) / 2;
  let my = (y1 + y2) / 2;
  if (el.connectorType === 'curved') {
    const cp = getCurvedControlPoint(x1, y1, x2, y2, el.curveOffset);
    mx = 0.25 * x1 + 0.5 * cp.x + 0.25 * x2;
    my = 0.25 * y1 + 0.5 * cp.y + 0.25 * y2;
  }

  const fontSize = Math.min(18, el.fontSize || 15);
  ctx.save();
  ctx.font = `600 ${fontSize}px ${getFontFamilyCss(el.fontFamily || 'sans')}`;
  const text = el.text.split('\n')[0];
  const metrics = ctx.measureText(text);
  const w = metrics.width + 12;
  const h = fontSize + 8;

  ctx.fillStyle = theme === 'dark' ? '#1e293b' : '#ffffff';
  ctx.strokeStyle = adjustColorForTheme(el.strokeColor, theme);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(mx - w / 2, my - h / 2, w, h, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = adjustColorForTheme(el.strokeColor, theme);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, mx, my);
  ctx.restore();
};

const drawStickyNote = (
  ctx: CanvasRenderingContext2D,
  el: BoardElement,
  theme: ThemeMode,
  isEditingText = false,
  isPressed = false
) => {
  const b = getElementBounds(el);
  const rawFill =
    el.backgroundColor && el.backgroundColor !== 'transparent' ? el.backgroundColor : '#fef08a';
  const fill = adjustFillForTheme(rawFill, theme);
  const fold = Math.min(20, b.width * 0.18, b.height * 0.18);

  const isDoodleUi = isDoodleTheme(theme);

  ctx.save();
  if (isDoodleUi) {
    const off = isPressed ? 1.5 : 4;
    ctx.shadowColor = '#111827';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = off;
    ctx.shadowOffsetY = off;
  } else {
    ctx.shadowColor = isDarkTheme(theme) ? 'rgba(0, 0, 0, 0.42)' : 'rgba(15, 23, 42, 0.14)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 4;
  }

  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(b.minX, b.minY);
  ctx.lineTo(b.maxX - fold, b.minY);
  ctx.lineTo(b.maxX, b.minY + fold);
  ctx.lineTo(b.maxX, b.maxY);
  ctx.lineTo(b.minX, b.maxY);
  ctx.closePath();
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = isDoodleUi ? '#111827' : 'rgba(15, 23, 42, 0.12)';
  ctx.lineWidth = isDoodleUi ? 1.8 : 1;
  ctx.stroke();

  // Folded corner flap
  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.beginPath();
  ctx.moveTo(b.maxX - fold, b.minY);
  ctx.lineTo(b.maxX - fold, b.minY + fold);
  ctx.lineTo(b.maxX, b.minY + fold);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
  if (!isEditingText) drawShapeLabel(ctx, el, theme);
};

export const drawElementOnCanvas = (
  ctx: CanvasRenderingContext2D,
  rc: ReturnType<typeof rough.canvas>,
  el: BoardElement,
  theme: ThemeMode,
  isErasing = false,
  onImageLoad?: () => void,
  isEditingText = false,
  isPressed = false
) => {
  if (el.hidden) return;
  if (isEditingText && el.type === 'text') return;
  ctx.save();
  const baseAlpha = Math.max(0.05, Math.min(1, el.opacity / 100));
  ctx.globalAlpha = isErasing ? baseAlpha * 0.25 : baseAlpha;

  const isClickableBox =
    el.type === 'rectangle' ||
    el.type === 'diamond' ||
    el.type === 'ellipse' ||
    el.type === 'triangle' ||
    el.type === 'sticky' ||
    el.type === 'image';
  if (isDoodleTheme(theme) && isPressed && isClickableBox) {
    ctx.translate(2.5, 2.5);
  }

  const b = getElementBounds(el);
  if (el.angle && el.type !== 'line' && el.type !== 'arrow' && el.type !== 'freedraw') {
    const cx = b.minX + b.width / 2;
    const cy = b.minY + b.height / 2;
    ctx.translate(cx, cy);
    ctx.rotate(el.angle);
    ctx.translate(-cx, -cy);
  }

  const strokeColor = adjustColorForTheme(el.strokeColor, theme);

  if (el.type === 'freedraw') {
    const pts = (el.points || []).map((p) => [el.x + p.x, el.y + p.y]);
    if (pts.length > 0) {
      const outline = getStroke(pts, {
        size: el.strokeWidth * 2.6 + 2,
        thinning: 0.45,
        smoothing: 0.55,
        streamline: 0.5,
      });
      const pathData = getSvgPathFromStroke(outline);
      if (pathData) {
        const path = new Path2D(pathData);
        ctx.fillStyle = strokeColor;
        ctx.fill(path);
      }
    }
  } else if (el.type === 'text') {
    const fontSize = el.fontSize || 22;
    const fontCss = getFontFamilyCss(el.fontFamily);
    ctx.font = `500 ${fontSize}px ${fontCss}`;
    ctx.fillStyle = strokeColor;
    ctx.textBaseline = 'top';
    const lines = el.width > 20 ? wrapTextLines(ctx, el.text || '', el.width) : (el.text || '').split('\n');
    const lineHeight = fontSize * 1.25;
    lines.forEach((line, idx) => {
      ctx.fillText(line, el.x, el.y + idx * lineHeight);
    });
  } else if (el.type === 'sticky') {
    drawStickyNote(ctx, el, theme, isEditingText, isPressed);
  } else if (el.type === 'image' && el.imageData) {
    const gifFrame = isGifSource(el.imageData)
      ? getActiveGifFrame(el.imageData, () => onImageLoad?.())
      : null;
    let img: HTMLImageElement | undefined;
    if (!gifFrame) {
      img = imageCache.get(el.imageData);
      if (!img) {
        img = new Image();
        img.src = el.imageData;
        img.onload = () => onImageLoad?.();
        imageCache.set(el.imageData, img);
      }
    }
    ctx.save();
    if (isDoodleTheme(theme)) {
      const off = isPressed ? 1.5 : 4;
      ctx.shadowColor = '#111827';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = off;
      ctx.shadowOffsetY = off;
    }
    if (gifFrame) {
      ctx.drawImage(gifFrame, b.minX, b.minY, Math.max(2, b.width), Math.max(2, b.height));
    } else if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, b.minX, b.minY, Math.max(2, b.width), Math.max(2, b.height));
    } else {
      ctx.strokeStyle = strokeColor;
      ctx.strokeRect(b.minX, b.minY, Math.max(2, b.width), Math.max(2, b.height));
    }
    ctx.restore();
  } else {
    const isShape =
      el.type === 'rectangle' ||
      el.type === 'diamond' ||
      el.type === 'ellipse' ||
      el.type === 'triangle';
    if (isShape) {
      const fillColor = adjustFillForTheme(el.backgroundColor, theme);
      const hasFill = Boolean(fillColor && fillColor !== 'transparent');
      if (el.fillStyle === 'solid' || !hasFill) {
        ctx.save();
        traceCrispShapePath(ctx, el);
        if (hasFill) {
          if (isDoodleTheme(theme)) {
            const off = isPressed ? 2 : 5;
            ctx.shadowColor = '#111827';
            ctx.shadowBlur = 0;
            ctx.shadowOffsetX = off;
            ctx.shadowOffsetY = off;
          }
          ctx.fillStyle = fillColor;
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 0;
        }
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = el.strokeWidth;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        const dash = getStrokeDash(el.strokeStyle, el.strokeWidth);
        ctx.setLineDash(dash || []);
        ctx.stroke();
        ctx.restore();
      } else {
        const drawables = getDrawablesForElement(el, theme);
        for (const d of drawables) {
          rc.draw(d);
        }
      }
      if (!isEditingText) drawShapeLabel(ctx, el, theme);
    } else {
      const drawables = getDrawablesForElement(el, theme);
      for (const d of drawables) {
        rc.draw(d);
      }
      if (!isEditingText && (el.type === 'line' || el.type === 'arrow')) {
        drawConnectorLabel(ctx, el, theme);
      }
    }
  }

  ctx.restore();
};

export const renderScene = (
  canvas: HTMLCanvasElement,
  elements: BoardElement[],
  selectedIds: Set<string>,
  erasingIds: Set<string>,
  editingElementId: string | null,
  hoveredHandle: ResizeHandle | null,
  activeBadge: { x: number; y: number; text: string } | null,
  snapIndicator: Point | null,
  guides: GuideLine[],
  comments: CommentThread[],
  activeCommentId: string | null,
  viewport: Viewport,
  theme: ThemeMode,
  showGrid: boolean,
  marquee: { x: number; y: number; width: number; height: number } | null,
  participants: Participant[],
  selfSocketId: string | null,
  onImageLoad?: () => void,
  pressedElementId: string | null = null,
  laserTrails: LaserTrail[] = []
) => {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const cssWidth = canvas.width / dpr;
  const cssHeight = canvas.height / dpr;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const meta = THEMES[theme] || THEMES.light;
  ctx.fillStyle = meta.canvasBg;
  ctx.fillRect(0, 0, cssWidth, cssHeight);

  if (showGrid) {
    const gridSpacing = 20 * viewport.zoom;
    if (gridSpacing >= 7) {
      const offsetX = ((viewport.x % gridSpacing) + gridSpacing) % gridSpacing;
      const offsetY = ((viewport.y % gridSpacing) + gridSpacing) % gridSpacing;
      if (meta.gridStyle === 'lines') {
        ctx.strokeStyle = meta.gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let gx = offsetX; gx < cssWidth; gx += gridSpacing) {
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, cssHeight);
        }
        for (let gy = offsetY; gy < cssHeight; gy += gridSpacing) {
          ctx.moveTo(0, gy);
          ctx.lineTo(cssWidth, gy);
        }
        ctx.stroke();
      } else {
        ctx.save();
        ctx.strokeStyle = meta.gridColor;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.setLineDash([0.5, Math.max(1, gridSpacing - 0.5)]);
        ctx.beginPath();
        for (let gy = offsetY; gy < cssHeight; gy += gridSpacing) {
          ctx.moveTo(offsetX - 0.25, gy);
          ctx.lineTo(cssWidth + gridSpacing, gy);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  ctx.translate(viewport.x, viewport.y);
  ctx.scale(viewport.zoom, viewport.zoom);

  const rc = rough.canvas(canvas);
  const cullPad = 140 / Math.max(0.1, viewport.zoom);
  const viewMinX = -viewport.x / viewport.zoom - cullPad;
  const viewMinY = -viewport.y / viewport.zoom - cullPad;
  const viewMaxX = (cssWidth - viewport.x) / viewport.zoom + cullPad;
  const viewMaxY = (cssHeight - viewport.y) / viewport.zoom + cullPad;

  for (const el of elements) {
    if (el.id !== editingElementId) {
      const b = getElementBounds(el);
      if (
        b.maxX < viewMinX ||
        b.minX > viewMaxX ||
        b.maxY < viewMinY ||
        b.minY > viewMaxY
      ) {
        continue;
      }
    }
    drawElementOnCanvas(
      ctx,
      rc,
      el,
      theme,
      erasingIds.has(el.id),
      onImageLoad,
      el.id === editingElementId,
      el.id === pressedElementId
    );
  }

  // Smart alignment guide lines
  if (guides.length > 0) {
    ctx.save();
    ctx.strokeStyle = '#ec4899';
    ctx.lineWidth = 1.2 / viewport.zoom;
    ctx.setLineDash([4 / viewport.zoom, 3 / viewport.zoom]);
    for (const g of guides) {
      ctx.beginPath();
      if (g.axis === 'x') {
        ctx.moveTo(g.pos, g.start);
        ctx.lineTo(g.pos, g.end);
      } else {
        ctx.moveTo(g.start, g.pos);
        ctx.lineTo(g.end, g.pos);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Selection outlines & resize/rotation handles (skip open DOM text editor to prevent double outline)
  if (selectedIds.size > 0) {
    const selectedElements = elements.filter(
      (el) => selectedIds.has(el.id) && !el.hidden && !(el.id === editingElementId && el.type === 'text')
    );
    for (const el of selectedElements) {
      drawSelectionOutline(ctx, el, viewport.zoom, selectedElements.length === 1, hoveredHandle);
    }

    if (selectedElements.length > 1) {
      const group = getSceneBounds(selectedElements);
      const pad = 8 / viewport.zoom;
      ctx.save();
      ctx.strokeStyle = 'rgba(99, 102, 241, 0.65)';
      ctx.lineWidth = 1.2 / viewport.zoom;
      ctx.setLineDash([4 / viewport.zoom, 4 / viewport.zoom]);
      ctx.strokeRect(
        group.minX - pad,
        group.minY - pad,
        group.width + pad * 2,
        group.height + pad * 2
      );
      ctx.restore();
    }
  }

  // Live Dimension / Angle Badge while drawing, resizing, or rotating
  if (activeBadge) {
    ctx.save();
    ctx.translate(activeBadge.x, activeBadge.y);
    ctx.scale(1 / viewport.zoom, 1 / viewport.zoom);
    ctx.font = '600 11px JetBrains Mono, monospace';
    const w = ctx.measureText(activeBadge.text).width + 14;
    ctx.fillStyle = isDoodleTheme(theme) ? '#111827' : isDarkTheme(theme) ? '#0ea5e9' : '#4f46e5';
    ctx.beginPath();
    ctx.roundRect(-w / 2, 10, w, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(activeBadge.text, 0, 21);
    ctx.restore();
  }

  // Snap anchor indicator for connectors
  if (snapIndicator) {
    ctx.save();
    ctx.strokeStyle = '#6366f1';
    ctx.fillStyle = 'rgba(99, 102, 241, 0.25)';
    ctx.lineWidth = 2 / viewport.zoom;
    ctx.beginPath();
    ctx.arc(snapIndicator.x, snapIndicator.y, 7 / viewport.zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Marquee selection box
  if (marquee) {
    ctx.save();
    ctx.strokeStyle = '#6366f1';
    ctx.fillStyle = 'rgba(99, 102, 241, 0.1)';
    ctx.lineWidth = 1.2 / viewport.zoom;
    ctx.fillRect(marquee.x, marquee.y, marquee.width, marquee.height);
    ctx.strokeRect(marquee.x, marquee.y, marquee.width, marquee.height);
    ctx.restore();
  }

  // Comment Pins on Canvas
  for (const c of comments) {
    drawCommentPin(ctx, c, c.id === activeCommentId, viewport.zoom);
  }

  // Ephemeral Laser Pointer Trails
  if (laserTrails.length > 0) {
    drawLaserTrails(ctx, laserTrails, viewport.zoom);
  }

  // Remote collaborator cursors
  for (const p of participants) {
    if (p.socketId === selfSocketId || !p.cursor) continue;
    drawCollaboratorCursor(ctx, p, viewport.zoom);
  }

  ctx.restore();
};

const drawLaserTrails = (
  ctx: CanvasRenderingContext2D,
  trails: LaserTrail[],
  zoom: number
) => {
  const now = Date.now();
  const maxAge = 950;

  for (const trail of trails) {
    const fresh = trail.points.filter((pt) => now - pt.t < maxAge);
    if (fresh.length === 0) continue;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const laserColor = trail.color || '#ef4444';

    for (let i = 1; i < fresh.length; i++) {
      const p0 = fresh[i - 1];
      const p1 = fresh[i];
      const age = Math.max(0, now - p1.t);
      const life = Math.max(0, Math.min(1, 1 - age / maxAge));
      if (life <= 0.01) continue;

      ctx.globalAlpha = life * 0.85;
      ctx.shadowColor = laserColor;
      ctx.shadowBlur = 12 / zoom;
      ctx.strokeStyle = laserColor;
      ctx.lineWidth = (5.5 * life + 1.5) / zoom;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.globalAlpha = life * 0.95;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = (2 * life) / zoom;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }

    const tip = fresh[fresh.length - 1];
    const tipAge = Math.max(0, now - tip.t);
    const tipLife = Math.max(0, Math.min(1, 1 - tipAge / maxAge));
    if (tipLife > 0.05) {
      ctx.globalAlpha = tipLife;
      ctx.shadowColor = laserColor;
      ctx.shadowBlur = 14 / zoom;
      ctx.fillStyle = laserColor;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, (5.5 * tipLife + 2) / zoom, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, (2.2 * tipLife + 1) / zoom, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
};

export const renderLaserOverlay = (
  canvas: HTMLCanvasElement,
  viewport: Viewport,
  trails: LaserTrail[],
  hoverPoint: Point | null
) => {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (trails.length === 0 && !hoverPoint) {
    ctx.restore();
    return;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.translate(viewport.x, viewport.y);
  ctx.scale(viewport.zoom, viewport.zoom);

  if (trails.length > 0) {
    drawLaserTrails(ctx, trails, viewport.zoom);
  }

  if (hoverPoint) {
    const z = viewport.zoom;
    ctx.save();
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 14 / z;
    ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
    ctx.beginPath();
    ctx.arc(hoverPoint.x, hoverPoint.y, 10 / z, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(hoverPoint.x, hoverPoint.y, 5.5 / z, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(hoverPoint.x, hoverPoint.y, 2 / z, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
};

const drawCommentPin = (
  ctx: CanvasRenderingContext2D,
  comment: CommentThread,
  isActive: boolean,
  zoom: number
) => {
  const s = 1 / zoom;
  ctx.save();
  ctx.translate(comment.x, comment.y);
  ctx.scale(s, s);

  const bg = comment.resolved ? '#94a3b8' : comment.authorColor || '#6366f1';
  ctx.fillStyle = bg;
  ctx.strokeStyle = isActive ? '#ffffff' : 'rgba(255,255,255,0.85)';
  ctx.lineWidth = isActive ? 3 : 2;
  ctx.shadowColor = 'rgba(0,0,0,0.22)';
  ctx.shadowBlur = 6;

  ctx.beginPath();
  ctx.arc(0, -14, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 11px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(comment.authorName.slice(0, 1).toUpperCase(), 0, -14);

  ctx.restore();
};

const drawSelectionOutline = (
  ctx: CanvasRenderingContext2D,
  el: BoardElement,
  zoom: number,
  showHandles: boolean,
  hoveredHandle: ResizeHandle | null
) => {
  ctx.save();
  ctx.strokeStyle = el.locked ? '#f59e0b' : '#6366f1';
  ctx.lineWidth = 1.5 / zoom;

  if ((el.type === 'line' || el.type === 'arrow') && el.points && el.points.length >= 2) {
    const p0 = el.points[0];
    const p1 = el.points[el.points.length - 1];
    const x1 = el.x + p0.x;
    const y1 = el.y + p0.y;
    const x2 = el.x + p1.x;
    const y2 = el.y + p1.y;
    if (showHandles && !el.locked) {
      drawHandleCircle(ctx, x1, y1, zoom, hoveredHandle === 'start');
      drawHandleCircle(ctx, x2, y2, zoom, hoveredHandle === 'end');
      if (el.connectorType === 'curved') {
        const mid = getCurvedMidpointOnCurve(x1, y1, x2, y2, el.curveOffset);
        drawCurveModifierDot(ctx, mid.x, mid.y, zoom, hoveredHandle === 'curve');
      }
    }
    ctx.restore();
    return;
  }

  const b = getElementBounds(el);
  if (el.angle && el.type !== 'freedraw') {
    const cx = b.minX + b.width / 2;
    const cy = b.minY + b.height / 2;
    ctx.translate(cx, cy);
    ctx.rotate(el.angle);
    ctx.translate(-cx, -cy);
  }

  const pad = 4 / zoom;
  const x1 = b.minX - pad;
  const y1 = b.minY - pad;
  const w = b.width + pad * 2;
  const h = b.height + pad * 2;

  ctx.setLineDash([5 / zoom, 4 / zoom]);
  ctx.strokeRect(x1, y1, w, h);
  ctx.setLineDash([]);

  if (showHandles && el.type !== 'freedraw' && !el.locked) {
    const mx = x1 + w / 2;
    const my = y1 + h / 2;
    const pts: { id: ResizeHandle; x: number; y: number }[] = [
      { id: 'nw', x: x1, y: y1 },
      { id: 'n', x: mx, y: y1 },
      { id: 'ne', x: x1 + w, y: y1 },
      { id: 'e', x: x1 + w, y: my },
      { id: 'se', x: x1 + w, y: y1 + h },
      { id: 's', x: mx, y: y1 + h },
      { id: 'sw', x: x1, y: y1 + h },
      { id: 'w', x: x1, y: my },
    ];
    for (const hnd of pts) {
      drawHandleSquare(ctx, hnd.x, hnd.y, zoom, hoveredHandle === hnd.id);
    }

    const rotY = y1 - 22 / zoom;
    ctx.beginPath();
    ctx.moveTo(mx, y1);
    ctx.lineTo(mx, rotY);
    ctx.stroke();
    drawHandleCircle(ctx, mx, rotY, zoom, hoveredHandle === 'rotate');
  }

  ctx.restore();
};

const drawHandleSquare = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  zoom: number,
  active: boolean
) => {
  const size = (active ? 10 : 8) / zoom;
  ctx.fillStyle = active ? '#6366f1' : '#ffffff';
  ctx.strokeStyle = active ? '#ffffff' : '#6366f1';
  ctx.lineWidth = 1.6 / zoom;
  ctx.fillRect(x - size / 2, y - size / 2, size, size);
  ctx.strokeRect(x - size / 2, y - size / 2, size, size);
};

const drawHandleCircle = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  zoom: number,
  active: boolean
) => {
  const r = (active ? 6.5 : 5) / zoom;
  ctx.fillStyle = active ? '#6366f1' : '#ffffff';
  ctx.strokeStyle = active ? '#ffffff' : '#6366f1';
  ctx.lineWidth = 1.6 / zoom;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
};

const drawCurveModifierDot = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  zoom: number,
  active: boolean
) => {
  const r = (active ? 7 : 5.5) / zoom;
  ctx.fillStyle = active ? '#ec4899' : '#6366f1';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2 / zoom;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
};

const drawCollaboratorCursor = (
  ctx: CanvasRenderingContext2D,
  participant: Participant,
  zoom: number
) => {
  if (!participant.cursor) return;
  const { x, y } = participant.cursor;
  const s = 1 / zoom;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  ctx.fillStyle = participant.color || '#6366f1';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 17);
  ctx.lineTo(5, 13);
  ctx.lineTo(12, 13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const label = `${participant.name}${participant.role === 'viewer' ? ' (View)' : ''}`;
  ctx.font = '600 11px Inter, sans-serif';
  const metrics = ctx.measureText(label);
  const padX = 7;
  const boxW = metrics.width + padX * 2;
  const boxH = 20;

  ctx.fillStyle = participant.color || '#6366f1';
  ctx.beginPath();
  ctx.roundRect(10, 14, boxW, boxH, 6);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 10 + padX, 14 + boxH / 2);

  ctx.restore();
};
