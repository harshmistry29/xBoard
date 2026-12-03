import { ThemeMode } from '../types/board';

export interface ThemeMeta {
  id: ThemeMode;
  label: string;
  isDark: boolean;
  canvasBg: string;
  gridColor: string;
  gridStyle: 'dots' | 'lines';
  defaultInk: string;
}

export const THEMES: Record<ThemeMode, ThemeMeta> = {
  light: {
    id: 'light',
    label: 'Clean Paper',
    isDark: false,
    canvasBg: '#f8fafc',
    gridColor: 'rgba(100, 116, 139, 0.22)',
    gridStyle: 'dots',
    defaultInk: '#1e1e1e',
  },
  dark: {
    id: 'dark',
    label: 'Dark',
    isDark: true,
    canvasBg: '#0f172a',
    gridColor: 'rgba(148, 163, 184, 0.16)',
    gridStyle: 'dots',
    defaultInk: '#f1f5f9',
  },
  doodle: {
    id: 'doodle',
    label: 'Doodle Pop',
    isDark: false,
    canvasBg: '#fffbeb',
    gridColor: 'rgba(17, 24, 39, 0.2)',
    gridStyle: 'dots',
    defaultInk: '#111827',
  },
};

export const isDarkTheme = (theme: ThemeMode): boolean => theme === 'dark';

export const isDoodleTheme = (theme: ThemeMode): boolean => theme === 'doodle';

export const cycleTheme = (theme: ThemeMode): ThemeMode => {
  if (theme === 'light') return 'dark';
  if (theme === 'dark') return 'doodle';
  return 'light';
};

export const getThemeSurfaceClass = (theme: ThemeMode): string => {
  if (theme === 'doodle') {
    return 'bg-white border-2 border-neutral-900 text-neutral-900 shadow-[4px_4px_0px_#111827]';
  }
  if (theme === 'dark') {
    return 'bg-slate-900/95 border border-slate-700/90 text-slate-100 shadow-xl shadow-black/40 backdrop-blur-md';
  }
  return 'bg-white/95 border border-slate-200/90 text-slate-800 shadow-lg backdrop-blur-md';
};

export const getDoodleButtonClass = (theme: ThemeMode, active = false): string => {
  if (theme === 'doodle') {
    if (active) {
      return 'bg-amber-300 hover:bg-amber-200 text-neutral-950 border-2 border-neutral-900 shadow-[2px_2px_0px_#111827] active:translate-x-[1.5px] active:translate-y-[1.5px] active:shadow-none transition-all duration-100';
    }
    return 'bg-white hover:bg-amber-100 text-neutral-900 border-2 border-neutral-900 shadow-[2px_2px_0px_#111827] hover:-translate-y-[0.5px] active:translate-x-[1.5px] active:translate-y-[1.5px] active:shadow-none transition-all duration-100';
  }
  if (theme === 'dark') {
    if (active) {
      return 'bg-sky-500 hover:bg-sky-400 text-slate-950 border border-sky-400 shadow-sm shadow-sky-500/20 active:scale-95 transition-all duration-150';
    }
    return 'bg-slate-800/90 hover:bg-slate-700 text-slate-200 border border-slate-700 active:scale-95 transition-all duration-150';
  }
  if (active) {
    return 'bg-indigo-600 hover:bg-indigo-700 text-white border border-indigo-600 shadow-sm active:scale-95 transition-all duration-150';
  }
  return 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 active:scale-95 transition-all duration-150';
};
