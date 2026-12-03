import { nanoid } from 'nanoid';
import { BoardElement, ElementType } from '../types/board';

export type LibraryGroupId = 'flowchart' | 'architecture' | 'wireframe';

export interface LibraryShapeItem {
  id: string;
  group: LibraryGroupId;
  name: string;
  previewKind:
    | 'pill'
    | 'process'
    | 'diamond'
    | 'database'
    | 'triangle'
    | 'service'
    | 'gateway'
    | 'queue'
    | 'cloud'
    | 'browser'
    | 'mobile'
    | 'sticky'
    | 'card'
    | 'button';
  color: string;
  build: (centerX: number, centerY: number) => BoardElement[];
}

export interface CustomLibraryItem {
  id: string;
  name: string;
  elements: BoardElement[];
}

const seed = () => Math.floor(Math.random() * 2_000_000_000);

const makeShape = (
  type: ElementType,
  cx: number,
  cy: number,
  w: number,
  h: number,
  text: string,
  opts: Partial<BoardElement> = {}
): BoardElement => ({
  id: nanoid(),
  type,
  name: text.split('\n')[0] || type,
  x: cx - w / 2,
  y: cy - h / 2,
  width: w,
  height: h,
  strokeColor: '#1e1e1e',
  backgroundColor: 'transparent',
  fillStyle: 'solid',
  strokeWidth: 2,
  strokeStyle: 'solid',
  roughness: 0.9,
  roundness: 8,
  opacity: 100,
  seed: seed(),
  text,
  fontSize: Math.round(Math.max(15, Math.min(24, Math.min(w * 0.14, h * 0.25)))),
  fontFamily: 'sans',
  updatedAt: Date.now(),
  ...opts,
});

export const LIBRARY_GROUPS: { id: LibraryGroupId; label: string }[] = [
  { id: 'flowchart', label: 'Flowchart' },
  { id: 'architecture', label: 'Architecture' },
  { id: 'wireframe', label: 'UI & Notes' },
];

export const BUILTIN_LIBRARY_ITEMS: LibraryShapeItem[] = [
  // 1. Flowchart
  {
    id: 'flow-pill',
    group: 'flowchart',
    name: 'Start / End',
    previewKind: 'pill',
    color: '#bbf7d0',
    build: (cx, cy) => [
      makeShape('rectangle', cx, cy, 150, 58, 'Start', {
        backgroundColor: '#bbf7d0',
        roundness: 28,
      }),
    ],
  },
  {
    id: 'flow-process',
    group: 'flowchart',
    name: 'Process Step',
    previewKind: 'process',
    color: '#bfdbfe',
    build: (cx, cy) => [
      makeShape('rectangle', cx, cy, 170, 80, 'Process', {
        backgroundColor: '#bfdbfe',
        roundness: 8,
      }),
    ],
  },
  {
    id: 'flow-decision',
    group: 'flowchart',
    name: 'Decision',
    previewKind: 'diamond',
    color: '#fde68a',
    build: (cx, cy) => [
      makeShape('diamond', cx, cy, 150, 105, 'Condition?', {
        backgroundColor: '#fde68a',
      }),
    ],
  },
  {
    id: 'flow-db',
    group: 'flowchart',
    name: 'Data Store',
    previewKind: 'database',
    color: '#e9d5ff',
    build: (cx, cy) => [
      makeShape('ellipse', cx, cy, 140, 88, 'Database', {
        backgroundColor: '#e9d5ff',
      }),
    ],
  },
  {
    id: 'flow-tri',
    group: 'flowchart',
    name: 'Signal / Merge',
    previewKind: 'triangle',
    color: '#fecaca',
    build: (cx, cy) => [
      makeShape('triangle', cx, cy, 125, 105, 'Merge', {
        backgroundColor: '#fecaca',
      }),
    ],
  },

  // 2. Architecture
  {
    id: 'arch-client',
    group: 'architecture',
    name: 'Client App',
    previewKind: 'browser',
    color: '#bfdbfe',
    build: (cx, cy) => [
      makeShape('rectangle', cx, cy, 165, 85, 'Web / Mobile\nClient', {
        backgroundColor: '#bfdbfe',
        roundness: 12,
      }),
    ],
  },
  {
    id: 'arch-gateway',
    group: 'architecture',
    name: 'API Gateway',
    previewKind: 'gateway',
    color: '#fde68a',
    build: (cx, cy) => [
      makeShape('diamond', cx, cy, 145, 105, 'API\nGateway', {
        backgroundColor: '#fde68a',
      }),
    ],
  },
  {
    id: 'arch-service',
    group: 'architecture',
    name: 'Microservice',
    previewKind: 'service',
    color: '#bbf7d0',
    build: (cx, cy) => [
      makeShape('rectangle', cx, cy, 175, 80, 'Service API', {
        backgroundColor: '#bbf7d0',
        roundness: 10,
      }),
    ],
  },
  {
    id: 'arch-queue',
    group: 'architecture',
    name: 'Queue / Cache',
    previewKind: 'queue',
    color: '#fecaca',
    build: (cx, cy) => [
      makeShape('rectangle', cx, cy, 165, 65, 'Redis / Queue', {
        backgroundColor: '#fecaca',
        roundness: 16,
        strokeStyle: 'dashed',
      }),
    ],
  },
  {
    id: 'arch-cloud',
    group: 'architecture',
    name: 'Zone Box',
    previewKind: 'cloud',
    color: 'transparent',
    build: (cx, cy) => [
      makeShape('rectangle', cx, cy, 320, 220, '', {
        backgroundColor: 'transparent',
        strokeStyle: 'dashed',
        roundness: 14,
      }),
    ],
  },

  // 3. UI & Notes
  {
    id: 'ui-sticky',
    group: 'wireframe',
    name: 'Sticky Note',
    previewKind: 'sticky',
    color: '#fef08a',
    build: (cx, cy) => [
      makeShape('sticky', cx, cy, 175, 145, 'Note...', {
        backgroundColor: '#fef08a',
        strokeColor: '#1e293b',
        roughness: 0,
        fontFamily: 'hand',
        fontSize: 20,
      }),
    ],
  },
  {
    id: 'ui-browser',
    group: 'wireframe',
    name: 'Web Frame',
    previewKind: 'browser',
    color: '#f1f5f9',
    build: (cx, cy) => [
      makeShape('rectangle', cx, cy, 360, 230, '', {
        backgroundColor: '#f8fafc',
        roundness: 12,
        roughness: 0.4,
      }),
    ],
  },
  {
    id: 'ui-mobile',
    group: 'wireframe',
    name: 'Phone Frame',
    previewKind: 'mobile',
    color: '#f1f5f9',
    build: (cx, cy) => [
      makeShape('rectangle', cx, cy, 180, 320, '', {
        backgroundColor: '#f8fafc',
        roundness: 20,
        roughness: 0.4,
      }),
    ],
  },
  {
    id: 'ui-card',
    group: 'wireframe',
    name: 'UI Card',
    previewKind: 'card',
    color: '#ffffff',
    build: (cx, cy) => [
      makeShape('rectangle', cx, cy, 200, 125, 'Card Title', {
        backgroundColor: '#ffffff',
        roundness: 12,
        roughness: 0.5,
      }),
    ],
  },
  {
    id: 'ui-button',
    group: 'wireframe',
    name: 'CTA Button',
    previewKind: 'button',
    color: '#bfdbfe',
    build: (cx, cy) => [
      makeShape('rectangle', cx, cy, 145, 48, 'Continue', {
        backgroundColor: '#bfdbfe',
        roundness: 12,
        roughness: 0.4,
      }),
    ],
  },
];
