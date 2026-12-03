import mongoose, { Document, Schema } from 'mongoose';
import { BoardElement, BoardVersion, CommentThread } from '../types/board';

export interface IBoard extends Document {
  roomKey: string;
  name: string;
  ownerId?: mongoose.Types.ObjectId | null;
  ownerName?: string;
  folder: string;
  isFavorite: boolean;
  isTrashed: boolean;
  trashedAt?: Date | null;
  sharedWithEmails: string[];
  defaultPermission: 'editor' | 'viewer';
  thumbnail?: string;
  lastEditedBy?: string;
  elements: BoardElement[];
  comments: CommentThread[];
  versions: BoardVersion[];
  lastActiveAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const BoardSchema = new Schema<IBoard>(
  {
    roomKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
      uppercase: true,
      trim: true,
    },
    name: {
      type: String,
      default: 'Untitled xBoard',
      trim: true,
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    ownerName: {
      type: String,
      default: 'Workspace Guest',
    },
    folder: {
      type: String,
      default: 'General',
      trim: true,
    },
    isFavorite: {
      type: Boolean,
      default: false,
    },
    isTrashed: {
      type: Boolean,
      default: false,
      index: true,
    },
    trashedAt: {
      type: Date,
      default: null,
    },
    sharedWithEmails: {
      type: [String],
      default: [],
    },
    defaultPermission: {
      type: String,
      enum: ['editor', 'viewer'],
      default: 'editor',
    },
    thumbnail: {
      type: String,
      default: '',
    },
    lastEditedBy: {
      type: String,
      default: '',
    },
    elements: {
      type: [Schema.Types.Mixed] as unknown as BoardElement[],
      default: [],
    },
    comments: {
      type: [Schema.Types.Mixed] as unknown as CommentThread[],
      default: [],
    },
    versions: {
      type: [Schema.Types.Mixed] as unknown as BoardVersion[],
      default: [],
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

export const Board = mongoose.model<IBoard>('Board', BoardSchema);
