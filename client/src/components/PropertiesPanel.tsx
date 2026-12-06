import React, { useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ArrowDownToLine,
  ArrowUpToLine,
  Copy,
  Group,
  Lock,
  Minus,
  Plus,
  SlidersHorizontal,
  Trash2,
  Ungroup,
  Unlock,
  X,
} from 'lucide-react';
import {
  ConnectorType,
  FillStyle,
  FontFamily,
  StrokeStyle,
  StyleOptions,
  ThemeMode,
} from '../types/board';
import {
  THEME_PALETTES,
  adjustFillForTheme,
  adjustStrokeForTheme,
  getDoodleButtonClass,
  getThemeSurfaceClass,
  isDarkTheme,
  isDoodleTheme,
  shiftColorShade,
} from '../utils/themes';

interface PropertiesPanelProps {
  style: StyleOptions;
  onChangeStyle: (patch: Partial<StyleOptions>) => void;
  selectionCount: number;
  isTextActive: boolean;
  isConnectorActive: boolean;
  isRectActive: boolean;
  isStickyActive: boolean;
  hasGroupedSelection: boolean;
  hasLockedSelection: boolean;
  onDuplicate: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onToggleLockElements: () => void;
  onAlign: (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => void;
  onDistribute: (axis: 'horizontal' | 'vertical') => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onDeleteSelected: () => void;
  theme: ThemeMode;
}

export const PropertiesPanel: React.FC<PropertiesPanelProps> = ({
  style,
  onChangeStyle,
  selectionCount,
  isTextActive,
  isConnectorActive,
  isRectActive,
  isStickyActive,
  hasGroupedSelection,
  hasLockedSelection,
  onDuplicate,
  onGroup,
  onUngroup,
  onToggleLockElements,
  onAlign,
  onDistribute,
  onBringForward,
  onSendBackward,
  onDeleteSelected,
  theme,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isDark = isDarkTheme(theme);
  const isDoodle = isDoodleTheme(theme);
  const surface = getThemeSurfaceClass(theme);
  const palette = THEME_PALETTES[theme] || THEME_PALETTES.light;
  const effectiveStroke = adjustStrokeForTheme(style.strokeColor, theme);
  const effectiveFill = adjustFillForTheme(style.backgroundColor, theme);

  const handleShiftFillShade = (deltaLightness: number) => {
    const base =
      effectiveFill && effectiveFill !== 'transparent'
        ? effectiveFill
        : palette.fills[1] || '#fde68a';
    onChangeStyle({ backgroundColor: shiftColorShade(base, deltaLightness) });
  };

  const chipIdle = getDoodleButtonClass(theme, false);
  const chipActive = getDoodleButtonClass(theme, true);

  return (
    <>
      {!mobileOpen && (
        <button
          onClick={() => setMobileOpen(true)}
          className={`md:hidden fixed bottom-14 left-3 z-20 flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${surface}`}
          title="Open Shape & Text Styling"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Style</span>
          <span
            className="w-3 h-3 rounded-full border border-slate-500/50"
            style={{
              backgroundColor:
                style.backgroundColor !== 'transparent'
                  ? style.backgroundColor
                  : style.strokeColor,
            }}
          />
        </button>
      )}

      <div
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).tagName !== 'INPUT') e.preventDefault();
        }}
        className={`${
          mobileOpen ? 'fixed inset-x-3 bottom-14 max-h-[46vh]' : 'hidden md:block'
        } md:fixed md:inset-x-auto md:bottom-auto md:left-3 md:top-[74px] z-20 md:w-58 md:max-h-[calc(100vh-134px)] overflow-y-auto rounded-2xl p-3.5 space-y-3 ${surface}`}
      >
        <div className="md:hidden flex items-center justify-between pb-1.5 border-b border-slate-500/15">
          <span className="text-xs font-bold flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Style &amp; Actions
          </span>
          <button
            onClick={() => setMobileOpen(false)}
            className="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      {/* Stroke Color */}
      {!isStickyActive && (
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider opacity-65 mb-1.5">
            Stroke
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {palette.strokes.map((color) => (
              <button
                key={color}
                onClick={() => onChangeStyle({ strokeColor: color })}
                className={`w-6 h-6 rounded-md border transition-all cursor-pointer ${
                  effectiveStroke.toLowerCase() === color.toLowerCase()
                    ? isDoodle
                      ? 'ring-2 ring-neutral-900 ring-offset-2 ring-offset-white scale-110 border-2 border-neutral-900'
                      : isDark
                        ? 'ring-2 ring-sky-400 scale-110 border-slate-900 shadow-sm'
                        : 'ring-2 ring-indigo-500 scale-110 border-white shadow-sm'
                    : isDoodle
                      ? 'border-2 border-neutral-900 hover:scale-105'
                      : isDark
                        ? 'border-slate-600 hover:scale-105'
                        : 'border-slate-300/60 hover:scale-105'
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
            <input
              type="color"
              value={effectiveStroke}
              onChange={(e) => onChangeStyle({ strokeColor: e.target.value })}
              className="w-6 h-6 rounded-md cursor-pointer bg-transparent border-0 p-0"
              title="Custom RGB stroke color"
            />
          </div>
        </div>
      )}

      {/* Background Fill */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider opacity-65">
            {isStickyActive ? 'Note Color' : 'Fill'}
          </div>
          <div className="flex items-center gap-1" title="Adjust fill shade">
            <button
              type="button"
              onClick={() => handleShiftFillShade(-8)}
              title="Darker shade"
              className={`p-1 rounded-md cursor-pointer ${chipIdle}`}
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => handleShiftFillShade(8)}
              title="Lighter shade"
              className={`p-1 rounded-md cursor-pointer ${chipIdle}`}
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {palette.fills.map((color) => {
            if (isStickyActive && color === 'transparent') return null;
            return (
              <button
                key={color}
                onClick={() => onChangeStyle({ backgroundColor: color })}
                className={`w-6 h-6 rounded-md border transition-all cursor-pointer relative overflow-hidden ${
                  effectiveFill.toLowerCase() === color.toLowerCase()
                    ? isDoodle
                      ? 'ring-2 ring-neutral-900 ring-offset-2 ring-offset-white scale-110 border-2 border-neutral-900'
                      : isDark
                        ? 'ring-2 ring-sky-400 scale-110 border-slate-900 shadow-sm'
                        : 'ring-2 ring-indigo-500 scale-110 border-white shadow-sm'
                    : isDoodle
                      ? 'border-2 border-neutral-900 hover:scale-105'
                      : isDark
                        ? 'border-slate-600 hover:scale-105'
                        : 'border-slate-300/60 hover:scale-105'
                }`}
                style={{
                  backgroundColor: color === 'transparent' ? (isDark ? '#1e293b' : '#ffffff') : color,
                }}
              >
                {color === 'transparent' && (
                  <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-rose-500">
                    /
                  </span>
                )}
              </button>
            );
          })}
          <input
            type="color"
            value={
              effectiveFill === 'transparent'
                ? isDark
                  ? '#1e293b'
                  : '#ffffff'
                : effectiveFill
            }
            onChange={(e) => onChangeStyle({ backgroundColor: e.target.value })}
            className="w-6 h-6 rounded-md cursor-pointer bg-transparent border-0 p-0"
            title="Custom RGB fill color"
          />
        </div>
      </div>

      {/* Fill Style */}
      {!isStickyActive && style.backgroundColor !== 'transparent' && (
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider opacity-65 mb-1.5">
            Fill Pattern
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(['hachure', 'cross-hatch', 'solid'] as FillStyle[]).map((fs) => (
              <button
                key={fs}
                onClick={() => onChangeStyle({ fillStyle: fs })}
                className={`text-[11px] py-1 px-1.5 rounded-lg border font-medium capitalize cursor-pointer ${
                  style.fillStyle === fs ? chipActive : chipIdle
                }`}
              >
                {fs === 'cross-hatch' ? 'Cross' : fs}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Connector Type */}
      {isConnectorActive && (
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider opacity-65 mb-1.5">
            Connector Path
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(['straight', 'curved', 'elbow'] as ConnectorType[]).map((ct) => (
              <button
                key={ct}
                onClick={() => onChangeStyle({ connectorType: ct })}
                className={`text-[11px] py-1 rounded-lg border font-medium capitalize cursor-pointer ${
                  style.connectorType === ct ? chipActive : chipIdle
                }`}
              >
                {ct}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Border Radius for Rectangles */}
      {isRectActive && (
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider opacity-65 mb-1.5">
            Edges
          </div>
          <div className="grid grid-cols-2 gap-1">
            {[
              { label: 'Sharp', val: 0 },
              { label: 'Rounded', val: 14 },
            ].map((r) => (
              <button
                key={r.label}
                onClick={() => onChangeStyle({ roundness: r.val })}
                className={`text-[11px] py-1 rounded-lg border font-medium cursor-pointer ${
                  (style.roundness > 0 ? 14 : 0) === r.val ? chipActive : chipIdle
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Stroke Width & Style */}
      {!isStickyActive && (
        <>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider opacity-65 mb-1.5">
              Stroke Width
            </div>
            <div className="grid grid-cols-3 gap-1">
              {[1, 2, 4].map((w) => (
                <button
                  key={w}
                  onClick={() => onChangeStyle({ strokeWidth: w })}
                  className={`py-1.5 rounded-lg border flex items-center justify-center cursor-pointer ${
                    style.strokeWidth === w ? chipActive : chipIdle
                  }`}
                >
                  <span className="w-6 rounded-full bg-current" style={{ height: `${w + 1}px` }} />
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider opacity-65 mb-1.5">
              Stroke Style
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(['solid', 'dashed', 'dotted'] as StrokeStyle[]).map((ss) => (
                <button
                  key={ss}
                  onClick={() => onChangeStyle({ strokeStyle: ss })}
                  className={`text-[11px] py-1 rounded-lg border font-medium capitalize cursor-pointer ${
                    style.strokeStyle === ss ? chipActive : chipIdle
                  }`}
                >
                  {ss}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Text Options */}
      {isTextActive && (
        <>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider opacity-65 mb-1.5">
              Font Family
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(['hand', 'sans', 'mono'] as FontFamily[]).map((ff) => (
                <button
                  key={ff}
                  onClick={() => onChangeStyle({ fontFamily: ff })}
                  className={`text-[11px] py-1 rounded-lg border font-medium capitalize cursor-pointer ${
                    style.fontFamily === ff ? chipActive : chipIdle
                  }`}
                >
                  {ff}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider opacity-65 mb-1.5">
              Font Size
            </div>
            <div className="grid grid-cols-4 gap-1">
              {[16, 20, 28, 40].map((sz) => (
                <button
                  key={sz}
                  onClick={() => onChangeStyle({ fontSize: sz })}
                  className={`text-[11px] py-1 rounded-lg border font-medium cursor-pointer ${
                    style.fontSize === sz ? chipActive : chipIdle
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Opacity */}
      <div>
        <div className="flex justify-between text-[11px] font-semibold uppercase tracking-wider opacity-65 mb-1">
          <span>Opacity</span>
          <span>{style.opacity}%</span>
        </div>
        <input
          type="range"
          min={15}
          max={100}
          step={5}
          value={style.opacity}
          onChange={(e) => onChangeStyle({ opacity: Number(e.target.value) })}
          className={`w-full cursor-pointer ${
            isDoodle ? 'accent-amber-400' : isDark ? 'accent-sky-400' : 'accent-indigo-600'
          }`}
        />
      </div>

      {/* Alignment Tools when 2+ items selected */}
      {selectionCount >= 2 && (
        <div className={`pt-2.5 border-t ${isDark ? 'border-slate-700' : 'border-slate-200'}`}>
          <div className="text-[11px] font-semibold uppercase tracking-wider opacity-65 mb-1.5">
            Align &amp; Distribute
          </div>
          <div className="grid grid-cols-4 gap-1">
            <button onClick={() => onAlign('left')} title="Align Left" className={`p-1.5 rounded-lg border flex justify-center cursor-pointer ${chipIdle}`}>
              <AlignStartVertical className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => onAlign('center')} title="Align Center" className={`p-1.5 rounded-lg border flex justify-center cursor-pointer ${chipIdle}`}>
              <AlignCenterVertical className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => onAlign('right')} title="Align Right" className={`p-1.5 rounded-lg border flex justify-center cursor-pointer ${chipIdle}`}>
              <AlignEndVertical className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onDistribute('horizontal')}
              disabled={selectionCount < 3}
              title="Distribute Horizontally (3+)"
              className={`p-1.5 rounded-lg border flex justify-center cursor-pointer disabled:opacity-35 ${chipIdle}`}
            >
              <AlignHorizontalDistributeCenter className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => onAlign('top')} title="Align Top" className={`p-1.5 rounded-lg border flex justify-center cursor-pointer ${chipIdle}`}>
              <AlignStartHorizontal className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => onAlign('middle')} title="Align Middle" className={`p-1.5 rounded-lg border flex justify-center cursor-pointer ${chipIdle}`}>
              <AlignCenterHorizontal className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => onAlign('bottom')} title="Align Bottom" className={`p-1.5 rounded-lg border flex justify-center cursor-pointer ${chipIdle}`}>
              <AlignEndHorizontal className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onDistribute('vertical')}
              disabled={selectionCount < 3}
              title="Distribute Vertically (3+)"
              className={`p-1.5 rounded-lg border flex justify-center cursor-pointer disabled:opacity-35 ${chipIdle}`}
            >
              <AlignVerticalDistributeCenter className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Selection Actions */}
      {selectionCount > 0 && (
        <div className={`pt-2.5 border-t ${isDark ? 'border-slate-700' : 'border-slate-200'}`}>
          <div className="text-[11px] font-semibold uppercase tracking-wider opacity-65 mb-1.5">
            Actions
          </div>
          <div className="grid grid-cols-4 gap-1">
            <button onClick={onDuplicate} title="Duplicate (Ctrl+D)" className={`p-1.5 rounded-lg border flex justify-center cursor-pointer ${chipIdle}`}>
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button onClick={onBringForward} title="Bring Forward" className={`p-1.5 rounded-lg border flex justify-center cursor-pointer ${chipIdle}`}>
              <ArrowUpToLine className="w-3.5 h-3.5" />
            </button>
            <button onClick={onSendBackward} title="Send Backward" className={`p-1.5 rounded-lg border flex justify-center cursor-pointer ${chipIdle}`}>
              <ArrowDownToLine className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onToggleLockElements}
              title={hasLockedSelection ? 'Unlock' : 'Lock'}
              className={`p-1.5 rounded-lg border flex justify-center cursor-pointer ${
                hasLockedSelection ? 'bg-amber-500/20 border-amber-500/40 text-amber-500' : chipIdle
              }`}
            >
              {hasLockedSelection ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            </button>

            {selectionCount >= 2 && (
              <button onClick={onGroup} title="Group (Ctrl+G)" className={`p-1.5 rounded-lg border flex justify-center cursor-pointer ${chipIdle}`}>
                <Group className="w-3.5 h-3.5" />
              </button>
            )}
            {hasGroupedSelection && (
              <button onClick={onUngroup} title="Ungroup (Ctrl+Shift+G)" className={`p-1.5 rounded-lg border flex justify-center cursor-pointer ${chipIdle}`}>
                <Ungroup className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={onDeleteSelected}
              title="Delete (Del)"
              className="p-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 flex justify-center cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      </div>
    </>
  );
};
