import React, { useState } from 'react';
import { FontFamily, ResizeHandle, ThemeMode } from '../types/board';
import { getFontFamilyCss } from '../utils/render';
import { isDoodleTheme, THEMES } from '../utils/themes';

export interface ActiveTextDraft {
  id: string;
  mode: 'text' | 'shape';
  x: number;
  y: number;
  boxWidth?: number;
  boxHeight?: number;
  angle?: number;
  fontSize: number;
  fontFamily: FontFamily;
  strokeColor: string;
  value: string;
  isNew: boolean;
}

export interface TextEditorScreenMetrics {
  left: number;
  top: number;
  width: number;
  height: number;
  fontSize: number;
  lineHeightPx: number;
}

interface UnifiedTextBoxEditorProps {
  draft: ActiveTextDraft;
  metrics: TextEditorScreenMetrics;
  zoom: number;
  theme: ThemeMode;
  textAreaRef: React.RefObject<HTMLTextAreaElement | null>;
  onChangeDraft: (updater: (prev: ActiveTextDraft) => ActiveTextDraft) => void;
  onCommit: () => void;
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

export const UnifiedTextBoxEditor: React.FC<UnifiedTextBoxEditorProps> = ({
  draft,
  metrics,
  zoom,
  theme,
  textAreaRef,
  onChangeDraft,
  onCommit,
}) => {
  const [liveBadge, setLiveBadge] = useState<string | null>(null);

  const inkColor =
    draft.strokeColor.toLowerCase() === '#1e1e1e'
      ? (THEMES[theme] || THEMES.light).defaultInk
      : draft.strokeColor;

  if (draft.mode === 'shape') {
    return (
      <textarea
        ref={textAreaRef}
        value={draft.value}
        onChange={(e) => onChangeDraft((prev) => ({ ...prev, value: e.target.value }))}
        onBlur={onCommit}
        onKeyDown={(e) => {
          if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
            e.preventDefault();
            onCommit();
          }
        }}
        wrap="soft"
        style={{
          left: `${metrics.left}px`,
          top: `${metrics.top}px`,
          width: `${metrics.width}px`,
          height: `${metrics.height}px`,
          fontSize: `${metrics.fontSize}px`,
          lineHeight: `${metrics.lineHeightPx}px`,
          fontFamily: getFontFamilyCss(draft.fontFamily),
          textAlign: 'center',
          color: inkColor,
        }}
        className="fixed z-40 bg-transparent border border-dashed border-indigo-500/55 rounded-xs p-0 m-0 outline-none resize-none overflow-hidden"
      />
    );
  }

  const isDoodle = isDoodleTheme(theme);
  const accentStroke = isDoodle ? '#111827' : '#6366f1';
  const pad = 4;
  const frameW = metrics.width + pad * 2;
  const frameH = metrics.height + pad * 2;
  const angle = draft.angle || 0;

  const startMove = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = draft.x;
    const origY = draft.y;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / zoom;
      const dy = (ev.clientY - startY) / zoom;
      onChangeDraft((prev) => ({ ...prev, x: origX + dx, y: origY + dy }));
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.setTimeout(() => textAreaRef.current?.focus(), 0);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResize = (handle: ResizeHandle, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = draft.x;
    const origY = draft.y;
    const origW = Math.max(32, draft.boxWidth || metrics.width / zoom);
    const origH = Math.max(16, metrics.height / zoom);
    const origFont = draft.fontSize;
    const hasCustomW = Boolean(draft.boxWidth);

    const onMove = (ev: PointerEvent) => {
      const rawDx = (ev.clientX - startClientX) / zoom;
      const rawDy = (ev.clientY - startClientY) / zoom;
      const cos = Math.cos(-angle);
      const sin = Math.sin(-angle);
      const dx = rawDx * cos - rawDy * sin;
      const dy = rawDx * sin + rawDy * cos;

      if (handle === 'e' || handle === 'w') {
        const nextW = handle === 'w' ? Math.max(32, origW - dx) : Math.max(32, origW + dx);
        const nextX = handle === 'w' ? origX + (origW - nextW) : origX;
        setLiveBadge(`${Math.round(nextW)}px width`);
        onChangeDraft((prev) => ({
          ...prev,
          x: nextX,
          boxWidth: nextW,
        }));
        return;
      }

      let nextW = origW;
      let nextH = origH;
      if (handle.includes('w')) nextW = Math.max(24, origW - dx);
      if (handle.includes('e')) nextW = Math.max(24, origW + dx);
      if (handle.includes('n')) nextH = Math.max(14, origH - dy);
      if (handle.includes('s')) nextH = Math.max(14, origH + dy);

      const sx = nextW / origW;
      const sy = nextH / origH;
      const rawScale =
        handle === 'n' || handle === 's'
          ? sy
          : Math.abs(sx - 1) >= Math.abs(sy - 1)
            ? sx
            : sy;
      const scale = Math.max(0.2, Math.min(8, rawScale));
      const nextFont = Math.round(Math.max(10, Math.min(200, origFont * scale)) * 10) / 10;
      const ratio = nextFont / origFont;
      const scaledW = Math.max(32, origW * ratio);
      const scaledH = Math.max(16, origH * ratio);

      setLiveBadge(`${Math.round(nextFont)}px`);
      onChangeDraft((prev) => ({
        ...prev,
        x: handle.includes('w') ? origX + (origW - scaledW) : origX,
        y: handle.includes('n') ? origY + (origH - scaledH) : origY,
        boxWidth: hasCustomW ? scaledW : prev.boxWidth,
        fontSize: nextFont,
      }));
    };

    const onUp = () => {
      setLiveBadge(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.setTimeout(() => textAreaRef.current?.focus(), 0);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startRotate = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const cx = metrics.left + metrics.width / 2;
    const cy = metrics.top + metrics.height / 2;
    const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx);
    const origAngle = angle;

    const onMove = (ev: PointerEvent) => {
      const curr = Math.atan2(ev.clientY - cy, ev.clientX - cx);
      let nextAngle = origAngle + (curr - startAngle);
      if (ev.shiftKey) {
        const step = Math.PI / 12;
        nextAngle = Math.round(nextAngle / step) * step;
      }
      const deg = Math.round(((nextAngle * 180) / Math.PI + 360) % 360);
      setLiveBadge(`${deg}°`);
      onChangeDraft((prev) => ({ ...prev, angle: nextAngle }));
    };

    const onUp = () => {
      setLiveBadge(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.setTimeout(() => textAreaRef.current?.focus(), 0);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handles: { id: ResizeHandle; style: React.CSSProperties }[] = [
    { id: 'nw', style: { left: -4, top: -4 } },
    { id: 'n', style: { left: '50%', top: -4, transform: 'translateX(-50%)' } },
    { id: 'ne', style: { right: -4, top: -4 } },
    { id: 'e', style: { right: -4, top: '50%', transform: 'translateY(-50%)' } },
    { id: 'se', style: { right: -4, bottom: -4 } },
    { id: 's', style: { left: '50%', bottom: -4, transform: 'translateX(-50%)' } },
    { id: 'sw', style: { left: -4, bottom: -4 } },
    { id: 'w', style: { left: -4, top: '50%', transform: 'translateY(-50%)' } },
  ];

  return (
    <div
      style={{
        left: `${metrics.left - pad}px`,
        top: `${metrics.top - pad}px`,
        width: `${frameW}px`,
        height: `${frameH}px`,
        transform: angle ? `rotate(${angle}rad)` : undefined,
        transformOrigin: 'center center',
        border: `1.5px dashed ${accentStroke}`,
      }}
      className="fixed z-40 pointer-events-none select-none"
    >
      {/* Draggable perimeter hit edges so user can move the open textbox immediately */}
      <div
        onPointerDown={startMove}
        title="Drag border to move text"
        className="pointer-events-auto absolute -top-2 left-2 right-2 h-2.5 cursor-move"
      />
      <div
        onPointerDown={startMove}
        title="Drag border to move text"
        className="pointer-events-auto absolute -bottom-2 left-2 right-2 h-2.5 cursor-move"
      />
      <div
        onPointerDown={startMove}
        title="Drag border to move text"
        className="pointer-events-auto absolute top-2 bottom-2 -left-2 w-2.5 cursor-move"
      />
      <div
        onPointerDown={startMove}
        title="Drag border to move text"
        className="pointer-events-auto absolute top-2 bottom-2 -right-2 w-2.5 cursor-move"
      />

      {/* Top Rotation Knob */}
      <div
        style={{ left: '50%', top: -22, transform: 'translateX(-50%)', backgroundColor: accentStroke }}
        className="absolute w-[1.5px] h-[22px] pointer-events-none"
      />
      <div
        onPointerDown={startRotate}
        title="Drag to rotate (Shift snaps 15°)"
        style={{
          left: '50%',
          top: -27,
          transform: 'translateX(-50%)',
          border: `1.6px solid ${accentStroke}`,
          backgroundColor: isDoodle ? '#fde047' : '#ffffff',
        }}
        className="pointer-events-auto absolute w-2.5 h-2.5 rounded-full cursor-grab active:cursor-grabbing hover:scale-125 transition-transform"
      />

      {/* 8 Square Resize Handles */}
      {handles.map((h) => (
        <div
          key={h.id}
          onPointerDown={(e) => startResize(h.id, e)}
          style={{
            ...h.style,
            cursor: HANDLE_CURSORS[h.id],
            border: `1.6px solid ${accentStroke}`,
            backgroundColor: isDoodle ? '#fde047' : '#ffffff',
          }}
          className="pointer-events-auto absolute w-2.5 h-2.5 hover:scale-125 transition-transform"
        />
      ))}

      {/* Single Clean Textarea (no inner duplicate border!) */}
      <textarea
        ref={textAreaRef}
        value={draft.value}
        onChange={(e) => onChangeDraft((prev) => ({ ...prev, value: e.target.value }))}
        onBlur={onCommit}
        onKeyDown={(e) => {
          if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
            e.preventDefault();
            onCommit();
          }
        }}
        wrap={draft.boxWidth ? 'soft' : 'off'}
        style={{
          left: `${pad}px`,
          top: `${pad}px`,
          width: `${metrics.width}px`,
          height: `${metrics.height}px`,
          fontSize: `${metrics.fontSize}px`,
          lineHeight: `${metrics.lineHeightPx}px`,
          fontFamily: getFontFamilyCss(draft.fontFamily),
          textAlign: 'left',
          color: inkColor,
        }}
        className="pointer-events-auto absolute bg-transparent border-0 p-0 m-0 outline-none resize-none overflow-hidden"
      />

      {liveBadge && (
        <div
          style={{ backgroundColor: accentStroke }}
          className="absolute left-1/2 -translate-x-1/2 -bottom-7 px-2 py-0.5 rounded-md text-white text-[11px] font-mono-ui font-semibold whitespace-nowrap"
        >
          {liveBadge}
        </div>
      )}
    </div>
  );
};
