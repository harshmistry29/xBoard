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

export const THEME_PALETTES: Record<ThemeMode, { strokes: string[]; fills: string[] }> = {
  light: {
    strokes: ['#1e1e1e', '#ef4444', '#16a34a', '#2563eb', '#d97706', '#9333ea'],
    fills: ['transparent', '#fef08a', '#fecaca', '#bbf7d0', '#bfdbfe', '#e9d5ff'],
  },
  dark: {
    strokes: ['#f1f5f9', '#f87171', '#34d399', '#38bdf8', '#fbbf24', '#c084fc'],
    fills: ['transparent', '#713f12', '#7f1d1d', '#064e3b', '#1e3a8a', '#4c1d95'],
  },
  doodle: {
    strokes: ['#111827', '#dc2626', '#15803d', '#1d4ed8', '#d97706', '#7c3aed'],
    fills: ['transparent', '#fde68a', '#fecdd3', '#a7f3d0', '#bfdbfe', '#ddd6fe'],
  },
};

const parseHexRgb = (color: string): [number, number, number] | null => {
  const raw = color.trim().replace('#', '');
  if (/^[0-9a-fA-F]{3}$/.test(raw)) {
    return [
      parseInt(raw[0] + raw[0], 16),
      parseInt(raw[1] + raw[1], 16),
      parseInt(raw[2] + raw[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(raw)) {
    return [
      parseInt(raw.slice(0, 2), 16),
      parseInt(raw.slice(2, 4), 16),
      parseInt(raw.slice(4, 6), 16),
    ];
  }
  return null;
};

const rgbToHsl = (r: number, g: number, b: number): [number, number, number] => {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s * 100, l * 100];
};

const hslToHex = (h: number, s: number, l: number): string => {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hn < 60) [r, g, b] = [c, x, 0];
  else if (hn < 120) [r, g, b] = [x, c, 0];
  else if (hn < 180) [r, g, b] = [0, c, x];
  else if (hn < 240) [r, g, b] = [0, x, c];
  else if (hn < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
};

export const isColorDark = (color: string): boolean => {
  const rgb = parseHexRgb(color);
  if (!rgb) return false;
  const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  return lum < 0.48;
};

export const shiftColorShade = (color: string, deltaLightness: number): string => {
  const rgb = parseHexRgb(color);
  if (!rgb) return color;
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  const nextL = Math.max(10, Math.min(94, l + deltaLightness));
  return hslToHex(h, s, nextL);
};

export const adjustStrokeForTheme = (color: string, theme: ThemeMode): string => {
  const lower = color.toLowerCase();
  const targetPalette = THEME_PALETTES[theme] || THEME_PALETTES.light;

  if (lower === '#1e1e1e' || lower === '#000000' || lower === '#f1f5f9' || lower === '#ffffff' || lower === '#f8fafc' || lower === '#111827') {
    return targetPalette.strokes[0];
  }

  for (const mode of ['light', 'dark', 'doodle'] as ThemeMode[]) {
    const idx = THEME_PALETTES[mode].strokes.findIndex((c) => c.toLowerCase() === lower);
    if (idx !== -1) {
      return targetPalette.strokes[idx];
    }
  }

  const rgb = parseHexRgb(color);
  if (!rgb) return color;
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  if (theme === 'dark' && l < 42) {
    return hslToHex(h, Math.min(90, s + 6), Math.max(66, 96 - l));
  }
  if (theme !== 'dark' && l > 66) {
    return hslToHex(h, Math.min(90, s + 6), Math.min(34, 96 - l));
  }
  return color;
};

export const adjustFillForTheme = (color: string, theme: ThemeMode): string => {
  if (!color || color === 'transparent') return 'transparent';
  const lower = color.toLowerCase();
  const targetPalette = THEME_PALETTES[theme] || THEME_PALETTES.light;

  for (const mode of ['light', 'dark', 'doodle'] as ThemeMode[]) {
    const idx = THEME_PALETTES[mode].fills.findIndex((c) => c.toLowerCase() === lower);
    if (idx > 0) {
      return targetPalette.fills[idx];
    }
  }

  const rgb = parseHexRgb(color);
  if (!rgb) return color;
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  if (theme === 'dark' && l > 52) {
    return hslToHex(h, Math.min(82, s + 6), Math.max(18, Math.min(36, 102 - l)));
  }
  if (theme !== 'dark' && l < 42) {
    return hslToHex(h, Math.max(25, s - 6), Math.max(68, Math.min(90, 105 - l)));
  }
  return color;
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
