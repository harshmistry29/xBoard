import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { nanoid } from 'nanoid';
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Eye,
  HelpCircle,
  LayoutGrid,
  X,
} from 'lucide-react';
import {
  BoardElement,
  CommentThread,
  ElementBinding,
  FontFamily,
  GuideLine,
  LaserTrail,
  Point,
  ResizeHandle,
  StyleOptions,
  ThemeMode,
  ToolType,
  Viewport,
} from './types/board';
import {
  alignElements,
  computeFitViewport,
  computeProportionalFontSize,
  computeSmartGuides,
  constrainBoxDelta,
  constrainLineDelta,
  distributeElements,
  findShapeAnchorSnap,
  getElementBounds,
  getResizeHandleAtPosition,
  getSceneBounds,
  hitTestElement,
  normalizeBoxElement,
  resizeElementWithHandle,
  screenToWorld,
  snapPoint,
  snapValue,
  updateBoundConnectors,
  worldToScreen,
} from './utils/geometry';
import { getFontFamilyCss, renderLaserOverlay, renderScene, wrapTextLines } from './utils/render';
import {
  cycleTheme,
  getDoodleButtonClass,
  getThemeSurfaceClass,
  isDarkTheme,
  isDoodleTheme,
  THEMES,
} from './utils/themes';
import {
  copyPNGToClipboard,
  exportRegionToPNG,
  exportToJSON,
  exportToPDF,
  exportToPNG,
  exportToSVG,
  generateThumbnailDataUrl,
} from './utils/exportBoard';
import { useCollaboration } from './hooks/useCollaboration';
import { Toolbar } from './components/Toolbar';
import { PropertiesPanel } from './components/PropertiesPanel';
import { CommentsPanel } from './components/CommentsPanel';
import { WorkspaceDashboard } from './components/WorkspaceDashboard';
import { RoomBar } from './components/RoomBar';
import { RoomPanel } from './components/RoomPanel';
import { LiveRoomModal } from './components/LiveRoomModal';
import { AddGifModal } from './components/AddGifModal';
import { ZoomControls } from './components/ZoomControls';
import { ActiveTextDraft, UnifiedTextBoxEditor } from './components/UnifiedTextBoxEditor';
import { ScreenshotOverlay, ScreenshotRegion } from './components/ScreenshotOverlay';
import { isGifSource } from './utils/gifPlayer';
import {
  buildLocalCanvasRecord,
  getStoredActiveCanvasId,
  loadAllLocalCanvases,
  LocalCanvasRecord,
  saveAllLocalCanvases,
  setStoredActiveCanvasId,
} from './utils/localBoards';

const THEME_STORAGE_KEY = 'xboard_theme_v1';
const USER_NAME_KEY = 'xboard_username_v1';

const DEFAULT_STYLE: StyleOptions = {
  strokeColor: '#1e1e1e',
  backgroundColor: 'transparent',
  fillStyle: 'solid',
  strokeWidth: 2,
  strokeStyle: 'solid',
  roughness: 0,
  roundness: 0,
  opacity: 100,
  fontSize: 22,
  fontFamily: 'hand',
  connectorType: 'straight',
};

type InteractionMode =
  | { type: 'idle' }
  | { type: 'panning'; startX: number; startY: number; origViewport: Viewport }
  | {
      type: 'drawing';
      elementId: string;
      startPoint: Point;
      startBinding: ElementBinding | null;
      endBinding: ElementBinding | null;
    }
  | { type: 'moving'; startPoint: Point; originals: Map<string, BoardElement> }
  | {
      type: 'resizing';
      elementId: string;
      handle: ResizeHandle;
      startPoint: Point;
      original: BoardElement;
    }
  | {
      type: 'rotating';
      elementId: string;
      cx: number;
      cy: number;
      startAngle: number;
      origAngle: number;
    }
  | { type: 'marquee'; startPoint: Point; currentPoint: Point }
  | { type: 'drawing-textbox'; startPoint: Point; currentPoint: Point }
  | { type: 'drawing-screenshot'; startPoint: Point; currentPoint: Point }
  | { type: 'laser'; trailId: string }
  | { type: 'erasing'; pendingIds: Set<string> };

type TextDraft = ActiveTextDraft;

interface HistoryState {
  stack: BoardElement[][];
  index: number;
}

const getHandleCursor = (handle: ResizeHandle | null): string => {
  switch (handle) {
    case 'nw':
    case 'se':
      return 'nwse-resize';
    case 'ne':
    case 'sw':
      return 'nesw-resize';
    case 'n':
    case 's':
      return 'ns-resize';
    case 'e':
    case 'w':
      return 'ew-resize';
    case 'rotate':
    case 'start':
    case 'end':
    case 'curve':
      return 'grab';
    default:
      return 'default';
  }
};

export function App() {
  const initialRoomParam = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').trim().toUpperCase();
  }, []);

  const initialModeParam = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('mode') === 'view' ? 'viewer' : undefined;
  }, []);

  const initialCanvases = useMemo(() => loadAllLocalCanvases(), []);
  const initialActiveId = useMemo(
    () => getStoredActiveCanvasId(initialCanvases),
    [initialCanvases]
  );
  const [canvases, setCanvases] = useState<LocalCanvasRecord[]>(initialCanvases);
  const [activeCanvasId, setActiveCanvasId] = useState<string>(initialActiveId);
  const activeCanvas = useMemo(
    () => canvases.find((c) => c.id === activeCanvasId) || canvases[0],
    [canvases, activeCanvasId]
  );

  const initialElements = useMemo(() => activeCanvas?.elements || [], []);
  const [elements, setElements] = useState<BoardElement[]>(initialElements);
  const [historyState, setHistoryState] = useState<HistoryState>({
    stack: [initialElements],
    index: 0,
  });

  const [boardName, setBoardName] = useState(
    () => activeCanvas?.name || 'Untitled Canvas'
  );
  const [editingTitle, setEditingTitle] = useState(false);

  const [dashboardOpen, setDashboardOpen] = useState(false);

  const [activeTool, setActiveTool] = useState<ToolType>('selection');
  const [lockTool, setLockTool] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [erasingIds, setErasingIds] = useState<Set<string>>(new Set());
  const [hoveredHandle, setHoveredHandle] = useState<ResizeHandle | null>(null);
  const [pressedElementId, setPressedElementId] = useState<string | null>(null);
  const [hoverCursor, setHoverCursor] = useState<string>('default');
  const [activeBadge, setActiveBadge] = useState<{ x: number; y: number; text: string } | null>(
    null
  );
  const [snapIndicator, setSnapIndicator] = useState<Point | null>(null);
  const [guides, setGuides] = useState<GuideLine[]>([]);
  const [style, setStyle] = useState<StyleOptions>(DEFAULT_STYLE);
  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' || saved === 'doodle' ? saved : 'light';
  });
  const [showGrid, setShowGrid] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);

  const [comments, setComments] = useState<CommentThread[]>([]);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [pendingCommentPin, setPendingCommentPin] = useState<{
    x: number;
    y: number;
    elementId?: string;
  } | null>(null);

  const [roomModalOpen, setRoomModalOpen] = useState(Boolean(initialRoomParam));
  const [roomPanelOpen, setRoomPanelOpen] = useState(false);
  const [followingSocketId, setFollowingSocketId] = useState<string | null>(null);
  const [lastReadMessageCount, setLastReadMessageCount] = useState(0);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [userName, setUserName] = useState(
    () =>
      localStorage.getItem(USER_NAME_KEY) ||
      `User-${Math.floor(100 + Math.random() * 900)}`
  );
  const [userColor, setUserColor] = useState('#6366f1');
  const [textDraft, setTextDraft] = useState<TextDraft | null>(null);
  const [screenshotRegion, setScreenshotRegion] = useState<ScreenshotRegion | null>(null);
  const [gifModalOpen, setGifModalOpen] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const laserCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const interactionRef = useRef<InteractionMode>({ type: 'idle' });
  const laserTrailsRef = useRef<LaserTrail[]>([]);
  const laserHoverPointRef = useRef<Point | null>(null);
  const laserRafRef = useRef<number | null>(null);
  const remoteLaserTrailIdRef = useRef<Record<string, { id: string; lastT: number }>>({});
  const elementsRef = useRef<BoardElement[]>(elements);
  elementsRef.current = elements;
  const clipboardRef = useRef<BoardElement[]>([]);
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const textCommittedRef = useRef<boolean>(false);
  const lastTextCommitAtRef = useRef<number>(0);
  const touchPointsRef = useRef<Map<number, Point>>(new Map());
  const pinchStartRef = useRef<{ dist: number; midX: number; midY: number; viewport: Viewport } | null>(null);

  const openTextDraft = useCallback((draft: TextDraft) => {
    textCommittedRef.current = false;
    setTextDraft(draft);
  }, []);
  const followingRef = useRef<string | null>(null);
  followingRef.current = followingSocketId;

  const viewportRef = useRef<Viewport>(viewport);
  viewportRef.current = viewport;
  const targetViewportRef = useRef<Viewport>(viewport);
  const zoomRafRef = useRef<number | null>(null);

  const animateViewportTo = useCallback((nextTarget: Viewport, lerpSpeed = 0.28) => {
    targetViewportRef.current = nextTarget;
    if (zoomRafRef.current !== null) return;

    const step = () => {
      const curr = viewportRef.current;
      const target = targetViewportRef.current;
      const dz = target.zoom - curr.zoom;
      const dx = target.x - curr.x;
      const dy = target.y - curr.y;

      if (Math.abs(dz) < 0.0005 && Math.abs(dx) < 0.35 && Math.abs(dy) < 0.35) {
        viewportRef.current = target;
        setViewport(target);
        zoomRafRef.current = null;
        return;
      }

      const interpolated: Viewport = {
        zoom: curr.zoom + dz * lerpSpeed,
        x: curr.x + dx * lerpSpeed,
        y: curr.y + dy * lerpSpeed,
      };
      viewportRef.current = interpolated;
      setViewport(interpolated);
      zoomRafRef.current = requestAnimationFrame(step);
    };

    zoomRafRef.current = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    return () => {
      if (zoomRafRef.current !== null) cancelAnimationFrame(zoomRafRef.current);
      if (laserRafRef.current !== null) cancelAnimationFrame(laserRafRef.current);
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 2400);
  }, []);

  const handleRemoteRoomState = useCallback(
    (payload: {
      elements: BoardElement[];
      boardName: string;
      role: 'editor' | 'viewer';
      defaultPermission: 'editor' | 'viewer';
      comments: CommentThread[];
    }) => {
      setElements(payload.elements);
      setBoardName(payload.boardName || 'Live Canvas');
      setComments(payload.comments || []);
      setHistoryState({ stack: [payload.elements], index: 0 });
      setSelectedIds(new Set());
      if (payload.role === 'viewer') {
        setActiveTool('hand');
      }
    },
    []
  );

  const handleRemoteElementUpdate = useCallback((incoming: BoardElement) => {
    setElements((prev) => {
      const idx = prev.findIndex((el) => el.id === incoming.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = incoming;
        return next;
      }
      return [...prev, incoming];
    });
  }, []);

  const handleRemoteElementsUpsert = useCallback((incomingList: BoardElement[]) => {
    setElements((prev) => {
      const next = [...prev];
      for (const incoming of incomingList) {
        const idx = next.findIndex((el) => el.id === incoming.id);
        if (idx >= 0) next[idx] = incoming;
        else next.push(incoming);
      }
      return next;
    });
  }, []);

  const handleRemoteElementsDelete = useCallback((ids: string[]) => {
    const idSet = new Set(ids);
    setElements((prev) => prev.filter((el) => !idSet.has(el.id)));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.delete(id);
      return next;
    });
  }, []);

  const handleRemoteElementsReplace = useCallback((remoteElements: BoardElement[]) => {
    setElements(remoteElements);
  }, []);

  const handleRemoteBoardRename = useCallback((name: string) => {
    setBoardName(name);
  }, []);

  const handleRemoteViewportSync = useCallback((socketId: string, remoteVp: Viewport) => {
    if (followingRef.current === socketId) {
      setViewport(remoteVp);
    }
  }, []);

  const drawLaserOverlay = useCallback(() => {
    const laserCanvas = laserCanvasRef.current;
    if (!laserCanvas) return;
    renderLaserOverlay(
      laserCanvas,
      viewportRef.current,
      laserTrailsRef.current,
      laserHoverPointRef.current
    );
  }, []);

  const scheduleLaserLoop = useCallback(() => {
    if (laserRafRef.current !== null) return;
    const tick = () => {
      const cutoff = Date.now() - 950;
      const alive: LaserTrail[] = [];
      for (const trail of laserTrailsRef.current) {
        const pts = trail.points.filter((p) => p.t >= cutoff);
        if (pts.length > 0) {
          alive.push({ ...trail, points: pts });
        }
      }
      laserTrailsRef.current = alive;
      drawLaserOverlay();
      if (alive.length > 0) {
        laserRafRef.current = requestAnimationFrame(tick);
      } else {
        laserRafRef.current = null;
      }
    };
    laserRafRef.current = requestAnimationFrame(tick);
  }, [drawLaserOverlay]);

  const appendLaserPoint = useCallback(
    (trailId: string, x: number, y: number, color = '#ef4444') => {
      const now = Date.now();
      const idx = laserTrailsRef.current.findIndex((t) => t.id === trailId);
      if (idx >= 0) {
        const existing = laserTrailsRef.current[idx];
        const last = existing.points[existing.points.length - 1];
        if (last && Math.hypot(last.x - x, last.y - y) < 2) {
          if (now - last.t < 24) return;
          const nextPts = [...existing.points];
          nextPts[nextPts.length - 1] = { ...last, t: now };
          laserTrailsRef.current[idx] = { ...existing, points: nextPts };
        } else {
          laserTrailsRef.current[idx] = {
            ...existing,
            points: [...existing.points.slice(-80), { x, y, t: now }],
          };
        }
      } else {
        laserTrailsRef.current.push({
          id: trailId,
          color,
          points: [{ x, y, t: now }],
        });
      }
      drawLaserOverlay();
      scheduleLaserLoop();
    },
    [drawLaserOverlay, scheduleLaserLoop]
  );

  const handleRemoteLaserPoint = useCallback(
    (socketId: string, x: number, y: number, color: string) => {
      const now = Date.now();
      const prev = remoteLaserTrailIdRef.current[socketId];
      const trailId = prev && now - prev.lastT < 160 ? prev.id : `remote-${socketId}-${now}`;
      remoteLaserTrailIdRef.current[socketId] = { id: trailId, lastT: now };
      appendLaserPoint(trailId, x, y, color || '#ef4444');
    },
    [appendLaserPoint]
  );

  const collab = useCollaboration({
    onRemoteRoomState: handleRemoteRoomState,
    onRemoteElementUpdate: handleRemoteElementUpdate,
    onRemoteElementsUpsert: handleRemoteElementsUpsert,
    onRemoteElementsDelete: handleRemoteElementsDelete,
    onRemoteElementsReplace: handleRemoteElementsReplace,
    onRemoteBoardRename: handleRemoteBoardRename,
    onRemoteCommentsUpdate: setComments,
    onRemoteVersionsUpdate: () => {},
    onRemoteViewportSync: handleRemoteViewportSync,
    onRemoteLaserPoint: handleRemoteLaserPoint,
  });

  const isViewer = Boolean(collab.roomKey && collab.myRole === 'viewer');

  useEffect(() => {
    if (collab.roomKey && !followingSocketId) {
      collab.emitViewportSync(viewport);
    }
  }, [collab, followingSocketId, viewport]);

  useEffect(() => {
    if (roomPanelOpen) {
      setLastReadMessageCount(collab.messages.length);
    }
  }, [roomPanelOpen, collab.messages.length]);

  const unreadChatCount = roomPanelOpen
    ? 0
    : Math.max(0, collab.messages.length - lastReadMessageCount);

  useEffect(() => {
    setStoredActiveCanvasId(activeCanvasId);
  }, [activeCanvasId]);

  useEffect(() => {
    if (activeTool !== 'laser') {
      laserHoverPointRef.current = null;
      drawLaserOverlay();
    }
  }, [activeTool, drawLaserOverlay]);

  useEffect(() => {
    if (collab.roomKey) return;
    const timer = window.setTimeout(() => {
      setCanvases((prev) => {
        const next = prev.map((c) =>
          c.id === activeCanvasId
            ? {
                ...c,
                name: boardName,
                elements,
                updatedAt: Date.now(),
              }
            : c
        );
        saveAllLocalCanvases(next);
        return next;
      });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [activeCanvasId, boardName, elements, collab.roomKey]);

  useEffect(() => {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const sceneBounds = useMemo(
    () => (elements.length > 0 ? getSceneBounds(elements) : null),
    [elements]
  );

  // Detect if user scrolled far off-screen with no elements in view
  const isContentOffscreen = useMemo(() => {
    if (!sceneBounds) return false;
    const tl = worldToScreen(sceneBounds.minX, sceneBounds.minY, viewport);
    const br = worldToScreen(sceneBounds.maxX, sceneBounds.maxY, viewport);
    return (
      br.x < -80 ||
      tl.x > window.innerWidth + 80 ||
      br.y < -80 ||
      tl.y > window.innerHeight + 80
    );
  }, [elements, viewport]);

  const commitHistory = useCallback((snapshot: BoardElement[]) => {
    setHistoryState((prev) => {
      const sliced = prev.stack.slice(0, prev.index + 1);
      const nextStack = [...sliced, snapshot].slice(-60);
      return {
        stack: nextStack,
        index: nextStack.length - 1,
      };
    });
  }, []);

  const applyFullReplace = useCallback(
    (nextElements: BoardElement[], recordHistory = true) => {
      setElements(nextElements);
      if (recordHistory) {
        commitHistory(nextElements);
      }
      collab.emitElementsReplace(nextElements);
    },
    [collab, commitHistory]
  );

  const handleUndo = useCallback(() => {
    if (isViewer) return;
    setHistoryState((prev) => {
      if (prev.index <= 0) return prev;
      const nextIndex = prev.index - 1;
      const snapshot = prev.stack[nextIndex];
      setElements(snapshot);
      setSelectedIds(new Set());
      collab.emitElementsReplace(snapshot);
      return { ...prev, index: nextIndex };
    });
  }, [collab, isViewer]);

  const handleRedo = useCallback(() => {
    if (isViewer) return;
    setHistoryState((prev) => {
      if (prev.index >= prev.stack.length - 1) return prev;
      const nextIndex = prev.index + 1;
      const snapshot = prev.stack[nextIndex];
      setElements(snapshot);
      setSelectedIds(new Set());
      collab.emitElementsReplace(snapshot);
      return { ...prev, index: nextIndex };
    });
  }, [collab, isViewer]);

  const handleConfirmClear = useCallback(() => {
    setClearConfirmOpen(false);
    if (isViewer || elementsRef.current.length === 0) return;
    setSelectedIds(new Set());
    applyFullReplace([]);
  }, [applyFullReplace, isViewer]);

  const handleDeleteSelected = useCallback(() => {
    if (isViewer || selectedIds.size === 0) return;
    const deletableIds = elementsRef.current
      .filter((el) => selectedIds.has(el.id) && !el.locked)
      .map((el) => el.id);
    if (deletableIds.length === 0) {
      showToast('Unlock elements before deleting');
      return;
    }
    const delSet = new Set(deletableIds);
    const next = elementsRef.current.filter((el) => !delSet.has(el.id));
    setElements(next);
    commitHistory(next);
    setSelectedIds(new Set());
    collab.emitElementsDelete(deletableIds);
  }, [collab, commitHistory, isViewer, selectedIds, showToast]);

  const cloneElementsWithOffset = useCallback((source: BoardElement[], offset = 20) => {
    const groupMap = new Map<string, string>();
    return source.map((el) => {
      let nextGroup = el.groupId;
      if (el.groupId) {
        if (!groupMap.has(el.groupId)) groupMap.set(el.groupId, nanoid(8));
        nextGroup = groupMap.get(el.groupId);
      }
      return {
        ...el,
        id: nanoid(),
        x: el.x + offset,
        y: el.y + offset,
        groupId: nextGroup,
        locked: false,
        seed: Math.floor(Math.random() * 2_000_000_000),
        points: el.points ? el.points.map((p) => ({ ...p })) : undefined,
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleDuplicate = useCallback(() => {
    if (isViewer || selectedIds.size === 0) return;
    const targets = elementsRef.current.filter((el) => selectedIds.has(el.id));
    const clones = cloneElementsWithOffset(targets, 20);
    const next = [...elementsRef.current, ...clones];
    setElements(next);
    commitHistory(next);
    setSelectedIds(new Set(clones.map((c) => c.id)));
    collab.emitElementsUpsert(clones);
  }, [cloneElementsWithOffset, collab, commitHistory, isViewer, selectedIds]);

  const handleCopy = useCallback(() => {
    if (selectedIds.size === 0) return;
    clipboardRef.current = elementsRef.current
      .filter((el) => selectedIds.has(el.id))
      .map((el) => ({
        ...el,
        points: el.points ? el.points.map((p) => ({ ...p })) : undefined,
      }));
    showToast(`Copied ${clipboardRef.current.length} item(s)`);
  }, [selectedIds, showToast]);

  const handlePaste = useCallback(() => {
    if (isViewer || clipboardRef.current.length === 0) return;
    const clones = cloneElementsWithOffset(clipboardRef.current, 24);
    clipboardRef.current = clones;
    const next = [...elementsRef.current, ...clones];
    setElements(next);
    commitHistory(next);
    setSelectedIds(new Set(clones.map((c) => c.id)));
    collab.emitElementsUpsert(clones);
  }, [cloneElementsWithOffset, collab, commitHistory, isViewer]);

  const handleGroup = useCallback(() => {
    if (isViewer || selectedIds.size < 2) return;
    const gid = nanoid(8);
    const updated: BoardElement[] = [];
    const next = elementsRef.current.map((el) => {
      if (!selectedIds.has(el.id)) return el;
      const g = { ...el, groupId: gid, updatedAt: Date.now() };
      updated.push(g);
      return g;
    });
    setElements(next);
    commitHistory(next);
    collab.emitElementsUpsert(updated);
    showToast('Grouped selection');
  }, [collab, commitHistory, isViewer, selectedIds, showToast]);

  const handleUngroup = useCallback(() => {
    if (isViewer || selectedIds.size === 0) return;
    const updated: BoardElement[] = [];
    const next = elementsRef.current.map((el) => {
      if (!selectedIds.has(el.id) || !el.groupId) return el;
      const u = { ...el, groupId: undefined, updatedAt: Date.now() };
      updated.push(u);
      return u;
    });
    if (updated.length === 0) return;
    setElements(next);
    commitHistory(next);
    collab.emitElementsUpsert(updated);
    showToast('Ungrouped');
  }, [collab, commitHistory, isViewer, selectedIds, showToast]);

  const handleToggleLockElements = useCallback(() => {
    if (isViewer || selectedIds.size === 0) return;
    const anyUnlocked = elementsRef.current.some((el) => selectedIds.has(el.id) && !el.locked);
    const updated: BoardElement[] = [];
    const next = elementsRef.current.map((el) => {
      if (!selectedIds.has(el.id)) return el;
      const toggled = { ...el, locked: anyUnlocked, updatedAt: Date.now() };
      updated.push(toggled);
      return toggled;
    });
    setElements(next);
    commitHistory(next);
    collab.emitElementsUpsert(updated);
    showToast(anyUnlocked ? 'Locked selection' : 'Unlocked selection');
  }, [collab, commitHistory, isViewer, selectedIds, showToast]);

  const handleAlign = useCallback(
    (mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => {
      if (isViewer) return;
      const res = alignElements(elementsRef.current, selectedIds, mode);
      if (res.updated.length === 0) return;
      const conn = updateBoundConnectors(res.elements, selectedIds);
      setElements(conn.elements);
      commitHistory(conn.elements);
      collab.emitElementsUpsert([...res.updated, ...conn.updatedConnectors]);
    },
    [collab, commitHistory, isViewer, selectedIds]
  );

  const handleDistribute = useCallback(
    (axis: 'horizontal' | 'vertical') => {
      if (isViewer) return;
      const res = distributeElements(elementsRef.current, selectedIds, axis);
      if (res.updated.length === 0) return;
      const conn = updateBoundConnectors(res.elements, selectedIds);
      setElements(conn.elements);
      commitHistory(conn.elements);
      collab.emitElementsUpsert([...res.updated, ...conn.updatedConnectors]);
    },
    [collab, commitHistory, isViewer, selectedIds]
  );

  const handleReorder = useCallback(
    (direction: 'forward' | 'backward') => {
      if (isViewer || selectedIds.size === 0) return;
      const selected = elementsRef.current.filter((el) => selectedIds.has(el.id));
      const others = elementsRef.current.filter((el) => !selectedIds.has(el.id));
      const next = direction === 'forward' ? [...others, ...selected] : [...selected, ...others];
      applyFullReplace(next);
    },
    [applyFullReplace, isViewer, selectedIds]
  );

  const handleFitToContent = useCallback(() => {
    setFollowingSocketId(null);
    animateViewportTo(
      computeFitViewport(elementsRef.current, window.innerWidth, window.innerHeight),
      0.22
    );
  }, [animateViewportTo]);

  const handleChangeStyle = useCallback(
    (patch: Partial<StyleOptions>) => {
      setStyle((prev) => ({ ...prev, ...patch }));
      if (textDraft) {
        setTextDraft((prev) =>
          prev
            ? {
                ...prev,
                strokeColor: patch.strokeColor ?? prev.strokeColor,
                fontSize: patch.fontSize ?? prev.fontSize,
                fontFamily: patch.fontFamily ?? prev.fontFamily,
              }
            : null
        );
      }
      if (!isViewer && selectedIds.size > 0) {
        const updatedList: BoardElement[] = [];
        const next = elementsRef.current.map((el) => {
          if (!selectedIds.has(el.id) || el.locked) return el;
          const updated = { ...el, ...patch, updatedAt: Date.now() };
          updatedList.push(updated);
          return updated;
        });
        if (updatedList.length > 0) {
          setElements(next);
          commitHistory(next);
          collab.emitElementsUpsert(updatedList);
        }
      }
    },
    [collab, commitHistory, isViewer, selectedIds, textDraft]
  );

  const insertImageSource = useCallback(
    (sourceUrl: string, label: string, dropWorldPos?: Point) => {
      if (isViewer || !sourceUrl) return;
      const img = new Image();
      img.onload = () => {
        const maxDim = 420;
        const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(40, Math.round((img.width || 240) * ratio));
        const h = Math.max(40, Math.round((img.height || 240) * ratio));
        const center =
          dropWorldPos ||
          screenToWorld(window.innerWidth / 2, window.innerHeight / 2, viewport);

        const imgEl: BoardElement = {
          id: nanoid(),
          type: 'image',
          name: label.slice(0, 28) || 'Image',
          x: center.x - w / 2,
          y: center.y - h / 2,
          width: w,
          height: h,
          strokeColor: '#1e1e1e',
          backgroundColor: 'transparent',
          fillStyle: 'solid',
          strokeWidth: 1,
          strokeStyle: 'solid',
          roughness: 0,
          opacity: 100,
          seed: Math.floor(Math.random() * 2_000_000_000),
          imageData: sourceUrl,
          updatedAt: Date.now(),
        };
        const next = [...elementsRef.current, imgEl];
        setElements(next);
        commitHistory(next);
        setSelectedIds(new Set([imgEl.id]));
        setActiveTool('selection');
        collab.emitElementUpdate(imgEl, true);
      };
      img.onerror = () => {
        showToast('Could not load image or GIF');
      };
      img.src = sourceUrl;
    },
    [collab, commitHistory, isViewer, showToast, viewport]
  );

  const insertImageFile = useCallback(
    (file: File, dropWorldPos?: Point) => {
      if (isViewer || !file.type.startsWith('image/')) return;
      if (file.size > 10 * 1024 * 1024) {
        showToast('File too large (max 10 MB)');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const cleanName = file.name.replace(/\.[^/.]+$/, '') || 'Image';
        insertImageSource(dataUrl, cleanName, dropWorldPos);
      };
      reader.readAsDataURL(file);
    },
    [insertImageSource, isViewer, showToast]
  );

  const commitTextDraft = useCallback(() => {
    if (!textDraft || textCommittedRef.current) return;
    textCommittedRef.current = true;
    lastTextCommitAtRef.current = Date.now();
    const trimmed = textDraft.value.trimEnd();

    if (textDraft.mode === 'shape') {
      let updatedShape: BoardElement | null = null;
      const next = elementsRef.current.map((el) => {
        if (el.id !== textDraft.id) return el;
        updatedShape = {
          ...el,
          text: trimmed,
          fontSize: textDraft.fontSize,
          fontFamily: textDraft.fontFamily,
          updatedAt: Date.now(),
        };
        return updatedShape;
      });
      elementsRef.current = next;
      setElements(next);
      commitHistory(next);
      if (updatedShape) collab.emitElementUpdate(updatedShape, true);
      setTextDraft(null);
      return;
    }

    if (!trimmed) {
      if (!textDraft.isNew) {
        const next = elementsRef.current.filter((el) => el.id !== textDraft.id);
        elementsRef.current = next;
        setElements(next);
        commitHistory(next);
        collab.emitElementsDelete([textDraft.id]);
      }
      setSelectedIds(new Set());
      setTextDraft(null);
      return;
    }

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    let finalWidth = textDraft.boxWidth ? Math.max(40, textDraft.boxWidth) : 24;
    let height = textDraft.fontSize * 1.3;

    if (ctx) {
      ctx.save();
      ctx.font = `500 ${textDraft.fontSize}px ${getFontFamilyCss(textDraft.fontFamily)}`;
      if (textDraft.boxWidth) {
        const wrapped = wrapTextLines(ctx, trimmed, finalWidth);
        height = Math.max(textDraft.fontSize * 1.3, wrapped.length * textDraft.fontSize * 1.25);
      } else {
        const lines = trimmed.split('\n');
        for (const line of lines) {
          finalWidth = Math.max(finalWidth, ctx.measureText(line).width + 18);
        }
        height = Math.max(textDraft.fontSize * 1.3, lines.length * textDraft.fontSize * 1.25);
      }
      ctx.restore();
    } else {
      const lines = trimmed.split('\n');
      height = Math.max(textDraft.fontSize * 1.3, lines.length * textDraft.fontSize * 1.25);
    }

    if (textDraft.isNew) {
      const newEl: BoardElement = {
        id: textDraft.id,
        type: 'text',
        name: trimmed.split('\n')[0].slice(0, 24),
        x: textDraft.x,
        y: textDraft.y,
        width: finalWidth,
        height,
        angle: textDraft.angle || 0,
        strokeColor: textDraft.strokeColor,
        backgroundColor: 'transparent',
        fillStyle: style.fillStyle,
        strokeWidth: style.strokeWidth,
        strokeStyle: style.strokeStyle,
        roughness: style.roughness,
        opacity: style.opacity,
        seed: Math.floor(Math.random() * 2_000_000_000),
        text: trimmed,
        fontSize: textDraft.fontSize,
        fontFamily: textDraft.fontFamily,
        updatedAt: Date.now(),
      };
      const next = [...elementsRef.current, newEl];
      elementsRef.current = next;
      setElements(next);
      commitHistory(next);
      collab.emitElementUpdate(newEl, true);
      setSelectedIds(new Set([newEl.id]));
    } else {
      let updatedText: BoardElement | null = null;
      const next = elementsRef.current.map((el) => {
        if (el.id !== textDraft.id) return el;
        updatedText = {
          ...el,
          x: textDraft.x,
          y: textDraft.y,
          angle: textDraft.angle || 0,
          text: trimmed,
          name: el.name || trimmed.split('\n')[0].slice(0, 24),
          width: finalWidth,
          height,
          fontSize: textDraft.fontSize,
          fontFamily: textDraft.fontFamily,
          strokeColor: textDraft.strokeColor,
          updatedAt: Date.now(),
        };
        return updatedText;
      });
      elementsRef.current = next;
      setElements(next);
      commitHistory(next);
      if (updatedText) collab.emitElementUpdate(updatedText, true);
      setSelectedIds(new Set([textDraft.id]));
    }

    setTextDraft(null);
    if (!lockTool) setActiveTool('selection');
  }, [collab, commitHistory, lockTool, style, textDraft]);

  useEffect(() => {
    if (textDraft && textAreaRef.current) {
      const el = textAreaRef.current;
      window.setTimeout(() => {
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }, 0);
    }
  }, [textDraft?.id]);

  // Smooth zoom-scaled, auto-wrapping inline text editor metrics
  const textEditorMetrics = useMemo(() => {
    if (!textDraft) return null;
    const screenPos = worldToScreen(textDraft.x, textDraft.y, viewport);
    const scaledFontSize = Math.max(8, textDraft.fontSize * viewport.zoom);
    const lineHeightPx = scaledFontSize * 1.24;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');

    if (textDraft.mode === 'shape' && textDraft.boxWidth && textDraft.boxHeight) {
      const boxScreenW = textDraft.boxWidth * viewport.zoom;
      const boxScreenH = textDraft.boxHeight * viewport.zoom;
      const innerW = Math.max(40, boxScreenW - 16);

      let lineCount = Math.max(1, (textDraft.value || '').split('\n').length);
      if (ctx) {
        ctx.save();
        ctx.font = `500 ${scaledFontSize}px ${getFontFamilyCss(textDraft.fontFamily)}`;
        lineCount = Math.max(1, wrapTextLines(ctx, textDraft.value || ' ', innerW).length);
        ctx.restore();
      }

      const textH = Math.max(lineHeightPx, lineCount * lineHeightPx + 4);
      const boxCenterY = screenPos.y + boxScreenH / 2;
      return {
        left: screenPos.x + 8,
        top: Math.max(screenPos.y + 4, boxCenterY - textH / 2),
        width: innerW,
        height: textH + 6,
        fontSize: scaledFontSize,
        lineHeightPx,
      };
    }

    if (textDraft.mode === 'text' && textDraft.boxWidth) {
      const innerW = Math.max(40, textDraft.boxWidth * viewport.zoom);
      let lineCount = Math.max(1, (textDraft.value || '').split('\n').length);
      if (ctx) {
        ctx.save();
        ctx.font = `500 ${scaledFontSize}px ${getFontFamilyCss(textDraft.fontFamily)}`;
        lineCount = Math.max(1, wrapTextLines(ctx, textDraft.value || ' ', innerW).length);
        ctx.restore();
      }
      const textH = Math.max(lineHeightPx, lineCount * lineHeightPx);
      return {
        left: screenPos.x,
        top: screenPos.y,
        width: innerW,
        height: Math.ceil(textH + 8),
        fontSize: scaledFontSize,
        lineHeightPx,
      };
    }

    const lines = (textDraft.value || '').split('\n');
    let measuredMax = scaledFontSize * 2;
    if (ctx) {
      ctx.save();
      ctx.font = `500 ${scaledFontSize}px ${getFontFamilyCss(textDraft.fontFamily)}`;
      for (const line of lines) {
        const w = ctx.measureText(line || ' ').width;
        if (w > measuredMax) measuredMax = w;
      }
      ctx.restore();
    } else {
      for (const line of lines) {
        measuredMax = Math.max(measuredMax, (line.length || 1) * scaledFontSize * 0.6);
      }
    }

    return {
      left: screenPos.x,
      top: screenPos.y,
      width: Math.ceil(measuredMax + Math.max(16, scaledFontSize)),
      height: Math.ceil(Math.max(lineHeightPx, lines.length * lineHeightPx) + 6),
      fontSize: scaledFontSize,
      lineHeightPx,
    };
  }, [textDraft, viewport]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        setSpacePressed(true);
        return;
      }

      if (screenshotRegion) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setScreenshotRegion(null);
          setActiveTool('selection');
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          const ok = exportRegionToPNG(elementsRef.current, screenshotRegion, theme);
          setScreenshotRegion(null);
          setActiveTool('selection');
          showToast(ok ? 'Screenshot downloaded!' : 'Could not capture area');
          return;
        }
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+' || e.key === '-' || e.key === '0')) {
        e.preventDefault();
        setFollowingSocketId(null);
        const base = targetViewportRef.current;
        if (e.key === '0') {
          animateViewportTo({ x: 0, y: 0, zoom: 1 }, 0.24);
          return;
        }
        const factor = e.key === '-' ? 0.84 : 1.19;
        const nextZoom = Math.min(4, Math.max(0.12, base.zoom * factor));
        const cx = window.innerWidth / 2;
        const cy = window.innerHeight / 2;
        const wx = (cx - base.x) / base.zoom;
        const wy = (cy - base.y) / base.zoom;
        animateViewportTo({ zoom: nextZoom, x: cx - wx * nextZoom, y: cy - wy * nextZoom }, 0.26);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (e.shiftKey) handleUngroup();
        else handleGroup();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicate();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopy();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        if (clipboardRef.current.length > 0) {
          e.preventDefault();
          handlePaste();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        handleToggleLockElements();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedIds(new Set(elementsRef.current.filter((x) => !x.hidden).map((el) => el.id)));
        setActiveTool('selection');
        return;
      }
      if (e.shiftKey && e.key === '!') {
        e.preventDefault();
        handleFitToContent();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }
      if (e.key === 'Escape') {
        setSelectedIds(new Set());
        setActiveCommentId(null);
        setPendingCommentPin(null);
        setRoomModalOpen(false);
        setHelpOpen(false);
        setClearConfirmOpen(false);
        return;
      }

      if (
        !isViewer &&
        selectedIds.size > 0 &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const movedIds = new Set<string>();
        const updatedList: BoardElement[] = [];
        const movedElements = elementsRef.current.map((el) => {
          if (!selectedIds.has(el.id) || el.locked) return el;
          movedIds.add(el.id);
          const moved = { ...el, x: el.x + dx, y: el.y + dy, updatedAt: Date.now() };
          updatedList.push(moved);
          return moved;
        });
        if (updatedList.length > 0) {
          const conn = updateBoundConnectors(movedElements, movedIds);
          setElements(conn.elements);
          commitHistory(conn.elements);
          collab.emitElementsUpsert([...updatedList, ...conn.updatedConnectors]);
        }
        return;
      }

      const keyMap: Record<string, ToolType> = {
        '1': 'selection',
        v: 'selection',
        '2': 'hand',
        h: 'hand',
        '3': 'rectangle',
        r: 'rectangle',
        '4': 'diamond',
        d: 'diamond',
        '5': 'ellipse',
        o: 'ellipse',
        y: 'triangle',
        '6': 'arrow',
        a: 'arrow',
        '7': 'line',
        l: 'line',
        '8': 'freedraw',
        p: 'freedraw',
        '9': 'text',
        t: 'text',
        s: 'sticky',
        c: 'comment',
        x: 'screenshot',
        k: 'laser',
        '0': 'eraser',
        e: 'eraser',
      };

      const tool = keyMap[e.key.toLowerCase()];
      if (tool && !e.ctrlKey && !e.metaKey) {
        if (
          isViewer &&
          tool !== 'selection' &&
          tool !== 'hand' &&
          tool !== 'comment' &&
          tool !== 'screenshot' &&
          tool !== 'laser'
        )
          return;
        setActiveTool(tool);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };

    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (isViewer) return;

      const items = Array.from(e.clipboardData?.items || []);
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            insertImageFile(file);
            return;
          }
        }
      }

      const text = e.clipboardData?.getData('text')?.trim() || '';
      if (/^https?:\/\/.+\.(gif|png|jpg|jpeg|webp)(\?.*)?$/i.test(text)) {
        e.preventDefault();
        insertImageSource(text, 'GIF');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('paste', onPaste);
    };
  }, [
    collab,
    animateViewportTo,
    commitHistory,
    handleCopy,
    handleDeleteSelected,
    handleDuplicate,
    handleFitToContent,
    handleGroup,
    handlePaste,
    handleRedo,
    handleToggleLockElements,
    handleUndo,
    handleUngroup,
    insertImageFile,
    insertImageSource,
    isViewer,
    screenshotRegion,
    selectedIds,
    showToast,
    theme,
  ]);

  const handleConfirmScreenshot = useCallback(() => {
    if (!screenshotRegion) return;
    const ok = exportRegionToPNG(elementsRef.current, screenshotRegion, theme);
    setScreenshotRegion(null);
    setActiveTool('selection');
    showToast(ok ? 'Screenshot downloaded!' : 'Could not capture area');
  }, [screenshotRegion, showToast, theme]);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const marquee =
      interactionRef.current.type === 'marquee' ||
      interactionRef.current.type === 'drawing-textbox' ||
      interactionRef.current.type === 'drawing-screenshot'
        ? {
            x: Math.min(interactionRef.current.startPoint.x, interactionRef.current.currentPoint.x),
            y: Math.min(interactionRef.current.startPoint.y, interactionRef.current.currentPoint.y),
            width: Math.abs(
              interactionRef.current.currentPoint.x - interactionRef.current.startPoint.x
            ),
            height: Math.abs(
              interactionRef.current.currentPoint.y - interactionRef.current.startPoint.y
            ),
          }
        : null;

    renderScene(
      canvas,
      elements,
      selectedIds,
      erasingIds,
      textDraft?.id || null,
      hoveredHandle,
      activeBadge,
      snapIndicator,
      guides,
      comments,
      activeCommentId,
      viewport,
      theme,
      showGrid,
      marquee,
      collab.participants,
      collab.selfSocketId,
      () => requestAnimationFrame(drawFrame),
      pressedElementId
    );
    drawLaserOverlay();
  }, [
    activeBadge,
    activeCommentId,
    collab.participants,
    collab.selfSocketId,
    comments,
    drawLaserOverlay,
    elements,
    erasingIds,
    guides,
    hoveredHandle,
    pressedElementId,
    selectedIds,
    showGrid,
    snapIndicator,
    textDraft?.id,
    theme,
    viewport,
  ]);

  const snapshotCurrentCanvas = useCallback(
    (list: LocalCanvasRecord[]): LocalCanvasRecord[] => {
      if (collab.roomKey) return list;
      const thumb = generateThumbnailDataUrl(elementsRef.current, theme) || undefined;
      return list.map((c) =>
        c.id === activeCanvasId
          ? {
              ...c,
              name: boardName,
              elements: elementsRef.current,
              thumbnail: thumb ?? c.thumbnail,
              updatedAt: Date.now(),
            }
          : c
      );
    },
    [activeCanvasId, boardName, collab.roomKey, theme]
  );

  const switchToCanvasRecord = useCallback(
    (target: LocalCanvasRecord) => {
      if (collab.roomKey) {
        collab.disconnectRoom();
      }
      setActiveCanvasId(target.id);
      setStoredActiveCanvasId(target.id);
      setElements(target.elements);
      setBoardName(target.name);
      setHistoryState({ stack: [target.elements], index: 0 });
      setSelectedIds(new Set());
      setRoomPanelOpen(false);
      setFollowingSocketId(null);
      window.history.replaceState(null, '', window.location.pathname);
    },
    [collab]
  );

  const returnToLocalCanvas = useCallback(() => {
    const target =
      canvases.find((c) => c.id === activeCanvasId && !c.isTrashed) ||
      canvases.find((c) => !c.isTrashed) ||
      canvases[0];
    if (target) {
      switchToCanvasRecord(target);
    }
  }, [activeCanvasId, canvases, switchToCanvasRecord]);

  const handleLeaveRoom = useCallback(() => {
    returnToLocalCanvas();
    showToast('Left live room');
  }, [returnToLocalCanvas, showToast]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      const laserCanvas = laserCanvasRef.current;
      if (laserCanvas) {
        laserCanvas.width = canvas.width;
        laserCanvas.height = canvas.height;
        laserCanvas.style.width = canvas.style.width;
        laserCanvas.style.height = canvas.style.height;
      }
      drawFrame();
    };

    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [drawFrame]);

  useEffect(() => {
    const raf = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(raf);
  }, [drawFrame]);

  const hasAnimatedGif = useMemo(
    () => elements.some((el) => !el.hidden && el.type === 'image' && isGifSource(el.imageData)),
    [elements]
  );

  useEffect(() => {
    if (!hasAnimatedGif) return;
    let rafId = 0;
    let lastDraw = 0;
    const tick = (now: number) => {
      if (now - lastDraw >= 33) {
        lastDraw = now;
        drawFrame();
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [hasAnimatedGif, drawFrame]);

  const getWorldCoords = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    return screenToWorld(e.clientX - rect.left, e.clientY - rect.top, viewport);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') {
      touchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPointsRef.current.size === 2) {
        const pts = Array.from(touchPointsRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        // Cancel accidental single-finger stroke when second finger lands for pinch-zoom
        if (interactionRef.current.type === 'drawing') {
          const dropId = interactionRef.current.elementId;
          setElements((prev) => prev.filter((el) => el.id !== dropId));
        }
        interactionRef.current = { type: 'idle' };
        setPressedElementId(null);
        setFollowingSocketId(null);
        pinchStartRef.current = { dist, midX, midY, viewport: { ...viewportRef.current } };
        return;
      }
      if (touchPointsRef.current.size > 2) return;
    }

    const rawWorldCheck = getWorldCoords(e);
    if (textDraft) {
      const activeId = textDraft.id;
      commitTextDraft();
      const clickedOther = [...elementsRef.current]
        .reverse()
        .find((el) => el.id !== activeId && hitTestElement(el, rawWorldCheck.x, rawWorldCheck.y, 8 / viewport.zoom));
      if (!clickedOther) return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    const rawWorldPt = getWorldCoords(e);
    const worldPt = snapPoint(rawWorldPt, snapToGrid && activeTool !== 'freedraw');

    const hitComment = comments.find((c) => {
      const pinScreen = worldToScreen(c.x, c.y, viewport);
      const rect = e.currentTarget.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      return Math.hypot(sx - pinScreen.x, sy - (pinScreen.y - 14)) <= 15;
    });
    if (hitComment) {
      setActiveCommentId(hitComment.id);
      setPendingCommentPin(null);
      return;
    }

    if (e.button === 1 || spacePressed || activeTool === 'hand') {
      setFollowingSocketId(null);
      interactionRef.current = {
        type: 'panning',
        startX: e.clientX,
        startY: e.clientY,
        origViewport: { ...viewport },
      };
      setHoverCursor('grabbing');
      return;
    }

    if (e.button !== 0) return;

    if (activeTool === 'comment') {
      const hitEl = [...elements]
        .reverse()
        .find((el) => hitTestElement(el, rawWorldPt.x, rawWorldPt.y, 8 / viewport.zoom));
      setPendingCommentPin({
        x: rawWorldPt.x,
        y: rawWorldPt.y,
        elementId: hitEl?.id,
      });
      setActiveCommentId(null);
      return;
    }

    if (activeTool === 'screenshot') {
      setScreenshotRegion(null);
      interactionRef.current = {
        type: 'drawing-screenshot',
        startPoint: rawWorldPt,
        currentPoint: rawWorldPt,
      };
      return;
    }

    if (activeTool === 'laser') {
      const trailId = `local-${Date.now()}`;
      interactionRef.current = { type: 'laser', trailId };
      laserHoverPointRef.current = e.pointerType === 'touch' ? null : rawWorldPt;
      appendLaserPoint(trailId, rawWorldPt.x, rawWorldPt.y, '#ef4444');
      collab.emitLaserPoint(rawWorldPt.x, rawWorldPt.y, '#ef4444');
      return;
    }

    if (isViewer) return;

    if (activeTool === 'text') {
      interactionRef.current = {
        type: 'drawing-textbox',
        startPoint: worldPt,
        currentPoint: worldPt,
      };
      return;
    }

    if (activeTool === 'sticky') {
      const w = Math.round(175 / Math.max(0.4, Math.min(1.5, viewport.zoom)));
      const h = Math.round(145 / Math.max(0.4, Math.min(1.5, viewport.zoom)));
      const autoFont = Math.round(Math.max(16, Math.min(44, h * 0.16)));
      const stickyEl: BoardElement = {
        id: nanoid(),
        type: 'sticky',
        name: 'Sticky Note',
        x: worldPt.x - w / 2,
        y: worldPt.y - h / 2,
        width: w,
        height: h,
        strokeColor: '#1e293b',
        backgroundColor: style.backgroundColor === 'transparent' ? '#fef08a' : style.backgroundColor,
        fillStyle: 'solid',
        strokeWidth: 1,
        strokeStyle: 'solid',
        roughness: 0,
        opacity: style.opacity,
        seed: Math.floor(Math.random() * 2_000_000_000),
        text: '',
        fontSize: autoFont,
        fontFamily: style.fontFamily,
        updatedAt: Date.now(),
      };
      const next = [...elements, stickyEl];
      setElements(next);
      commitHistory(next);
      collab.emitElementUpdate(stickyEl, true);
      setSelectedIds(new Set([stickyEl.id]));
      openTextDraft({
        id: stickyEl.id,
        mode: 'shape',
        x: stickyEl.x,
        y: stickyEl.y,
        boxWidth: stickyEl.width,
        boxHeight: stickyEl.height,
        fontSize: autoFont,
        fontFamily: style.fontFamily,
        strokeColor: '#1e293b',
        value: '',
        isNew: false,
      });
      if (!lockTool) setActiveTool('selection');
      return;
    }

    if (activeTool === 'eraser') {
      const hit = [...elements]
        .reverse()
        .find((el) => !el.locked && hitTestElement(el, rawWorldPt.x, rawWorldPt.y, 10 / viewport.zoom));
      const pending = new Set<string>();
      if (hit) pending.add(hit.id);
      setErasingIds(pending);
      interactionRef.current = { type: 'erasing', pendingIds: pending };
      return;
    }

    if (activeTool === 'selection') {
      if (selectedIds.size === 1) {
        const singleId = Array.from(selectedIds)[0];
        const singleEl = elements.find((el) => el.id === singleId);
        if (singleEl && !singleEl.locked) {
          const handle = getResizeHandleAtPosition(
            singleEl,
            rawWorldPt.x,
            rawWorldPt.y,
            viewport.zoom
          );
          if (handle === 'rotate') {
            const b = getElementBounds(singleEl);
            const cx = b.minX + b.width / 2;
            const cy = b.minY + b.height / 2;
            setHoverCursor('grabbing');
            interactionRef.current = {
              type: 'rotating',
              elementId: singleEl.id,
              cx,
              cy,
              startAngle: Math.atan2(rawWorldPt.y - cy, rawWorldPt.x - cx),
              origAngle: singleEl.angle || 0,
            };
            return;
          }
          if (handle) {
            setHoverCursor(
              handle === 'start' || handle === 'end' || handle === 'curve'
                ? 'grabbing'
                : getHandleCursor(handle)
            );
            interactionRef.current = {
              type: 'resizing',
              elementId: singleEl.id,
              handle,
              startPoint: rawWorldPt,
              original: { ...singleEl, points: singleEl.points?.map((p) => ({ ...p })) },
            };
            return;
          }
        }
      }

      const hit = [...elements]
        .reverse()
        .find((el) => hitTestElement(el, rawWorldPt.x, rawWorldPt.y, 8 / viewport.zoom));

      if (hit) {
        setPressedElementId(hit.id);
        const hitGroupIds = hit.groupId
          ? elements.filter((e) => e.groupId === hit.groupId).map((e) => e.id)
          : [hit.id];

        let nextSel = new Set(selectedIds);
        if (e.shiftKey) {
          const allIn = hitGroupIds.every((id) => nextSel.has(id));
          for (const id of hitGroupIds) {
            if (allIn) nextSel.delete(id);
            else nextSel.add(id);
          }
        } else if (!hitGroupIds.every((id) => nextSel.has(id))) {
          nextSel = new Set(hitGroupIds);
        }
        setSelectedIds(nextSel);

        const originals = new Map<string, BoardElement>();
        for (const el of elements) {
          if (nextSel.has(el.id) && !el.locked) {
            originals.set(el.id, { ...el, points: el.points?.map((p) => ({ ...p })) });
          }
        }
        if (originals.size > 0) {
          setHoverCursor('move');
          interactionRef.current = { type: 'moving', startPoint: rawWorldPt, originals };
        }
      } else {
        if (!e.shiftKey) setSelectedIds(new Set());
        interactionRef.current = {
          type: 'marquee',
          startPoint: rawWorldPt,
          currentPoint: rawWorldPt,
        };
      }
      return;
    }

    let startPt = activeTool === 'freedraw' ? rawWorldPt : worldPt;
    let startBinding: ElementBinding | null = null;
    if (activeTool === 'line' || activeTool === 'arrow') {
      const anchor = findShapeAnchorSnap(rawWorldPt, elements, viewport.zoom);
      if (anchor) {
        startPt = anchor.point;
        startBinding = anchor.binding;
        setSnapIndicator(anchor.point);
      }
    }

    const newId = nanoid();
    const baseElement: BoardElement = {
      id: newId,
      type: activeTool,
      name: activeTool.charAt(0).toUpperCase() + activeTool.slice(1),
      x: startPt.x,
      y: startPt.y,
      width: 0,
      height: 0,
      roundness: activeTool === 'rectangle' ? style.roundness : 0,
      strokeColor: style.strokeColor,
      backgroundColor: style.backgroundColor,
      fillStyle: style.fillStyle,
      strokeWidth: style.strokeWidth,
      strokeStyle: style.strokeStyle,
      roughness: style.roughness,
      opacity: style.opacity,
      seed: Math.floor(Math.random() * 2_000_000_000),
      connectorType: activeTool === 'line' || activeTool === 'arrow' ? style.connectorType : undefined,
      startBinding,
      endBinding: null,
      points:
        activeTool === 'freedraw'
          ? [{ x: 0, y: 0 }]
          : activeTool === 'line' || activeTool === 'arrow'
            ? [
                { x: 0, y: 0 },
                { x: 0, y: 0 },
              ]
            : undefined,
      updatedAt: Date.now(),
    };

    setElements((prev) => [...prev, baseElement]);
    setSelectedIds(new Set());
    interactionRef.current = {
      type: 'drawing',
      elementId: newId,
      startPoint: startPt,
      startBinding,
      endBinding: null,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch' && touchPointsRef.current.has(e.pointerId)) {
      touchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touchPointsRef.current.size >= 2 && pinchStartRef.current) {
        const pts = Array.from(touchPointsRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        const start = pinchStartRef.current;
        const nextZoom = Math.min(4, Math.max(0.12, start.viewport.zoom * (dist / start.dist)));
        const wx = (start.midX - start.viewport.x) / start.viewport.zoom;
        const wy = (start.midY - start.viewport.y) / start.viewport.zoom;
        const nextVp: Viewport = {
          zoom: nextZoom,
          x: midX - wx * nextZoom,
          y: midY - wy * nextZoom,
        };
        viewportRef.current = nextVp;
        targetViewportRef.current = nextVp;
        setViewport(nextVp);
        return;
      }
    }

    const rawWorldPt = getWorldCoords(e);
    collab.emitCursorMove(rawWorldPt.x, rawWorldPt.y);

    const mode = interactionRef.current;

    if (mode.type === 'idle') {
      if (activeTool === 'laser' && !spacePressed && e.pointerType !== 'touch') {
        laserHoverPointRef.current = rawWorldPt;
        drawLaserOverlay();
      } else if (laserHoverPointRef.current) {
        laserHoverPointRef.current = null;
        drawLaserOverlay();
      }
      if (activeTool === 'line' || activeTool === 'arrow') {
        const anchor = findShapeAnchorSnap(rawWorldPt, elementsRef.current, viewport.zoom);
        setSnapIndicator(anchor ? anchor.point : null);
      } else if (snapIndicator) {
        setSnapIndicator(null);
      }

      // Dynamic hover cursor & handle highlight for crisp resize/endpoint feedback
      if (activeTool === 'selection' && !spacePressed) {
        if (selectedIds.size === 1) {
          const singleId = Array.from(selectedIds)[0];
          const singleEl = elementsRef.current.find((el) => el.id === singleId);
          if (singleEl && !singleEl.locked) {
            const h = getResizeHandleAtPosition(singleEl, rawWorldPt.x, rawWorldPt.y, viewport.zoom);
            if (h) {
              setHoveredHandle(h);
              setHoverCursor(getHandleCursor(h));
              return;
            }
          }
        }
        if (hoveredHandle) setHoveredHandle(null);
        const hitBody = [...elementsRef.current]
          .reverse()
          .some((el) => hitTestElement(el, rawWorldPt.x, rawWorldPt.y, 8 / viewport.zoom));
        setHoverCursor(hitBody ? 'move' : 'default');
      } else {
        if (hoveredHandle) setHoveredHandle(null);
      }
      return;
    }

    if (mode.type === 'panning') {
      setViewport({
        ...mode.origViewport,
        x: mode.origViewport.x + (e.clientX - mode.startX),
        y: mode.origViewport.y + (e.clientY - mode.startY),
      });
      return;
    }

    if (mode.type === 'laser') {
      laserHoverPointRef.current = e.pointerType === 'touch' ? null : rawWorldPt;
      appendLaserPoint(mode.trailId, rawWorldPt.x, rawWorldPt.y, '#ef4444');
      collab.emitLaserPoint(rawWorldPt.x, rawWorldPt.y, '#ef4444');
      return;
    }

    if (mode.type === 'erasing') {
      const hit = [...elementsRef.current]
        .reverse()
        .find((el) => !el.locked && hitTestElement(el, rawWorldPt.x, rawWorldPt.y, 10 / viewport.zoom));
      if (hit && !mode.pendingIds.has(hit.id)) {
        mode.pendingIds.add(hit.id);
        setErasingIds(new Set(mode.pendingIds));
      }
      return;
    }

    if (mode.type === 'marquee') {
      mode.currentPoint = rawWorldPt;
      drawFrame();
      return;
    }

    if (mode.type === 'drawing-textbox') {
      mode.currentPoint = snapPoint(rawWorldPt, snapToGrid);
      const w = Math.abs(mode.currentPoint.x - mode.startPoint.x);
      const h = Math.abs(mode.currentPoint.y - mode.startPoint.y);
      if (w >= 24) {
        const minX = Math.min(mode.startPoint.x, mode.currentPoint.x);
        const maxY = Math.max(mode.startPoint.y, mode.currentPoint.y);
        setActiveBadge({ x: minX + w / 2, y: maxY, text: `${Math.round(w)} × ${Math.round(h)}` });
      }
      drawFrame();
      return;
    }

    if (mode.type === 'drawing-screenshot') {
      mode.currentPoint = rawWorldPt;
      const w = Math.abs(mode.currentPoint.x - mode.startPoint.x);
      const h = Math.abs(mode.currentPoint.y - mode.startPoint.y);
      const minX = Math.min(mode.startPoint.x, mode.currentPoint.x);
      const maxY = Math.max(mode.startPoint.y, mode.currentPoint.y);
      setActiveBadge({ x: minX + w / 2, y: maxY, text: `${Math.round(w)} × ${Math.round(h)}` });
      drawFrame();
      return;
    }

    if (mode.type === 'rotating') {
      const currAngle = Math.atan2(rawWorldPt.y - mode.cy, rawWorldPt.x - mode.cx);
      let nextAngle = mode.origAngle + (currAngle - mode.startAngle);
      if (e.shiftKey) {
        const step = Math.PI / 12;
        nextAngle = Math.round(nextAngle / step) * step;
      }
      let rotatedEl: BoardElement | null = null;
      const next = elementsRef.current.map((el) => {
        if (el.id !== mode.elementId) return el;
        rotatedEl = { ...el, angle: nextAngle, updatedAt: Date.now() };
        return rotatedEl;
      });
      const conn = updateBoundConnectors(next, new Set([mode.elementId]));
      setElements(conn.elements);
      const deg = Math.round(((nextAngle * 180) / Math.PI + 360) % 360);
      setActiveBadge({ x: mode.cx, y: mode.cy + 40, text: `${deg}°` });
      if (rotatedEl) collab.emitElementUpdate(rotatedEl);
      if (conn.updatedConnectors.length > 0) collab.emitElementsUpsert(conn.updatedConnectors);
      return;
    }

    if (mode.type === 'moving') {
      let dx = snapValue(rawWorldPt.x - mode.startPoint.x, snapToGrid);
      let dy = snapValue(rawWorldPt.y - mode.startPoint.y, snapToGrid);

      if (!snapToGrid) {
        const movingOrigs = Array.from(mode.originals.values());
        const smart = computeSmartGuides(
          movingOrigs,
          elementsRef.current,
          selectedIds,
          dx,
          dy,
          viewport.zoom
        );
        dx = smart.snapDx;
        dy = smart.snapDy;
        setGuides(smart.guides);
      } else {
        setGuides([]);
      }

      const movedIds = new Set<string>();
      const movedList: BoardElement[] = [];
      const movedElements = elementsRef.current.map((el) => {
        const orig = mode.originals.get(el.id);
        if (!orig) return el;
        movedIds.add(el.id);
        const moved: BoardElement = {
          ...orig,
          x: orig.x + dx,
          y: orig.y + dy,
          updatedAt: Date.now(),
        };
        movedList.push(moved);
        return moved;
      });

      const conn = updateBoundConnectors(movedElements, movedIds);
      setElements(conn.elements);

      const allChanged = [...movedList, ...conn.updatedConnectors];
      if (allChanged.length === 1) collab.emitElementUpdate(allChanged[0]);
      else if (allChanged.length > 1) collab.emitElementsUpsert(allChanged);
      return;
    }

    if (mode.type === 'resizing') {
      let dx = snapValue(rawWorldPt.x - mode.startPoint.x, snapToGrid);
      let dy = snapValue(rawWorldPt.y - mode.startPoint.y, snapToGrid);
      let nextBinding: ElementBinding | null | undefined = undefined;

      if (
        (mode.original.type === 'line' || mode.original.type === 'arrow') &&
        (mode.handle === 'start' || mode.handle === 'end')
      ) {
        const anchor = findShapeAnchorSnap(
          rawWorldPt,
          elementsRef.current,
          viewport.zoom,
          mode.elementId
        );
        setSnapIndicator(anchor ? anchor.point : null);
        if (anchor && mode.original.points?.length) {
          const origPt =
            mode.handle === 'start'
              ? mode.original.points[0]
              : mode.original.points[mode.original.points.length - 1];
          dx = anchor.point.x - (mode.original.x + origPt.x);
          dy = anchor.point.y - (mode.original.y + origPt.y);
          nextBinding = anchor.binding;
        } else {
          nextBinding = null;
        }
      }

      let resized = resizeElementWithHandle(mode.original, mode.handle, dx, dy, e.shiftKey);
      if (resized.type === 'text' && (mode.handle === 'e' || mode.handle === 'w')) {
        const ctx = canvasRef.current?.getContext('2d');
        const fs = resized.fontSize || 22;
        if (ctx) {
          ctx.save();
          ctx.font = `500 ${fs}px ${getFontFamilyCss(resized.fontFamily || 'hand')}`;
          const lines = wrapTextLines(ctx, resized.text || '', Math.max(24, resized.width));
          ctx.restore();
          resized = {
            ...resized,
            height: Math.max(fs * 1.3, lines.length * fs * 1.25),
          };
        }
      }
      if (nextBinding !== undefined) {
        if (mode.handle === 'start') resized = { ...resized, startBinding: nextBinding };
        if (mode.handle === 'end') resized = { ...resized, endBinding: nextBinding };
      }

      if (mode.handle !== 'curve') {
        const b = getElementBounds(resized);
        setActiveBadge({
          x: b.minX + b.width / 2,
          y: b.maxY,
          text:
            resized.type === 'text'
              ? `${Math.round(resized.fontSize || 22)}px (${Math.round(b.width)}px)`
              : `${Math.round(b.width)} × ${Math.round(b.height)}`,
        });
      }

      const next = elementsRef.current.map((el) => (el.id === mode.elementId ? resized : el));
      const conn = updateBoundConnectors(next, new Set([mode.elementId]));
      setElements(conn.elements);
      collab.emitElementUpdate(resized);
      if (conn.updatedConnectors.length > 0) collab.emitElementsUpsert(conn.updatedConnectors);
      return;
    }

    if (mode.type === 'drawing') {
      let targetPt =
        activeTool === 'freedraw' ? rawWorldPt : snapPoint(rawWorldPt, snapToGrid);

      if (activeTool === 'line' || activeTool === 'arrow') {
        const anchor = findShapeAnchorSnap(
          rawWorldPt,
          elementsRef.current,
          viewport.zoom,
          mode.elementId
        );
        setSnapIndicator(anchor ? anchor.point : null);
        if (anchor) {
          targetPt = anchor.point;
          mode.endBinding = anchor.binding;
        } else {
          mode.endBinding = null;
        }
      }

      const rawDx = targetPt.x - mode.startPoint.x;
      const rawDy = targetPt.y - mode.startPoint.y;

      setElements((prev) =>
        prev.map((el) => {
          if (el.id !== mode.elementId) return el;
          let updated: BoardElement;
          if (el.type === 'freedraw') {
            const pts = el.points || [];
            const last = pts[pts.length - 1];
            if (last && Math.hypot(rawDx - last.x, rawDy - last.y) < 2) {
              return el;
            }
            updated = {
              ...el,
              points: [...pts, { x: rawDx, y: rawDy }],
              updatedAt: Date.now(),
            };
          } else if (el.type === 'line' || el.type === 'arrow') {
            const snapped = mode.endBinding
              ? { x: rawDx, y: rawDy }
              : constrainLineDelta(rawDx, rawDy, e.shiftKey);
            updated = {
              ...el,
              width: snapped.x,
              height: snapped.y,
              endBinding: mode.endBinding,
              points: [
                { x: 0, y: 0 },
                { x: snapped.x, y: snapped.y },
              ],
              updatedAt: Date.now(),
            };
            const len = Math.round(Math.hypot(snapped.x, snapped.y));
            setActiveBadge({ x: el.x + snapped.x, y: el.y + snapped.y, text: `${len}px` });
          } else {
            const boxed = constrainBoxDelta(rawDx, rawDy, e.shiftKey);
            updated = {
              ...el,
              width: boxed.x,
              height: boxed.y,
              updatedAt: Date.now(),
            };
            const b = getElementBounds(updated);
            setActiveBadge({
              x: b.minX + b.width / 2,
              y: b.maxY,
              text: `${Math.round(b.width)} × ${Math.round(b.height)}`,
            });
          }
          collab.emitElementUpdate(updated);
          return updated;
        })
      );
    }
  };

  const handlePointerUp = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (e && e.pointerType === 'touch') {
      touchPointsRef.current.delete(e.pointerId);
      if (touchPointsRef.current.size < 2 && pinchStartRef.current) {
        pinchStartRef.current = null;
        interactionRef.current = { type: 'idle' };
        return;
      }
    }

    const mode = interactionRef.current;
    interactionRef.current = { type: 'idle' };
    setPressedElementId(null);
    setSnapIndicator(null);
    setGuides([]);
    setActiveBadge(null);
    setHoverCursor('default');

    if (mode.type === 'laser') {
      if (e?.pointerType === 'touch') {
        laserHoverPointRef.current = null;
        drawLaserOverlay();
      }
      return;
    }

    if (mode.type === 'erasing') {
      if (mode.pendingIds.size > 0) {
        const ids = Array.from(mode.pendingIds);
        const next = elementsRef.current.filter((el) => !mode.pendingIds.has(el.id));
        setElements(next);
        commitHistory(next);
        collab.emitElementsDelete(ids);
      }
      setErasingIds(new Set());
      return;
    }

    if (mode.type === 'marquee') {
      const minX = Math.min(mode.startPoint.x, mode.currentPoint.x);
      const minY = Math.min(mode.startPoint.y, mode.currentPoint.y);
      const maxX = Math.max(mode.startPoint.x, mode.currentPoint.x);
      const maxY = Math.max(mode.startPoint.y, mode.currentPoint.y);

      if (maxX - minX > 4 || maxY - minY > 4) {
        const insideIds = new Set<string>();
        for (const el of elementsRef.current) {
          if (el.hidden) continue;
          const b = getElementBounds(el);
          if (b.minX <= maxX && b.maxX >= minX && b.minY <= maxY && b.maxY >= minY) {
            insideIds.add(el.id);
          }
        }
        setSelectedIds(insideIds);
      }
      drawFrame();
      return;
    }

    if (mode.type === 'drawing-textbox') {
      const minX = Math.min(mode.startPoint.x, mode.currentPoint.x);
      const minY = Math.min(mode.startPoint.y, mode.currentPoint.y);
      const boxW = Math.abs(mode.currentPoint.x - mode.startPoint.x);
      const autoFont = computeProportionalFontSize('open', viewport.zoom, style.fontSize);
      openTextDraft({
        id: nanoid(),
        mode: 'text',
        x: boxW >= 24 ? minX : mode.startPoint.x,
        y: boxW >= 24 ? minY : mode.startPoint.y,
        boxWidth: boxW >= 24 ? Math.max(60, boxW) : undefined,
        fontSize: autoFont,
        fontFamily: style.fontFamily,
        strokeColor: style.strokeColor,
        value: '',
        isNew: true,
      });
      drawFrame();
      return;
    }

    if (mode.type === 'drawing-screenshot') {
      const minX = Math.min(mode.startPoint.x, mode.currentPoint.x);
      const minY = Math.min(mode.startPoint.y, mode.currentPoint.y);
      const w = Math.abs(mode.currentPoint.x - mode.startPoint.x);
      const h = Math.abs(mode.currentPoint.y - mode.startPoint.y);
      if (w < 14 && h < 14) {
        const defW = 300 / Math.max(0.35, viewport.zoom);
        const defH = 200 / Math.max(0.35, viewport.zoom);
        setScreenshotRegion({
          x: mode.startPoint.x - defW / 2,
          y: mode.startPoint.y - defH / 2,
          width: defW,
          height: defH,
        });
      } else {
        setScreenshotRegion({
          x: minX,
          y: minY,
          width: Math.max(24, w),
          height: Math.max(24, h),
        });
      }
      if (!lockTool) setActiveTool('selection');
      drawFrame();
      return;
    }

    if (mode.type === 'moving') {
      const movedEls = elementsRef.current.filter((el) => mode.originals.has(el.id));
      commitHistory(elementsRef.current);
      if (movedEls.length === 1) collab.emitElementUpdate(movedEls[0], true);
      else if (movedEls.length > 1) collab.emitElementsUpsert(movedEls);
      return;
    }

    if (mode.type === 'resizing' || mode.type === 'rotating') {
      let target = elementsRef.current.find((el) => el.id === mode.elementId);
      if (mode.type === 'resizing' && target?.type === 'text') {
        const ctx = canvasRef.current?.getContext('2d');
        const fs = target.fontSize || 20;
        if (ctx) {
          ctx.save();
          ctx.font = `500 ${fs}px ${getFontFamilyCss(target.fontFamily || 'hand')}`;
          const lines = wrapTextLines(ctx, target.text || '', Math.max(30, target.width));
          ctx.restore();
          const measuredH = Math.max(fs * 1.3, lines.length * fs * 1.25);
          if (Math.abs(measuredH - target.height) > 1) {
            target = {
              ...target,
              height: measuredH,
              updatedAt: Date.now(),
            };
            elementsRef.current = elementsRef.current.map((el) =>
              el.id === target!.id ? target! : el
            );
            setElements(elementsRef.current);
          }
        }
      }
      if (target) collab.emitElementUpdate(target, true);
      commitHistory(elementsRef.current);
      return;
    }

    if (mode.type === 'drawing') {
      const created = elementsRef.current.find((el) => el.id === mode.elementId);
      if (!created) return;

      const normalized = normalizeBoxElement(created);
      const b = getElementBounds(normalized);
      const tooTiny = created.type !== 'freedraw' && b.width < 4 && b.height < 4;

      if (tooTiny) {
        const cleaned = elementsRef.current.filter((el) => el.id !== mode.elementId);
        setElements(cleaned);
        return;
      }

      const finalElements = elementsRef.current.map((el) =>
        el.id === mode.elementId ? normalized : el
      );
      setElements(finalElements);
      commitHistory(finalElements);
      collab.emitElementUpdate(normalized, true);

      if (!lockTool && created.type !== 'freedraw') {
        setActiveTool('selection');
        setSelectedIds(new Set([created.id]));
      }
    }
  };

  // Double-click edits text, adds/edits shape labels (sized proportionally!), or starts new text
  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isViewer) return;
    if (Date.now() - lastTextCommitAtRef.current < 420) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const worldPt = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, viewport);
    const hit = [...elementsRef.current]
      .reverse()
      .find((el) => hitTestElement(el, worldPt.x, worldPt.y, 10 / viewport.zoom));

    if (hit && hit.locked) return;

    if (hit && hit.type === 'text') {
      openTextDraft({
        id: hit.id,
        mode: 'text',
        x: hit.x,
        y: hit.y,
        boxWidth: hit.width > 30 ? hit.width : undefined,
        angle: hit.angle || 0,
        fontSize: hit.fontSize || computeProportionalFontSize('open', viewport.zoom, style.fontSize),
        fontFamily: hit.fontFamily || style.fontFamily,
        strokeColor: hit.strokeColor,
        value: hit.text || '',
        isNew: false,
      });
      return;
    }

    if (hit && hit.type === 'sticky') {
      const b = getElementBounds(hit);
      const shapeFont =
        hit.text?.trim() && hit.fontSize
          ? hit.fontSize
          : computeProportionalFontSize(hit, viewport.zoom);
      openTextDraft({
        id: hit.id,
        mode: 'shape',
        x: b.minX,
        y: b.minY,
        boxWidth: b.width,
        boxHeight: b.height,
        fontSize: shapeFont,
        fontFamily: hit.fontFamily || style.fontFamily,
        strokeColor: '#1e293b',
        value: hit.text || '',
        isNew: false,
      });
      return;
    }

    if (
      hit &&
      (hit.type === 'rectangle' ||
        hit.type === 'diamond' ||
        hit.type === 'ellipse' ||
        hit.type === 'triangle')
    ) {
      if (hit.text && hit.text.trim()) {
        const b = getElementBounds(hit);
        const shapeFont = hit.fontSize || computeProportionalFontSize(hit, viewport.zoom);
        openTextDraft({
          id: hit.id,
          mode: 'shape',
          x: b.minX,
          y: b.minY,
          boxWidth: b.width,
          boxHeight: b.height,
          fontSize: shapeFont,
          fontFamily: hit.fontFamily || style.fontFamily,
          strokeColor: hit.strokeColor,
          value: hit.text,
          isNew: false,
        });
        return;
      }
      // Create an independent movable/resizable textbox so it has its own endpoints
      const autoFont = computeProportionalFontSize(hit, viewport.zoom);
      openTextDraft({
        id: nanoid(),
        mode: 'text',
        x: worldPt.x,
        y: worldPt.y,
        fontSize: autoFont,
        fontFamily: style.fontFamily,
        strokeColor: style.strokeColor,
        value: '',
        isNew: true,
      });
      return;
    }

    if (hit && (hit.type === 'arrow' || hit.type === 'line')) {
      const b = getElementBounds(hit);
      const labelFont = Math.round(Math.max(13, Math.min(36, 15 / Math.max(0.25, viewport.zoom))));
      openTextDraft({
        id: hit.id,
        mode: 'shape',
        x: b.minX + b.width / 2 - 70,
        y: b.minY + b.height / 2 - 20,
        boxWidth: 140,
        boxHeight: 40,
        fontSize: labelFont,
        fontFamily: 'sans',
        strokeColor: hit.strokeColor,
        value: hit.text || '',
        isNew: false,
      });
      return;
    }

    if (activeTool === 'selection') {
      const autoFont = computeProportionalFontSize('open', viewport.zoom, style.fontSize);
      openTextDraft({
        id: nanoid(),
        mode: 'text',
        x: worldPt.x,
        y: worldPt.y,
        fontSize: autoFont,
        fontFamily: style.fontFamily,
        strokeColor: style.strokeColor,
        value: '',
        isNew: true,
      });
    }
  };

  // Non-passive global wheel & pinch listeners so browser page zoom NEVER scales toolbar/sidebars
  useEffect(() => {
    const onGlobalWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        setFollowingSocketId(null);

        const base = targetViewportRef.current;
        const clampedDelta = Math.max(-120, Math.min(120, e.deltaY));
        const factor = Math.exp(-clampedDelta * 0.0022);
        const nextZoom = Math.min(4, Math.max(0.12, base.zoom * factor));

        const canvas = canvasRef.current;
        const rect = canvas ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const wx = (sx - base.x) / base.zoom;
        const wy = (sy - base.y) / base.zoom;

        animateViewportTo(
          {
            zoom: nextZoom,
            x: sx - wx * nextZoom,
            y: sy - wy * nextZoom,
          },
          0.38
        );
        return;
      }

      if (e.target === canvasRef.current) {
        e.preventDefault();
        setFollowingSocketId(null);
        if (zoomRafRef.current !== null) {
          cancelAnimationFrame(zoomRafRef.current);
          zoomRafRef.current = null;
        }
        const dx = e.shiftKey && e.deltaX === 0 ? e.deltaY : e.deltaX;
        const dy = e.shiftKey && e.deltaX === 0 ? 0 : e.deltaY;
        const nextVp: Viewport = {
          ...viewportRef.current,
          x: viewportRef.current.x - dx,
          y: viewportRef.current.y - dy,
        };
        viewportRef.current = nextVp;
        targetViewportRef.current = nextVp;
        setViewport(nextVp);
      }
    };

    const preventGesture = (e: Event) => e.preventDefault();

    window.addEventListener('wheel', onGlobalWheel, { passive: false });
    window.addEventListener('gesturestart', preventGesture, { passive: false });
    window.addEventListener('gesturechange', preventGesture, { passive: false });
    return () => {
      window.removeEventListener('wheel', onGlobalWheel);
      window.removeEventListener('gesturestart', preventGesture);
      window.removeEventListener('gesturechange', preventGesture);
    };
  }, [animateViewportTo]);

  const handleZoomStep = (delta: number) => {
    setFollowingSocketId(null);
    const base = targetViewportRef.current;
    const factor = delta > 0 ? 1.2 : 0.83;
    const nextZoom = Math.min(4, Math.max(0.12, base.zoom * factor));
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const wx = (cx - base.x) / base.zoom;
    const wy = (cy - base.y) / base.zoom;
    animateViewportTo(
      {
        zoom: nextZoom,
        x: cx - wx * nextZoom,
        y: cy - wy * nextZoom,
      },
      0.24
    );
  };

  const handleImportJSON = (file: File) => {
    if (isViewer) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (Array.isArray(parsed.elements)) {
          applyFullReplace(parsed.elements);
          setSelectedIds(new Set());
          showToast('Loaded .xboard file');
        }
      } catch {
        showToast('Invalid .xboard JSON file');
      }
    };
    reader.readAsText(file);
  };

  const selectedElements = elements.filter((el) => selectedIds.has(el.id));
  const isTextActive =
    activeTool === 'text' ||
    activeTool === 'sticky' ||
    Boolean(textDraft) ||
    selectedElements.some((el) => el.type === 'text' || el.type === 'sticky' || Boolean(el.text?.trim()));
  const isConnectorActive =
    activeTool === 'arrow' ||
    activeTool === 'line' ||
    selectedElements.some((el) => el.type === 'arrow' || el.type === 'line');
  const isRectActive =
    activeTool === 'rectangle' || selectedElements.some((el) => el.type === 'rectangle');
  const isStickyActive =
    activeTool === 'sticky' ||
    (selectedElements.length > 0 && selectedElements.every((el) => el.type === 'sticky'));
  const hasGroupedSelection = selectedElements.some((el) => Boolean(el.groupId));
  const hasLockedSelection = selectedElements.some((el) => Boolean(el.locked));

  const showPropertiesPanel =
    !isViewer &&
    !screenshotRegion &&
    (Boolean(textDraft) ||
      selectedIds.size > 0 ||
      (activeTool !== 'selection' &&
        activeTool !== 'hand' &&
        activeTool !== 'eraser' &&
        activeTool !== 'comment' &&
        activeTool !== 'screenshot' &&
        activeTool !== 'laser'));

  const activeStylePanelValues: StyleOptions = useMemo(() => {
    if (textDraft) {
      return {
        ...style,
        strokeColor: textDraft.strokeColor,
        fontSize: Math.round(textDraft.fontSize),
        fontFamily: textDraft.fontFamily,
      };
    }
    if (selectedElements.length === 1) {
      const el = selectedElements[0];
      return {
        strokeColor: el.strokeColor,
        backgroundColor: el.backgroundColor,
        fillStyle: el.fillStyle,
        strokeWidth: el.strokeWidth,
        strokeStyle: el.strokeStyle,
        roughness: el.roughness,
        roundness: el.roundness || 0,
        opacity: el.opacity,
        fontSize: el.fontSize || style.fontSize,
        fontFamily: el.fontFamily || style.fontFamily,
        connectorType: el.connectorType || style.connectorType,
      };
    }
    return style;
  }, [selectedElements, style, textDraft]);

  const resolvedCanvasCursor =
    spacePressed || activeTool === 'hand'
      ? interactionRef.current.type === 'panning'
        ? 'grabbing'
        : 'grab'
      : activeTool === 'selection'
        ? hoverCursor
        : activeTool === 'laser'
          ? 'none'
          : activeTool === 'text'
            ? 'text'
            : 'crosshair';

  const followingName = followingSocketId
    ? collab.participants.find((p) => p.socketId === followingSocketId)?.name
    : null;

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        const rect = e.currentTarget.getBoundingClientRect();
        const dropWorld = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, viewport);

        // Image file drag-drop
        const files = Array.from(e.dataTransfer.files || []);
        const imageFile = files.find((f) => f.type.startsWith('image/'));
        if (imageFile) {
          insertImageFile(imageFile, dropWorld);
        }
      }}
      style={{ backgroundColor: (THEMES[theme] || THEMES.light).canvasBg }}
      className={`relative w-screen h-screen overflow-hidden ${
        isDarkTheme(theme) ? 'text-slate-100' : 'text-slate-900'
      }`}
    >
      {/* Non-Overlapping Top Header: Brand (Left) + Toolbar (Center on lg, Bottom on mobile) + Live/Theme/Export (Right) */}
      <header className="fixed top-3 left-3 right-3 z-30 flex items-start justify-between gap-1.5 sm:gap-2 pointer-events-none">
        <div
          className={`pointer-events-auto shrink-0 flex items-center gap-1.5 sm:gap-2 px-1.5 sm:px-2.5 py-1.5 rounded-2xl ${getThemeSurfaceClass(theme)}`}
        >
          <button
            onClick={() => {
              setCanvases((prev) => {
                const updated = snapshotCurrentCanvas(prev);
                saveAllLocalCanvases(updated);
                return updated;
              });
              setDashboardOpen(true);
            }}
            title="Open Canvases"
            className={`p-1.5 rounded-xl cursor-pointer ${getDoodleButtonClass(theme, false)}`}
          >
            <LayoutGrid className="w-4 h-4" />
          </button>

          <div
            className={`w-6 h-6 rounded-lg font-bold text-xs flex items-center justify-center shrink-0 ${
              isDoodleTheme(theme)
                ? 'bg-amber-300 border-2 border-neutral-900 text-neutral-950 shadow-[1.5px_1.5px_0px_#111827]'
                : isDarkTheme(theme)
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white'
            }`}
          >
            xB
          </div>

          {editingTitle && !isViewer ? (
            <input
              type="text"
              autoFocus
              value={boardName}
              onChange={(e) => setBoardName(e.target.value)}
              onBlur={() => {
                setEditingTitle(false);
                const cleaned = boardName.trim() || 'Untitled Canvas';
                setBoardName(cleaned);
                collab.emitBoardRename(cleaned);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'Escape') {
                  (e.target as HTMLInputElement).blur();
                }
              }}
              className="w-20 sm:w-28 text-xs font-semibold bg-transparent border-b border-indigo-500 outline-none"
            />
          ) : (
            <button
              onClick={() => !isViewer && setEditingTitle(true)}
              title={isViewer ? boardName : 'Click to rename canvas'}
              className="text-xs font-semibold tracking-tight max-w-[58px] sm:max-w-[105px] truncate cursor-pointer hover:opacity-75 transition-opacity"
            >
              {boardName}
            </button>
          )}

          {isViewer && (
            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-500">
              View
            </span>
          )}
        </div>

        <div className="lg:min-w-0 lg:flex-1 lg:flex lg:justify-center pointer-events-none">
          <Toolbar
            activeTool={activeTool}
            onSelectTool={setActiveTool}
            lockTool={lockTool}
            onToggleLock={() => setLockTool((v) => !v)}
            canUndo={historyState.index > 0}
            canRedo={historyState.index < historyState.stack.length - 1}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onClear={() => {
              if (elements.length > 0) setClearConfirmOpen(true);
            }}
            onUploadImage={(f) => insertImageFile(f)}
            onOpenGifPicker={() => setGifModalOpen(true)}
            isViewer={isViewer}
            theme={theme}
          />
        </div>

        <RoomBar
          roomKey={collab.roomKey}
          connected={collab.connected}
          participants={collab.participants}
          inCall={collab.inCall}
          isMuted={collab.isMuted}
          unreadChatCount={unreadChatCount}
          roomPanelOpen={roomPanelOpen}
          theme={theme}
          onOpenRoomModal={() => setRoomModalOpen(true)}
          onToggleRoomPanel={() => setRoomPanelOpen((v) => !v)}
          onJoinCall={collab.joinCall}
          onLeaveCall={collab.leaveCall}
          onToggleMute={collab.toggleMute}
          onLeaveRoom={handleLeaveRoom}
          onToggleTheme={() => setTheme((t) => cycleTheme(t))}
          onExportPNG={() => exportToPNG(elements, theme)}
          onCopyPNG={async () => {
            const ok = await copyPNGToClipboard(elements, theme);
            showToast(ok ? 'Copied PNG to clipboard!' : 'Could not copy PNG (draw something first)');
          }}
          onExportSVG={() => exportToSVG(elements, theme)}
          onExportPDF={() => exportToPDF(elements, theme)}
          onExportJSON={() => exportToJSON(elements, collab.roomKey)}
          onImportJSON={handleImportJSON}
        />
      </header>

      {/* Following Banner */}
      {followingName && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-600 text-white text-xs font-semibold shadow-lg">
          <Eye className="w-3.5 h-3.5 animate-pulse" />
          <span>Following {followingName}&apos;s viewport</span>
          <button
            onClick={() => setFollowingSocketId(null)}
            className="ml-1 px-2 py-0.5 rounded-full bg-white/20 hover:bg-white/30 text-[10px] cursor-pointer"
          >
            Stop
          </button>
        </div>
      )}

      {/* Main Drawing Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          if (laserHoverPointRef.current) {
            laserHoverPointRef.current = null;
            drawLaserOverlay();
          }
        }}
        onDoubleClick={handleDoubleClick}
        style={{ cursor: resolvedCanvasCursor }}
        className="block w-full h-full touch-none"
      />

      {/* Lightweight Laser Pointer Overlay Canvas (60fps trails without main-canvas redraw) */}
      <canvas
        ref={laserCanvasRef}
        className="pointer-events-none fixed inset-0 z-10 block w-full h-full"
      />

      {/* Back to Content Pill when scrolled far away */}
      {isContentOffscreen && (
        <button
          onClick={handleFitToContent}
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xl cursor-pointer transition-all"
        >
          <Compass className="w-3.5 h-3.5" />
          Back to Content
        </button>
      )}

      {/* Unified Inline Textbox Editor (Single Outline + Move, Resize & Rotate Handles) */}
      {textDraft && textEditorMetrics && (
        <UnifiedTextBoxEditor
          draft={textDraft}
          metrics={textEditorMetrics}
          zoom={viewport.zoom}
          theme={theme}
          textAreaRef={textAreaRef}
          onChangeDraft={(updater) => setTextDraft((prev) => (prev ? updater(prev) : null))}
          onCommit={commitTextDraft}
        />
      )}

      {/* Customizable 8-Pointer Rectangular Screenshot Capture */}
      {screenshotRegion && (
        <ScreenshotOverlay
          region={screenshotRegion}
          viewport={viewport}
          theme={theme}
          onChangeRegion={setScreenshotRegion}
          onConfirm={handleConfirmScreenshot}
          onCancel={() => {
            setScreenshotRegion(null);
            setActiveTool('selection');
          }}
        />
      )}

      {/* Floating Panels */}

      {showPropertiesPanel && (
        <PropertiesPanel
          style={activeStylePanelValues}
          onChangeStyle={handleChangeStyle}
          selectionCount={selectedIds.size}
          isTextActive={isTextActive}
          isConnectorActive={isConnectorActive}
          isRectActive={isRectActive}
          isStickyActive={isStickyActive}
          hasGroupedSelection={hasGroupedSelection}
          hasLockedSelection={hasLockedSelection}
          onDuplicate={handleDuplicate}
          onGroup={handleGroup}
          onUngroup={handleUngroup}
          onToggleLockElements={handleToggleLockElements}
          onAlign={handleAlign}
          onDistribute={handleDistribute}
          onBringForward={() => handleReorder('forward')}
          onSendBackward={() => handleReorder('backward')}
          onDeleteSelected={handleDeleteSelected}
          theme={theme}
        />
      )}

      {collab.roomKey && (
        <RoomPanel
          isOpen={roomPanelOpen}
          onClose={() => setRoomPanelOpen(false)}
          roomKey={collab.roomKey}
          myRole={collab.myRole}
          defaultPermission={collab.defaultPermission}
          followingSocketId={followingSocketId}
          participants={collab.participants}
          selfSocketId={collab.selfSocketId}
          messages={collab.messages}
          onSendMessage={collab.sendChatMessage}
          onFollowUser={(sid) => setFollowingSocketId(sid)}
          onChangePermission={collab.emitRoomPermission}
          onLeaveRoom={handleLeaveRoom}
          theme={theme}
        />
      )}

      <CommentsPanel
        comments={comments}
        activeCommentId={activeCommentId}
        pendingPin={pendingCommentPin}
        onCancelPending={() => setPendingCommentPin(null)}
        onSubmitNew={(text) => {
          if (!pendingCommentPin) return;
          if (collab.roomKey) {
            collab.addComment(pendingCommentPin.x, pendingCommentPin.y, text, pendingCommentPin.elementId);
          } else {
            const c: CommentThread = {
              id: `c-${Date.now()}`,
              elementId: pendingCommentPin.elementId,
              x: pendingCommentPin.x,
              y: pendingCommentPin.y,
              authorName: userName,
              authorColor: userColor,
              text,
              resolved: false,
              createdAt: Date.now(),
              replies: [],
            };
            setComments((prev) => [...prev, c]);
          }
          setPendingCommentPin(null);
          if (!lockTool) setActiveTool('selection');
        }}
        onSelectComment={setActiveCommentId}
        onReply={(cid, text) => {
          if (collab.roomKey) {
            collab.replyComment(cid, text);
          } else {
            setComments((prev) =>
              prev.map((c) =>
                c.id === cid
                  ? {
                      ...c,
                      replies: [
                        ...c.replies,
                        {
                          id: `r-${Date.now()}`,
                          authorName: userName,
                          authorColor: userColor,
                          text,
                          createdAt: Date.now(),
                        },
                      ],
                    }
                  : c
              )
            );
          }
        }}
        onResolve={(cid, resolved) => {
          if (collab.roomKey) collab.resolveComment(cid, resolved);
          else setComments((prev) => prev.map((c) => (c.id === cid ? { ...c, resolved } : c)));
        }}
        onDelete={(cid) => {
          if (collab.roomKey) collab.deleteComment(cid);
          else setComments((prev) => prev.filter((c) => c.id !== cid));
          if (activeCommentId === cid) setActiveCommentId(null);
        }}
        theme={theme}
      />

      <AddGifModal
        isOpen={gifModalOpen}
        onClose={() => setGifModalOpen(false)}
        onInsertGifFile={(file) => insertImageFile(file)}
        onInsertGifUrl={(url) => insertImageSource(url, 'GIF')}
        theme={theme}
      />

      <ZoomControls
        zoom={viewport.zoom}
        showGrid={showGrid}
        snapToGrid={snapToGrid}
        onZoomIn={() => handleZoomStep(0.15)}
        onZoomOut={() => handleZoomStep(-0.15)}
        onResetZoom={() => {
          setFollowingSocketId(null);
          animateViewportTo({ x: 0, y: 0, zoom: 1 }, 0.24);
        }}
        onFitToContent={handleFitToContent}
        onToggleGrid={() => setShowGrid((g) => !g)}
        onToggleSnap={() => setSnapToGrid((s) => !s)}
        theme={theme}
      />

      <AddGifModal
        isOpen={gifModalOpen}
        onClose={() => setGifModalOpen(false)}
        onInsertGifFile={(file) => insertImageFile(file)}
        onInsertGifUrl={(url) => insertImageSource(url, 'GIF')}
        theme={theme}
      />

      {/* Bottom-Right Help Button (Desktop shortcuts) */}
      <button
        onClick={() => setHelpOpen((v) => !v)}
        title="Shortcuts & Tips"
        className={`hidden lg:inline-flex fixed bottom-3 right-3 z-20 p-2 rounded-xl cursor-pointer ${getThemeSurfaceClass(theme)}`}
      >
        <HelpCircle className="w-4 h-4" />
      </button>

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-14 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium shadow-xl border border-slate-700">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Error Banner */}
      {collab.errorMessage && !roomModalOpen && (
        <div className="fixed bottom-14 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-medium shadow-xl">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{collab.errorMessage}</span>
          <button onClick={collab.clearError} className="ml-2 hover:opacity-80 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Empty Canvas Welcome Hint */}
      {elements.length === 0 && !textDraft && !dashboardOpen && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center z-10">
          <div className="text-center max-w-md px-6 opacity-55">
            <p className="font-hand text-3xl font-bold mb-1">Welcome to xBoard</p>
            <p className="text-xs leading-relaxed">
              Scroll to pan around, <span className="font-mono-ui font-semibold">Ctrl+Scroll</span>{' '}
              (or pinch) to zoom, or double-click anywhere to start typing and resizing freely.
            </p>
          </div>
        </div>
      )}

      <WorkspaceDashboard
        isOpen={dashboardOpen}
        onClose={() => setDashboardOpen(false)}
        canvases={canvases}
        activeCanvasId={activeCanvasId}
        onOpenCanvas={(id) => {
          const updated = snapshotCurrentCanvas(canvases);
          const target = updated.find((c) => c.id === id);
          if (!target) return;
          saveAllLocalCanvases(updated);
          setCanvases(updated);
          switchToCanvasRecord(target);
          setDashboardOpen(false);
        }}
        onCreateCanvas={(name) => {
          const updated = snapshotCurrentCanvas(canvases);
          const created = buildLocalCanvasRecord(name, []);
          const next = [created, ...updated];
          saveAllLocalCanvases(next);
          setCanvases(next);
          switchToCanvasRecord(created);
          setDashboardOpen(false);
          showToast(`Created "${created.name}"`);
        }}
        onRenameCanvas={(id, name) => {
          const cleaned = name.trim() || 'Untitled Canvas';
          setCanvases((prev) => {
            const next = prev.map((c) =>
              c.id === id ? { ...c, name: cleaned, updatedAt: Date.now() } : c
            );
            saveAllLocalCanvases(next);
            return next;
          });
          if (id === activeCanvasId && !collab.roomKey) {
            setBoardName(cleaned);
          }
        }}
        onToggleFavorite={(id) => {
          setCanvases((prev) => {
            const next = prev.map((c) =>
              c.id === id ? { ...c, isFavorite: !c.isFavorite } : c
            );
            saveAllLocalCanvases(next);
            return next;
          });
        }}
        onDuplicateCanvas={(id) => {
          const base = snapshotCurrentCanvas(canvases);
          const src = base.find((c) => c.id === id);
          if (!src) return;
          const copy = buildLocalCanvasRecord(`${src.name} (Copy)`, src.elements);
          copy.thumbnail = src.thumbnail;
          const next = [copy, ...base];
          saveAllLocalCanvases(next);
          setCanvases(next);
          showToast(`Duplicated "${src.name}"`);
        }}
        onTrashCanvas={(id, permanent) => {
          const base = snapshotCurrentCanvas(canvases);
          let next = permanent
            ? base.filter((c) => c.id !== id)
            : base.map((c) => (c.id === id ? { ...c, isTrashed: true } : c));
          const activeExists = next.some((c) => c.id === activeCanvasId && !c.isTrashed);
          if (!activeExists) {
            const fallback = next.find((c) => !c.isTrashed);
            if (fallback) {
              switchToCanvasRecord(fallback);
            } else {
              const fresh = buildLocalCanvasRecord('Untitled Canvas', []);
              next = [fresh, ...next];
              switchToCanvasRecord(fresh);
            }
          }
          saveAllLocalCanvases(next);
          setCanvases(next);
        }}
        onRestoreCanvas={(id) => {
          setCanvases((prev) => {
            const next = prev.map((c) => (c.id === id ? { ...c, isTrashed: false } : c));
            saveAllLocalCanvases(next);
            return next;
          });
        }}
        theme={theme}
        onToggleTheme={() => setTheme((t) => cycleTheme(t))}
      />

      {clearConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4">
          <div
            className={`w-full max-w-xs rounded-2xl border p-5 shadow-2xl ${
              isDarkTheme(theme)
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            <h3 className="font-bold text-sm mb-1.5">Clear entire canvas?</h3>
            <p className="text-xs opacity-70 mb-4">
              {collab.roomKey
                ? 'This will clear the shared board for everyone in the room (undoable with Ctrl+Z).'
                : 'This will remove all shapes from your current board (undoable with Ctrl+Z).'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setClearConfirmOpen(false)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                  isDarkTheme(theme) ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                }`}
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmClear}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                Clear Canvas
              </button>
            </div>
          </div>
        </div>
      )}

      {helpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4">
          <div
            className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl ${
              isDarkTheme(theme)
                ? 'bg-slate-900 border-slate-700 text-slate-100'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-sm">Keyboard Shortcuts</h3>
              <button onClick={() => setHelpOpen(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5 text-xs">
              {[
                ['Scroll / Space+Drag', 'Pan smoothly anywhere on canvas'],
                ['Ctrl+Scroll / Pinch', 'Zoom smoothly at cursor'],
                ['Shift + 1', 'Fit all shapes in view'],
                ['1–0, Y, S, C, K', 'Tools (Sticky=S, Comment=C, Laser=K)'],
                ['Shift + Draw / Resize', 'Square, circle, aspect lock, or 15° snap'],
                ['Double-click Shape / Canvas', 'Label shape or add/edit text'],
                ['Ctrl + G / Ctrl + Shift + G', 'Group / Ungroup selection'],
                ['Ctrl + L / Ctrl + D', 'Lock / Duplicate selection'],
                ['Ctrl + C / V / A', 'Copy, paste, select all'],
                ['Ctrl + Z / Ctrl + Shift + Z', 'Undo / Redo'],
              ].map(([key, desc]) => (
                <div key={key} className="flex justify-between gap-3 py-1 border-b border-slate-500/15">
                  <span className="font-mono-ui font-semibold text-indigo-500">{key}</span>
                  <span className="opacity-75 text-right">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <LiveRoomModal
        isOpen={roomModalOpen}
        onClose={() => setRoomModalOpen(false)}
        initialRoomKey={initialRoomParam}
        defaultName={userName}
        defaultColor={userColor}
        currentRoomKey={collab.roomKey}
        connecting={collab.connecting}
        serverStatus={collab.serverStatus}
        errorMessage={collab.errorMessage}
        onRetryServerCheck={collab.checkServerStatus}
        theme={theme}
        onCreateRoom={async (name, color) => {
          setUserName(name);
          setUserColor(color);
          localStorage.setItem(USER_NAME_KEY, name);
          const createdKey = await collab.createLiveRoom(
            name,
            color,
            elements,
            boardName
          );
          if (createdKey) {
            window.history.replaceState({}, '', `?room=${createdKey}`);
            setRoomModalOpen(false);
            showToast(`Live room ${createdKey} ready!`);
          }
        }}
        onJoinRoom={async (key, name, color) => {
          setUserName(name);
          setUserColor(color);
          localStorage.setItem(USER_NAME_KEY, name);
          const ok = await collab.joinRoom(key, name, color, {
            requestedRole: initialModeParam,
          });
          if (ok) {
            window.history.replaceState({}, '', `?room=${key}`);
            setRoomModalOpen(false);
            showToast(`Joined room ${key}`);
          }
        }}
        onGoOffline={() => {
          returnToLocalCanvas();
          setRoomModalOpen(false);
          showToast('Left live room');
        }}
      />
    </div>
  );
}

export default App;
