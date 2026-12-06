export type ToolType =
  | 'selection'
  | 'hand'
  | 'rectangle'
  | 'diamond'
  | 'ellipse'
  | 'triangle'
  | 'arrow'
  | 'line'
  | 'freedraw'
  | 'text'
  | 'sticky'
  | 'comment'
  | 'eraser'
  | 'screenshot'
  | 'laser';

export type ElementType =
  | 'rectangle'
  | 'diamond'
  | 'ellipse'
  | 'triangle'
  | 'arrow'
  | 'line'
  | 'freedraw'
  | 'text'
  | 'sticky'
  | 'image';

export type FillStyle = 'hachure' | 'solid' | 'cross-hatch';
export type StrokeStyle = 'solid' | 'dashed' | 'dotted';
export type FontFamily = 'hand' | 'sans' | 'mono';
export type ThemeMode = 'light' | 'dark' | 'doodle';
export type ConnectorType = 'straight' | 'curved' | 'elbow';
export type AnchorSide = 'top' | 'right' | 'bottom' | 'left' | 'center';

export type ResizeHandle =
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'
  | 'start'
  | 'end'
  | 'curve'
  | 'rotate';

export interface Point {
  x: number;
  y: number;
}

export interface LaserPoint {
  x: number;
  y: number;
  t: number;
}

export interface LaserTrail {
  id: string;
  color: string;
  points: LaserPoint[];
}

export interface ElementBinding {
  elementId: string;
  anchor: AnchorSide;
}

export interface StyleOptions {
  strokeColor: string;
  backgroundColor: string;
  fillStyle: FillStyle;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  roughness: number;
  roundness: number;
  opacity: number;
  fontSize: number;
  fontFamily: FontFamily;
  connectorType: ConnectorType;
}

export interface BoardElement {
  id: string;
  type: ElementType;
  name?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  angle?: number;
  roundness?: number;
  strokeColor: string;
  backgroundColor: string;
  fillStyle: FillStyle;
  strokeWidth: number;
  strokeStyle: StrokeStyle;
  roughness: number;
  opacity: number;
  seed: number;
  points?: Point[];
  connectorType?: ConnectorType;
  curveOffset?: Point;
  startBinding?: ElementBinding | null;
  endBinding?: ElementBinding | null;
  text?: string;
  fontSize?: number;
  fontFamily?: FontFamily;
  imageData?: string;
  groupId?: string;
  locked?: boolean;
  hidden?: boolean;
  updatedAt?: number;
}

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

export interface GuideLine {
  axis: 'x' | 'y';
  pos: number;
  start: number;
  end: number;
}

export interface CommentReply {
  id: string;
  authorName: string;
  authorColor: string;
  text: string;
  createdAt: number;
}

export interface CommentThread {
  id: string;
  elementId?: string;
  x: number;
  y: number;
  authorName: string;
  authorColor: string;
  text: string;
  resolved: boolean;
  createdAt: number;
  replies: CommentReply[];
}

export interface BoardVersion {
  id: string;
  name: string;
  elements: BoardElement[];
  createdBy: string;
  createdAt: number;
}

export interface Participant {
  socketId: string;
  userId?: string;
  name: string;
  color: string;
  role: 'editor' | 'viewer';
  inCall: boolean;
  isMuted: boolean;
  isSpeaking?: boolean;
  cursor?: Point;
  viewport?: Viewport;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  text: string;
  timestamp: number;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  bio?: string;
}

export interface BoardSummary {
  roomKey: string;
  name: string;
  ownerName: string;
  folder: string;
  isFavorite: boolean;
  isTrashed: boolean;
  trashedAt?: string | null;
  sharedWithEmails: string[];
  defaultPermission: 'editor' | 'viewer';
  thumbnail?: string;
  lastEditedBy?: string;
  elementCount: number;
  lastActiveAt: string;
  updatedAt: string;
  createdAt: string;
}
