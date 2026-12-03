import React, { useState } from 'react';
import { BookOpen, Plus, Trash2, X } from 'lucide-react';
import {
  BUILTIN_LIBRARY_ITEMS,
  CustomLibraryItem,
  LIBRARY_GROUPS,
  LibraryGroupId,
  LibraryShapeItem,
} from '../data/library';
import { ThemeMode } from '../types/board';
import { getDoodleButtonClass, getThemeSurfaceClass, isDarkTheme } from '../utils/themes';

interface LibraryPanelProps {
  isOpen: boolean;
  onClose: () => void;
  hasSelection: boolean;
  customItems: CustomLibraryItem[];
  onInsertBuiltin: (item: LibraryShapeItem, worldPos?: { x: number; y: number }) => void;
  onInsertCustom: (item: CustomLibraryItem) => void;
  onSaveSelection: () => void;
  onDeleteCustom: (id: string) => void;
  theme: ThemeMode;
}

const ShapePreviewSvg: React.FC<{ kind: LibraryShapeItem['previewKind']; color: string }> = ({
  kind,
  color,
}) => {
  const fill = color === 'transparent' ? 'none' : color;
  switch (kind) {
    case 'pill':
    case 'button':
      return (
        <svg viewBox="0 0 64 40" className="w-12 h-8">
          <rect x="6" y="10" width="52" height="20" rx="10" fill={fill} stroke="currentColor" strokeWidth="2" />
        </svg>
      );
    case 'diamond':
    case 'gateway':
      return (
        <svg viewBox="0 0 64 40" className="w-12 h-8">
          <polygon points="32,4 58,20 32,36 6,20" fill={fill} stroke="currentColor" strokeWidth="2" />
        </svg>
      );
    case 'database':
      return (
        <svg viewBox="0 0 64 40" className="w-12 h-8">
          <ellipse cx="32" cy="20" rx="22" ry="14" fill={fill} stroke="currentColor" strokeWidth="2" />
        </svg>
      );
    case 'triangle':
      return (
        <svg viewBox="0 0 64 40" className="w-12 h-8">
          <polygon points="32,5 56,35 8,35" fill={fill} stroke="currentColor" strokeWidth="2" />
        </svg>
      );
    case 'queue':
    case 'cloud':
      return (
        <svg viewBox="0 0 64 40" className="w-12 h-8">
          <rect
            x="8"
            y="7"
            width="48"
            height="26"
            rx="6"
            fill={fill}
            stroke="currentColor"
            strokeWidth="2"
            strokeDasharray="4 3"
          />
        </svg>
      );
    case 'sticky':
      return (
        <svg viewBox="0 0 64 40" className="w-12 h-8">
          <polygon points="14,4 44,4 50,10 50,36 14,36" fill={fill} stroke="currentColor" strokeWidth="1.5" />
          <polyline points="44,4 44,10 50,10" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 'mobile':
      return (
        <svg viewBox="0 0 64 40" className="w-12 h-8">
          <rect x="21" y="3" width="22" height="34" rx="5" fill={fill} stroke="currentColor" strokeWidth="2" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 64 40" className="w-12 h-8">
          <rect x="8" y="7" width="48" height="26" rx="4" fill={fill} stroke="currentColor" strokeWidth="2" />
        </svg>
      );
  }
};

export const LibraryPanel: React.FC<LibraryPanelProps> = ({
  isOpen,
  onClose,
  hasSelection,
  customItems,
  onInsertBuiltin,
  onInsertCustom,
  onSaveSelection,
  onDeleteCustom,
  theme,
}) => {
  const [group, setGroup] = useState<LibraryGroupId>('flowchart');

  if (!isOpen) return null;

  const isDark = isDarkTheme(theme);
  const surface = getThemeSurfaceClass(theme);

  const items = BUILTIN_LIBRARY_ITEMS.filter((i) => i.group === group);

  return (
    <div
      className={`fixed right-3 top-16 bottom-14 z-30 w-72 rounded-2xl flex flex-col overflow-hidden ${surface}`}
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between px-4 py-3 border-b ${
          isDark ? 'border-slate-800' : 'border-slate-200/80'
        }`}
      >
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-indigo-500" />
          <span className="text-sm font-bold">Shape Library</span>
        </div>
        <button
          onClick={onClose}
          className={`p-1 rounded-lg cursor-pointer ${
            isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Category Tabs */}
      <div
        className={`grid grid-cols-3 gap-1 p-2 border-b ${
          isDark ? 'border-slate-800' : 'border-slate-200/80'
        }`}
      >
        {LIBRARY_GROUPS.map((g) => (
          <button
            key={g.id}
            onClick={() => setGroup(g.id)}
            className={`py-1.5 px-2 rounded-xl text-[11px] font-semibold cursor-pointer ${getDoodleButtonClass(
              theme,
              group === g.id
            )}`}
          >
            {g.label}
          </button>
        ))}
      </div>

      {/* Shapes Grid */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider opacity-55 mb-2">
            Click or drag shape to canvas
          </div>
          <div className="grid grid-cols-2 gap-2">
            {items.map((item) => (
              <button
                key={item.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/xboard-lib', item.id);
                }}
                onClick={() => onInsertBuiltin(item)}
                className={`p-2.5 rounded-xl border flex flex-col items-center gap-1.5 cursor-grab active:cursor-grabbing transition-all ${
                  isDark
                    ? 'bg-slate-800/60 border-slate-700/80 hover:border-indigo-500 text-slate-200'
                    : 'bg-slate-50 border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/40 text-slate-700'
                }`}
              >
                <ShapePreviewSvg kind={item.previewKind} color={item.color} />
                <span className="text-[11px] font-medium truncate w-full text-center">
                  {item.name}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* User's Saved Shapes */}
        <div className={`pt-3 border-t ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-55">
              My Saved Shapes ({customItems.length})
            </span>
            {hasSelection && (
              <button
                onClick={onSaveSelection}
                className="px-2 py-0.5 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Save Selected
              </button>
            )}
          </div>

          {customItems.length === 0 ? (
            <p className="text-[11px] opacity-55 leading-relaxed">
              Select any shape(s) on the canvas and click <strong>Save Selected</strong> to reuse them anytime.
            </p>
          ) : (
            <div className="space-y-1.5">
              {customItems.map((ci) => (
                <div
                  key={ci.id}
                  onClick={() => onInsertCustom(ci)}
                  className={`flex items-center justify-between px-2.5 py-2 rounded-xl border text-xs cursor-pointer ${
                    isDark
                      ? 'bg-slate-800/60 border-slate-700 hover:border-indigo-500'
                      : 'bg-slate-50 border-slate-200 hover:border-indigo-400'
                  }`}
                >
                  <span className="font-medium truncate">
                    {ci.name} ({ci.elements.length})
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteCustom(ci.id);
                    }}
                    className="p-1 rounded hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
