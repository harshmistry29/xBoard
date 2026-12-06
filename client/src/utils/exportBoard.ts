import rough from 'roughjs';
import { getStroke } from 'perfect-freehand';
import { BoardElement, ThemeMode } from '../types/board';
import {
  getCurvedControlPoint,
  getElbowPoints,
  getElementBounds,
  getSceneBounds,
} from './geometry';
import { adjustColorForTheme, drawElementOnCanvas, getFontFamilyCss, getStrokeDash, wrapTextLines } from './render';
import { adjustFillForTheme, isColorDark, THEMES } from './themes';

const renderElementsToOffscreenCanvas = (
  elements: BoardElement[],
  theme: ThemeMode,
  scale = 2,
  region?: { x: number; y: number; width: number; height: number }
): HTMLCanvasElement | null => {
  const visible = elements.filter((el) => !el.hidden);
  if (visible.length === 0 && !region) return null;

  const target = region
    ? {
        minX: region.x,
        minY: region.y,
        width: Math.max(10, region.width),
        height: Math.max(10, region.height),
      }
    : (() => {
        const pad = 40;
        const b = getSceneBounds(visible);
        return {
          minX: b.minX - pad,
          minY: b.minY - pad,
          width: b.width + pad * 2,
          height: b.height + pad * 2,
        };
      })();

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(2, Math.round(target.width * scale));
  canvas.height = Math.max(2, Math.round(target.height * scale));

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(scale, scale);
  ctx.fillStyle = (THEMES[theme] || THEMES.light).canvasBg;
  ctx.fillRect(0, 0, target.width, target.height);
  ctx.translate(-target.minX, -target.minY);

  const rc = rough.canvas(canvas);
  for (const el of visible) {
    drawElementOnCanvas(ctx, rc, el, theme);
  }
  return canvas;
};

export const generateThumbnailDataUrl = (elements: BoardElement[], theme: ThemeMode): string => {
  const visible = elements.filter((el) => !el.hidden);
  if (visible.length === 0) return '';
  const source = renderElementsToOffscreenCanvas(visible, theme, 1);
  if (!source) return '';

  const thumbW = 360;
  const thumbH = 220;
  const thumb = document.createElement('canvas');
  thumb.width = thumbW;
  thumb.height = thumbH;
  const ctx = thumb.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = (THEMES[theme] || THEMES.light).canvasBg;
  ctx.fillRect(0, 0, thumbW, thumbH);

  const scale = Math.min(thumbW / source.width, thumbH / source.height);
  const dw = source.width * scale;
  const dh = source.height * scale;
  ctx.drawImage(source, (thumbW - dw) / 2, (thumbH - dh) / 2, dw, dh);
  return thumb.toDataURL('image/png', 0.8);
};

export const exportToPNG = (elements: BoardElement[], theme: ThemeMode, filename = 'xboard-sketch.png') => {
  const canvas = renderElementsToOffscreenCanvas(elements, theme);
  if (!canvas) return;
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
};

export const exportRegionToPNG = (
  elements: BoardElement[],
  region: { x: number; y: number; width: number; height: number },
  theme: ThemeMode,
  filename = `xboard-capture-${Date.now()}.png`
): boolean => {
  const canvas = renderElementsToOffscreenCanvas(elements, theme, 2, region);
  if (!canvas) return false;
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
  return true;
};

export const exportToPDF = async (
  elements: BoardElement[],
  theme: ThemeMode,
  filename = 'xboard-sketch.pdf'
) => {
  const canvas = renderElementsToOffscreenCanvas(elements, theme, 2);
  if (!canvas) return;

  const { jsPDF } = await import('jspdf');
  const orientation = canvas.width >= canvas.height ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'px',
    format: [canvas.width / 2, canvas.height / 2],
  });
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, canvas.width / 2, canvas.height / 2);
  pdf.save(filename);
};

export const copyPNGToClipboard = async (
  elements: BoardElement[],
  theme: ThemeMode
): Promise<boolean> => {
  const canvas = renderElementsToOffscreenCanvas(elements, theme);
  if (!canvas || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    return false;
  }
  return new Promise<boolean>((resolve) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        resolve(false);
        return;
      }
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        resolve(true);
      } catch {
        resolve(false);
      }
    }, 'image/png');
  });
};

export const exportToSVG = (elements: BoardElement[], theme: ThemeMode, filename = 'xboard-sketch.svg') => {
  const visible = elements.filter((el) => !el.hidden);
  if (visible.length === 0) return;

  const pad = 40;
  const bounds = getSceneBounds(visible);
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');

  const w = Math.ceil(bounds.width + pad * 2);
  const h = Math.ceil(bounds.height + pad * 2);
  svg.setAttribute('xmlns', svgNS);
  svg.setAttribute('width', String(w));
  svg.setAttribute('height', String(h));
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);

  const bg = document.createElementNS(svgNS, 'rect');
  bg.setAttribute('width', String(w));
  bg.setAttribute('height', String(h));
  bg.setAttribute('fill', (THEMES[theme] || THEMES.light).canvasBg);
  svg.appendChild(bg);

  const g = document.createElementNS(svgNS, 'g');
  g.setAttribute('transform', `translate(${-bounds.minX + pad}, ${-bounds.minY + pad})`);
  svg.appendChild(g);

  const rs = rough.svg(svg);

  for (const el of visible) {
    const strokeColor = adjustColorForTheme(el.strokeColor, theme);
    const fillColor = adjustFillForTheme(el.backgroundColor, theme);
    const hasFill = Boolean(fillColor && fillColor !== 'transparent');
    const opts = {
      seed: el.seed,
      stroke: strokeColor,
      strokeWidth: el.strokeWidth,
      roughness: el.roughness,
      bowing: el.roughness >= 1.2 ? 1.45 : 0.85,
      maxRandomnessOffset: el.roughness >= 1.2 ? 1.45 : 1.1,
      curveFitting: 0.94,
      hachureAngle: -41,
      disableMultiStroke: el.roughness <= 1.15,
      fill: hasFill ? fillColor : undefined,
      fillStyle: el.fillStyle,
      strokeLineDash: getStrokeDash(el.strokeStyle, el.strokeWidth),
    };

    const wrapper = document.createElementNS(svgNS, 'g');
    wrapper.setAttribute('opacity', String(Math.max(0.05, Math.min(1, el.opacity / 100))));

    const b = getElementBounds(el);
    if (el.angle && el.type !== 'line' && el.type !== 'arrow' && el.type !== 'freedraw') {
      const cx = b.minX + b.width / 2;
      const cy = b.minY + b.height / 2;
      wrapper.setAttribute('transform', `rotate(${(el.angle * 180) / Math.PI} ${cx} ${cy})`);
    }

    if (el.type === 'rectangle') {
      wrapper.appendChild(rs.rectangle(b.minX, b.minY, Math.max(2, b.width), Math.max(2, b.height), opts));
    } else if (el.type === 'sticky') {
      const rect = document.createElementNS(svgNS, 'rect');
      rect.setAttribute('x', String(b.minX));
      rect.setAttribute('y', String(b.minY));
      rect.setAttribute('width', String(Math.max(2, b.width)));
      rect.setAttribute('height', String(Math.max(2, b.height)));
      rect.setAttribute('fill', hasFill ? el.backgroundColor : '#fef08a');
      rect.setAttribute('rx', '4');
      wrapper.appendChild(rect);
    } else if (el.type === 'ellipse') {
      wrapper.appendChild(
        rs.ellipse(b.minX + b.width / 2, b.minY + b.height / 2, Math.max(2, b.width), Math.max(2, b.height), opts)
      );
    } else if (el.type === 'diamond') {
      const cx = b.minX + b.width / 2;
      const cy = b.minY + b.height / 2;
      wrapper.appendChild(
        rs.polygon(
          [
            [cx, b.minY],
            [b.maxX, cy],
            [cx, b.maxY],
            [b.minX, cy],
          ],
          opts
        )
      );
    } else if (el.type === 'triangle') {
      const cx = b.minX + b.width / 2;
      wrapper.appendChild(
        rs.polygon(
          [
            [cx, b.minY],
            [b.maxX, b.maxY],
            [b.minX, b.maxY],
          ],
          opts
        )
      );
    } else if (el.type === 'line' || el.type === 'arrow') {
      const pts = el.points || [{ x: 0, y: 0 }, { x: el.width, y: el.height }];
      const x1 = el.x + pts[0].x;
      const y1 = el.y + pts[0].y;
      const x2 = el.x + pts[pts.length - 1].x;
      const y2 = el.y + pts[pts.length - 1].y;
      let tailX = x1;
      let tailY = y1;

      if (el.connectorType === 'elbow') {
        const ep = getElbowPoints(x1, y1, x2, y2);
        wrapper.appendChild(rs.linearPath(ep.map((p) => [p.x, p.y]), { ...opts, fill: undefined }));
        tailX = ep[ep.length - 2].x;
        tailY = ep[ep.length - 2].y;
      } else if (el.connectorType === 'curved') {
        const cp = getCurvedControlPoint(x1, y1, x2, y2, el.curveOffset);
        wrapper.appendChild(rs.path(`M ${x1} ${y1} Q ${cp.x} ${cp.y} ${x2} ${y2}`, { ...opts, fill: undefined }));
        tailX = cp.x;
        tailY = cp.y;
      } else {
        wrapper.appendChild(rs.line(x1, y1, x2, y2, { ...opts, fill: undefined }));
      }

      if (el.type === 'arrow' && Math.hypot(x2 - tailX, y2 - tailY) > 4) {
        const angle = Math.atan2(y2 - tailY, x2 - tailX);
        const headLen = Math.min(20, Math.max(10, Math.hypot(x2 - tailX, y2 - tailY) * 0.22));
        const spread = Math.PI / 6.5;
        wrapper.appendChild(
          rs.line(x2, y2, x2 - headLen * Math.cos(angle - spread), y2 - headLen * Math.sin(angle - spread), {
            ...opts,
            strokeLineDash: undefined,
            roughness: Math.min(0.6, el.roughness),
            seed: el.seed + 1,
          })
        );
        wrapper.appendChild(
          rs.line(x2, y2, x2 - headLen * Math.cos(angle + spread), y2 - headLen * Math.sin(angle + spread), {
            ...opts,
            strokeLineDash: undefined,
            roughness: Math.min(0.6, el.roughness),
            seed: el.seed + 2,
          })
        );
      }
    } else if (el.type === 'freedraw') {
      const pts = (el.points || []).map((p) => [el.x + p.x, el.y + p.y]);
      const outline = getStroke(pts, {
        size: el.strokeWidth * 2.6 + 2,
        thinning: 0.45,
        smoothing: 0.55,
        streamline: 0.5,
      });
      if (outline.length) {
        const d = outline.reduce(
          (acc, [x0, y0], i, arr) => {
            const [x1, y1] = arr[(i + 1) % arr.length];
            acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
            return acc;
          },
          ['M', ...outline[0], 'Q'] as (string | number)[]
        );
        d.push('Z');
        const path = document.createElementNS(svgNS, 'path');
        path.setAttribute('d', d.join(' '));
        path.setAttribute('fill', strokeColor);
        wrapper.appendChild(path);
      }
    } else if (el.type === 'text') {
      const fontSize = el.fontSize || 24;
      const lines = (el.text || '').split('\n');
      lines.forEach((line, idx) => {
        const textEl = document.createElementNS(svgNS, 'text');
        textEl.setAttribute('x', String(el.x));
        textEl.setAttribute('y', String(el.y + fontSize + idx * fontSize * 1.25));
        textEl.setAttribute('fill', strokeColor);
        textEl.setAttribute('font-size', String(fontSize));
        textEl.setAttribute('font-family', getFontFamilyCss(el.fontFamily));
        textEl.textContent = line;
        wrapper.appendChild(textEl);
      });
    } else if (el.type === 'image' && el.imageData) {
      const imageEl = document.createElementNS(svgNS, 'image');
      imageEl.setAttribute('x', String(b.minX));
      imageEl.setAttribute('y', String(b.minY));
      imageEl.setAttribute('width', String(Math.max(2, b.width)));
      imageEl.setAttribute('height', String(Math.max(2, b.height)));
      imageEl.setAttribute('href', el.imageData);
      wrapper.appendChild(imageEl);
    }

    if (
      (el.type === 'rectangle' ||
        el.type === 'diamond' ||
        el.type === 'ellipse' ||
        el.type === 'triangle' ||
        el.type === 'sticky') &&
      el.text?.trim()
    ) {
      const fontSize = el.fontSize || 20;
      const measureCanvas = document.createElement('canvas');
      const mCtx = measureCanvas.getContext('2d');
      let lines = el.text.split('\n');
      if (mCtx) {
        mCtx.font = `500 ${fontSize}px ${getFontFamilyCss(el.fontFamily)}`;
        const padX = el.type === 'diamond' ? b.width * 0.28 : 16;
        lines = wrapTextLines(mCtx, el.text, b.width - padX);
      }
      const lineHeight = fontSize * 1.22;
      const startY = b.minY + b.height / 2 - (lines.length * lineHeight) / 2 + fontSize * 0.35;
      lines.forEach((line, idx) => {
        const textEl = document.createElementNS(svgNS, 'text');
        textEl.setAttribute('x', String(b.minX + b.width / 2));
        textEl.setAttribute('y', String(startY + idx * lineHeight));
        textEl.setAttribute('text-anchor', 'middle');
        textEl.setAttribute(
          'fill',
          el.type === 'sticky'
            ? isColorDark(fillColor)
              ? '#fef9c3'
              : '#1e293b'
            : hasFill && el.fillStyle === 'solid'
              ? isColorDark(fillColor) && isColorDark(strokeColor)
                ? '#f8fafc'
                : !isColorDark(fillColor) && !isColorDark(strokeColor)
                  ? '#111827'
                  : strokeColor
              : strokeColor
        );
        textEl.setAttribute('font-size', String(fontSize));
        textEl.setAttribute('font-family', getFontFamilyCss(el.fontFamily));
        textEl.textContent = line;
        wrapper.appendChild(textEl);
      });
    }

    g.appendChild(wrapper);
  }

  const serializer = new XMLSerializer();
  const blob = new Blob([serializer.serializeToString(svg)], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  link.click();
  URL.revokeObjectURL(url);
};

export const exportToJSON = (elements: BoardElement[], roomKey: string | null) => {
  const payload = {
    type: 'xboard',
    version: 2,
    roomKey: roomKey || 'offline',
    exportedAt: new Date().toISOString(),
    elements,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = `${roomKey ? `xboard-${roomKey}` : 'xboard-local'}.xboard.json`;
  link.href = url;
  link.click();
  URL.revokeObjectURL(url);
};
