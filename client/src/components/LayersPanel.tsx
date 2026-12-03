import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  FolderClosed,
  Layers,
  Lock,
  Unlock,
  X,
} from 'lucide-react';
import { BoardElement, ThemeMode } from '../types/board';
import { getThemeSurfaceClass, isDarkTheme } from '../utils/themes';

interface LayersPanelProps {
  isOpen: boolean;
  onClose: () => void;
  elements: BoardElement[];
  selectedIds: Set<string>;
  onSelectElement: (id: string, groupId?: string) => void;
  onRenameElement: (id: string, name: string) => void;
  onToggleHidden: (id: string) => void;
  onToggleLocked: (id: string) => void;
  onMoveLayer: (id: string, dir: 'up' | 'down') => void;
  theme: ThemeMode;
}

export const LayersPanel: React.FC<LayersPanelProps> = ({
  isOpen,
  onClose,
  elements,
  selectedIds,
  onSelectElement,
  onRenameElement,
  onToggleHidden,
  onToggleLocked,
  onMoveLayer,
  theme,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  if (!isOpen) return null;

  const isDark = isDarkTheme(theme);
  const surface = getThemeSurfaceClass(theme);

  // Show top-most layers first
  const reversed = [...elements].reverse();

  return (
    <div
      className={`fixed left-3 top-16 bottom-14 z-30 w-72 rounded-2xl border backdrop-blur-md flex flex-col overflow-hidden ${surface}`}
    >
      <div
        className={`flex items-center justify-between px-4 py-3 border-b ${
          isDark ? 'border-slate-800' : 'border-slate-200/80'
        }`}
      >
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-indigo-500" />
          <span className="text-sm font-bold">Layers ({elements.length})</span>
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

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {reversed.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs opacity-50 text-center px-4">
            No layers yet. Draw a shape or load a template.
          </div>
        ) : (
          reversed.map((el) => {
            const isSelected = selectedIds.has(el.id);
            const label = el.name || el.text?.split('\n')[0]?.slice(0, 22) || el.type;

            return (
              <div
                key={el.id}
                onClick={() => onSelectElement(el.id, el.groupId)}
                className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-indigo-600/15 text-indigo-500 ring-1 ring-indigo-500/40'
                    : isDark
                      ? 'hover:bg-slate-800/80'
                      : 'hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  {el.groupId && (
                    <span title={`Group ${el.groupId.slice(0, 4)}`}>
                      <FolderClosed className="w-3 h-3 text-violet-400 shrink-0" />
                    </span>
                  )}
                  {editingId === el.id ? (
                    <input
                      autoFocus
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={() => {
                        onRenameElement(el.id, draftName.trim() || label);
                        setEditingId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') {
                          (e.target as HTMLInputElement).blur();
                        }
                      }}
                      className="w-full bg-transparent border-b border-indigo-500 outline-none text-xs"
                    />
                  ) : (
                    <span
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setEditingId(el.id);
                        setDraftName(label);
                      }}
                      title="Double-click to rename layer"
                      className={`truncate font-medium capitalize ${
                        el.hidden ? 'opacity-40 line-through' : ''
                      }`}
                    >
                      {label}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => onMoveLayer(el.id, 'up')}
                    title="Move Up"
                    className="p-1 rounded hover:bg-black/10 cursor-pointer opacity-65 hover:opacity-100"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => onMoveLayer(el.id, 'down')}
                    title="Move Down"
                    className="p-1 rounded hover:bg-black/10 cursor-pointer opacity-65 hover:opacity-100"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => onToggleHidden(el.id)}
                    title={el.hidden ? 'Show Layer' : 'Hide Layer'}
                    className={`p-1 rounded hover:bg-black/10 cursor-pointer ${
                      el.hidden ? 'text-rose-500' : 'opacity-65 hover:opacity-100'
                    }`}
                  >
                    {el.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  </button>
                  <button
                    onClick={() => onToggleLocked(el.id)}
                    title={el.locked ? 'Unlock Layer' : 'Lock Layer'}
                    className={`p-1 rounded hover:bg-black/10 cursor-pointer ${
                      el.locked ? 'text-amber-500' : 'opacity-65 hover:opacity-100'
                    }`}
                  >
                    {el.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
