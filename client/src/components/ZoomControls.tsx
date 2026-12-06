import React from 'react';
import { Grid, Magnet, Maximize2, Minus, Plus } from 'lucide-react';
import { ThemeMode } from '../types/board';
import { getDoodleButtonClass, getThemeSurfaceClass, isDarkTheme } from '../utils/themes';

interface ZoomControlsProps {
  zoom: number;
  showGrid: boolean;
  snapToGrid: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitToContent: () => void;
  onToggleGrid: () => void;
  onToggleSnap: () => void;
  theme: ThemeMode;
}

export const ZoomControls: React.FC<ZoomControlsProps> = ({
  zoom,
  showGrid,
  snapToGrid,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitToContent,
  onToggleGrid,
  onToggleSnap,
  theme,
}) => {
  const isDark = isDarkTheme(theme);
  const surface = getThemeSurfaceClass(theme);

  return (
    <div className="fixed bottom-[70px] right-3 lg:bottom-3 lg:right-auto lg:left-3 z-20 flex items-center gap-1.5 sm:gap-2">
      <div className={`flex items-center gap-1 px-1.5 py-1 rounded-xl ${surface}`}>
        <button
          onClick={onZoomOut}
          title="Zoom Out"
          className={`p-1.5 rounded-lg cursor-pointer active:translate-y-[1px] transition-all ${
            isDark ? 'hover:bg-slate-800' : 'hover:bg-violet-50'
          }`}
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={onResetZoom}
          title="Reset Zoom to 100%"
          className={`px-2 py-1 text-xs font-bold rounded-lg min-w-[50px] cursor-pointer active:translate-y-[1px] transition-all ${
            isDark ? 'hover:bg-slate-800' : 'hover:bg-violet-50'
          }`}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          onClick={onZoomIn}
          title="Zoom In"
          className={`p-1.5 rounded-lg cursor-pointer active:translate-y-[1px] transition-all ${
            isDark ? 'hover:bg-slate-800' : 'hover:bg-violet-50'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      <button
        onClick={onFitToContent}
        title="Fit Diagram to Screen (Shift+1)"
        className={`p-2 rounded-xl cursor-pointer ${getDoodleButtonClass(theme, false)}`}
      >
        <Maximize2 className="w-4 h-4" />
      </button>

      <button
        onClick={onToggleGrid}
        title="Toggle Dot Grid"
        className={`p-2 rounded-xl cursor-pointer ${getDoodleButtonClass(theme, showGrid)}`}
      >
        <Grid className="w-4 h-4" />
      </button>

      <button
        onClick={onToggleSnap}
        title={snapToGrid ? 'Snap to Grid: ON (20px)' : 'Snap to Grid: OFF'}
        className={`hidden sm:inline-flex p-2 rounded-xl cursor-pointer ${getDoodleButtonClass(theme, snapToGrid)}`}
      >
        <Magnet className="w-4 h-4" />
      </button>
    </div>
  );
};
