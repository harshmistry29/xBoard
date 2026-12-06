import React from 'react';
import { Check, X } from 'lucide-react';
import { ResizeHandle, ThemeMode, Viewport } from '../types/board';
import { worldToScreen } from '../utils/geometry';
import { getDoodleButtonClass, getThemeSurfaceClass, isDoodleTheme } from '../utils/themes';

export interface ScreenshotRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ScreenshotOverlayProps {
  region: ScreenshotRegion;
  viewport: Viewport;
  theme: ThemeMode;
  onChangeRegion: (next: ScreenshotRegion) => void;
  onConfirm: () => void;
  onCancel: () => void;
}

const HANDLE_CURSORS: Record<string, string> = {
  nw: 'nwse-resize',
  n: 'ns-resize',
  ne: 'nesw-resize',
  e: 'ew-resize',
  se: 'nwse-resize',
  s: 'ns-resize',
  sw: 'nesw-resize',
  w: 'ew-resize',
};

export const ScreenshotOverlay: React.FC<ScreenshotOverlayProps> = ({
  region,
  viewport,
  theme,
  onChangeRegion,
  onConfirm,
  onCancel,
}) => {
  const topLeft = worldToScreen(region.x, region.y, viewport);
  const screenW = Math.max(12, region.width * viewport.zoom);
  const screenH = Math.max(12, region.height * viewport.zoom);
  const isDoodle = isDoodleTheme(theme);
  const borderColor = isDoodle ? '#111827' : '#6366f1';

  const startMove = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { ...region };

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / viewport.zoom;
      const dy = (ev.clientY - startY) / viewport.zoom;
      onChangeRegion({
        ...orig,
        x: orig.x + dx,
        y: orig.y + dy,
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResize = (handle: ResizeHandle, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { ...region };
    const minSize = 20 / Math.max(0.25, viewport.zoom);

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / viewport.zoom;
      const dy = (ev.clientY - startY) / viewport.zoom;
      let { x, y, width, height } = orig;

      if (handle.includes('w')) {
        const nextW = Math.max(minSize, orig.width - dx);
        x = orig.x + (orig.width - nextW);
        width = nextW;
      }
      if (handle.includes('e')) {
        width = Math.max(minSize, orig.width + dx);
      }
      if (handle.includes('n')) {
        const nextH = Math.max(minSize, orig.height - dy);
        y = orig.y + (orig.height - nextH);
        height = nextH;
      }
      if (handle.includes('s')) {
        height = Math.max(minSize, orig.height + dy);
      }

      onChangeRegion({ x, y, width, height });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handles: { id: ResizeHandle; style: React.CSSProperties }[] = [
    { id: 'nw', style: { left: -6, top: -6 } },
    { id: 'n', style: { left: '50%', top: -6, transform: 'translateX(-50%)' } },
    { id: 'ne', style: { right: -6, top: -6 } },
    { id: 'e', style: { right: -6, top: '50%', transform: 'translateY(-50%)' } },
    { id: 'se', style: { right: -6, bottom: -6 } },
    { id: 's', style: { left: '50%', bottom: -6, transform: 'translateX(-50%)' } },
    { id: 'sw', style: { left: -6, bottom: -6 } },
    { id: 'w', style: { left: -6, top: '50%', transform: 'translateY(-50%)' } },
  ];

  // Keep Check + Close buttons clamped neatly inside the viewport
  const controlsTop = Math.min(
    window.innerHeight - 64,
    Math.max(70, topLeft.y + screenH + 12)
  );
  const controlsLeft = Math.min(
    window.innerWidth - 68,
    Math.max(68, topLeft.x + screenW / 2)
  );

  return (
    <div className="fixed inset-0 z-40 pointer-events-none select-none">
      {/* Spotlight Dim Mask Outside Capture Rectangle */}
      <div
        style={{ left: 0, top: 0, right: 0, height: Math.max(0, topLeft.y) }}
        className="fixed bg-slate-950/35 pointer-events-none"
      />
      <div
        style={{ left: 0, top: topLeft.y + screenH, right: 0, bottom: 0 }}
        className="fixed bg-slate-950/35 pointer-events-none"
      />
      <div
        style={{
          left: 0,
          top: Math.max(0, topLeft.y),
          width: Math.max(0, topLeft.x),
          height: screenH,
        }}
        className="fixed bg-slate-950/35 pointer-events-none"
      />
      <div
        style={{
          left: topLeft.x + screenW,
          top: Math.max(0, topLeft.y),
          right: 0,
          height: screenH,
        }}
        className="fixed bg-slate-950/35 pointer-events-none"
      />

      {/* Capture Frame + 8 Resize Pointers */}
      <div
        onPointerDown={startMove}
        style={{
          left: `${topLeft.x}px`,
          top: `${topLeft.y}px`,
          width: `${screenW}px`,
          height: `${screenH}px`,
          border: `2px dashed ${borderColor}`,
        }}
        className="fixed pointer-events-auto cursor-move touch-none"
      >
        {/* Dimension Tag */}
        <div
          style={{ backgroundColor: borderColor }}
          className="absolute -top-6 left-0 px-2 py-0.5 rounded-md text-white text-[10px] font-mono-ui font-semibold whitespace-nowrap pointer-events-none"
        >
          {Math.round(region.width)} × {Math.round(region.height)}
        </div>

        {handles.map((h) => (
          <div
            key={h.id}
            onPointerDown={(e) => startResize(h.id, e)}
            style={{
              ...h.style,
              cursor: HANDLE_CURSORS[h.id],
              border: `2px solid ${borderColor}`,
              backgroundColor: isDoodle ? '#fde68a' : '#ffffff',
            }}
            className="pointer-events-auto absolute w-3 h-3 rounded-xs hover:scale-125 transition-transform touch-none"
          />
        ))}
      </div>

      {/* Always-Visible Checkmark (Capture & Download) & Close (Cancel) Buttons */}
      <div
        style={{
          left: `${controlsLeft}px`,
          top: `${controlsTop}px`,
          transform: 'translateX(-50%)',
        }}
        className={`fixed pointer-events-auto flex items-center gap-1.5 p-1.5 rounded-2xl ${getThemeSurfaceClass(
          theme
        )}`}
      >
        <button
          type="button"
          onClick={onConfirm}
          title="Capture & Download Screenshot (Enter)"
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
            isDoodle
              ? getDoodleButtonClass(theme, true)
              : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm active:scale-95 transition-all'
          }`}
        >
          <Check className="w-4 h-4" />
          <span>Save</span>
        </button>
        <button
          type="button"
          onClick={onCancel}
          title="Cancel Screenshot (Esc)"
          className={`p-1.5 rounded-xl cursor-pointer ${getDoodleButtonClass(theme, false)}`}
        >
          <X className="w-4 h-4 text-rose-500" />
        </button>
      </div>
    </div>
  );
};
