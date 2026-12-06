import { BoardElement } from '../types/board';

export interface LocalCanvasRecord {
  id: string;
  name: string;
  elements: BoardElement[];
  thumbnail?: string;
  isFavorite?: boolean;
  isTrashed?: boolean;
  updatedAt: number;
  createdAt: number;
}

const CANVASES_KEY = 'xboard_canvases_v1';
const ACTIVE_CANVAS_ID_KEY = 'xboard_active_canvas_id_v1';
const LEGACY_ELEMENTS_KEY = 'xboard_offline_elements_v1';
const LEGACY_NAME_KEY = 'xboard_offline_name_v1';

const makeId = () => `canvas-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const loadAllLocalCanvases = (): LocalCanvasRecord[] => {
  try {
    const raw = localStorage.getItem(CANVASES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as LocalCanvasRecord[];
      }
    }

    // Migrate any existing drawing from earlier single-board offline storage
    let legacyElements: BoardElement[] = [];
    const legacyRaw = localStorage.getItem(LEGACY_ELEMENTS_KEY);
    if (legacyRaw) {
      const parsedLegacy = JSON.parse(legacyRaw);
      if (Array.isArray(parsedLegacy)) legacyElements = parsedLegacy;
    }
    const legacyName = localStorage.getItem(LEGACY_NAME_KEY) || 'Untitled Canvas';
    const now = Date.now();
    const initial: LocalCanvasRecord = {
      id: makeId(),
      name: legacyName,
      elements: legacyElements,
      isFavorite: false,
      isTrashed: false,
      createdAt: now,
      updatedAt: now,
    };
    localStorage.setItem(CANVASES_KEY, JSON.stringify([initial]));
    localStorage.setItem(ACTIVE_CANVAS_ID_KEY, initial.id);
    return [initial];
  } catch {
    const now = Date.now();
    return [
      {
        id: makeId(),
        name: 'Untitled Canvas',
        elements: [],
        createdAt: now,
        updatedAt: now,
      },
    ];
  }
};

export const saveAllLocalCanvases = (canvases: LocalCanvasRecord[]) => {
  try {
    localStorage.setItem(CANVASES_KEY, JSON.stringify(canvases));
  } catch {
    // Ignore storage quota errors
  }
};

export const getStoredActiveCanvasId = (canvases: LocalCanvasRecord[]): string => {
  try {
    const saved = localStorage.getItem(ACTIVE_CANVAS_ID_KEY);
    if (saved && canvases.some((c) => c.id === saved && !c.isTrashed)) {
      return saved;
    }
  } catch {
    // ignore
  }
  const firstActive = canvases.find((c) => !c.isTrashed) || canvases[0];
  return firstActive.id;
};

export const setStoredActiveCanvasId = (id: string) => {
  try {
    localStorage.setItem(ACTIVE_CANVAS_ID_KEY, id);
  } catch {
    // ignore
  }
};

export const buildLocalCanvasRecord = (
  name: string,
  elements: BoardElement[] = []
): LocalCanvasRecord => {
  const now = Date.now();
  return {
    id: makeId(),
    name: name.trim() || 'Untitled Canvas',
    elements,
    isFavorite: false,
    isTrashed: false,
    createdAt: now,
    updatedAt: now,
  };
};
