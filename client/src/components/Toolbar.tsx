import React, { useRef } from 'react';
import {
  ArrowRight,
  Camera,
  Circle,
  Diamond,
  Eraser,
  Film,
  Hand,
  ImagePlus,
  Lock,
  MessageSquarePlus,
  Minus,
  MousePointer2,
  Pencil,
  Redo2,
  Square,
  StickyNote,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Unlock,
  Wand2,
} from 'lucide-react';
import { ThemeMode, ToolType } from '../types/board';
import { getDoodleButtonClass, getThemeSurfaceClass, isDarkTheme, isDoodleTheme } from '../utils/themes';

interface ToolbarProps {
  activeTool: ToolType;
  onSelectTool: (tool: ToolType) => void;
  lockTool: boolean;
  onToggleLock: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  onUploadImage: (file: File) => void;
  onOpenGifPicker: () => void;
  isViewer: boolean;
  theme: ThemeMode;
}

const TOOLS: {
  id: ToolType;
  label: string;
  shortcut: string;
  icon: React.ReactNode;
  editorOnly?: boolean;
}[] = [
  { id: 'selection', label: 'Select', shortcut: '1', icon: <MousePointer2 className="w-4 h-4" /> },
  { id: 'hand', label: 'Pan Canvas', shortcut: '2', icon: <Hand className="w-4 h-4" /> },
  { id: 'rectangle', label: 'Rectangle', shortcut: '3', icon: <Square className="w-4 h-4" />, editorOnly: true },
  { id: 'diamond', label: 'Diamond', shortcut: '4', icon: <Diamond className="w-4 h-4" />, editorOnly: true },
  { id: 'ellipse', label: 'Circle / Ellipse', shortcut: '5', icon: <Circle className="w-4 h-4" />, editorOnly: true },
  { id: 'triangle', label: 'Triangle', shortcut: 'Y', icon: <Triangle className="w-4 h-4" />, editorOnly: true },
  { id: 'arrow', label: 'Arrow', shortcut: '6', icon: <ArrowRight className="w-4 h-4" />, editorOnly: true },
  { id: 'line', label: 'Line', shortcut: '7', icon: <Minus className="w-4 h-4" />, editorOnly: true },
  { id: 'freedraw', label: 'Freehand Pen', shortcut: '8', icon: <Pencil className="w-4 h-4" />, editorOnly: true },
  { id: 'text', label: 'Text', shortcut: '9', icon: <Type className="w-4 h-4" />, editorOnly: true },
  { id: 'sticky', label: 'Sticky Note', shortcut: 'S', icon: <StickyNote className="w-4 h-4" />, editorOnly: true },
  { id: 'comment', label: 'Add Comment', shortcut: 'C', icon: <MessageSquarePlus className="w-4 h-4" /> },
  { id: 'eraser', label: 'Eraser', shortcut: '0', icon: <Eraser className="w-4 h-4" />, editorOnly: true },
  { id: 'laser', label: 'Laser Pointer', shortcut: 'K', icon: <Wand2 className="w-4 h-4" /> },
  { id: 'screenshot', label: 'Capture Area', shortcut: 'X', icon: <Camera className="w-4 h-4" /> },
];

export const Toolbar: React.FC<ToolbarProps> = ({
  activeTool,
  onSelectTool,
  lockTool,
  onToggleLock,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onClear,
  onUploadImage,
  onOpenGifPicker,
  isViewer,
  theme,
}) => {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const isDark = isDarkTheme(theme);
  const isDoodle = isDoodleTheme(theme);
  const surface = getThemeSurfaceClass(theme);

  const idleToolClass = isDoodle
    ? 'border-2 border-transparent hover:bg-amber-100 text-neutral-900 active:translate-y-[1px] transition-all'
    : isDark
      ? 'border border-transparent hover:bg-slate-800 text-slate-300 active:scale-95 transition-all'
      : 'border border-transparent hover:bg-slate-100 text-slate-700 active:scale-95 transition-all';

  return (
    <div
      className={`pointer-events-auto fixed top-[66px] left-3 right-3 mx-auto w-fit max-w-[calc(100vw-24px)] z-30 lg:static lg:mx-0 lg:w-auto lg:max-w-full flex items-center gap-0.5 sm:gap-1 px-1.5 sm:px-2 py-1.5 rounded-2xl overflow-x-auto ${surface}`}
    >
      {!isViewer && (
        <>
          <button
            onClick={onToggleLock}
            title={lockTool ? 'Tool locked' : 'Lock active tool'}
            className={`p-2 rounded-xl cursor-pointer shrink-0 ${
              lockTool ? getDoodleButtonClass(theme, true) : idleToolClass
            }`}
          >
            {lockTool ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
          </button>
          <div className={`w-px h-6 mx-0.5 shrink-0 ${isDark ? 'bg-slate-700' : 'bg-slate-300'}`} />
        </>
      )}

      {TOOLS.map((tool) => {
        if (isViewer && tool.editorOnly) return null;
        const active = activeTool === tool.id;
        return (
          <button
            key={tool.id}
            onClick={() => onSelectTool(tool.id)}
            title={`${tool.label} (${tool.shortcut})`}
            className={`relative p-2 rounded-xl cursor-pointer shrink-0 ${
              active ? getDoodleButtonClass(theme, true) : idleToolClass
            }`}
          >
            {tool.icon}
            <span
              className={`hidden md:block absolute bottom-0.5 right-1 text-[8px] font-bold leading-none ${
                active ? 'opacity-95' : 'opacity-45'
              }`}
            >
              {tool.shortcut}
            </span>
          </button>
        );
      })}

      {!isViewer && (
        <>
          <button
            onClick={() => imageInputRef.current?.click()}
            title="Insert Image or GIF (or Drag & Drop)"
            className={`p-2 rounded-xl cursor-pointer shrink-0 ${idleToolClass}`}
          >
            <ImagePlus className="w-4 h-4" />
          </button>
          <button
            onClick={onOpenGifPicker}
            title="Add Animated GIF (Upload or URL)"
            className={`relative p-2 rounded-xl cursor-pointer shrink-0 ${idleToolClass}`}
          >
            <Film className="w-4 h-4" />
            <span className="hidden md:block absolute bottom-0.5 right-0.5 text-[7px] font-bold leading-none opacity-65">
              GIF
            </span>
          </button>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*,.gif"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadImage(f);
              e.target.value = '';
            }}
          />
        </>
      )}

      {!isViewer && (
        <>
          <div className={`w-px h-6 mx-0.5 shrink-0 ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`} />
          <button
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className={`p-2 rounded-xl transition-colors shrink-0 ${
              canUndo
                ? isDark
                  ? 'hover:bg-slate-800 text-slate-200 cursor-pointer'
                  : 'hover:bg-slate-100 text-slate-700 cursor-pointer'
                : 'opacity-30 cursor-not-allowed'
            }`}
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Shift+Z)"
            className={`p-2 rounded-xl transition-colors shrink-0 ${
              canRedo
                ? isDark
                  ? 'hover:bg-slate-800 text-slate-200 cursor-pointer'
                  : 'hover:bg-slate-100 text-slate-700 cursor-pointer'
                : 'opacity-30 cursor-not-allowed'
            }`}
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            onClick={onClear}
            title="Clear canvas"
            className={`p-2 rounded-xl transition-colors cursor-pointer shrink-0 ${
              isDark
                ? 'hover:bg-rose-500/15 text-slate-400 hover:text-rose-400'
                : 'hover:bg-rose-50 text-slate-500 hover:text-rose-600'
            }`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </>
      )}
    </div>
  );
};
