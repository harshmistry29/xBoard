import { Server, Socket } from 'socket.io';
import mongoose from 'mongoose';
import { Board } from '../models/Board';
import {
  BoardElement,
  BoardVersion,
  ChatMessage,
  CommentThread,
  Participant,
  Viewport,
} from '../types/board';

interface RoomMemory {
  name: string;
  defaultPermission: 'editor' | 'viewer';
  elements: BoardElement[];
  comments: CommentThread[];
  versions: BoardVersion[];
  participants: Map<string, Participant>;
  messages: ChatMessage[];
  saveTimer?: NodeJS.Timeout;
}

const rooms = new Map<string, RoomMemory>();

const isDbConnected = (): boolean => mongoose.connection.readyState === 1;

const scheduleBoardSave = (roomKey: string) => {
  const room = rooms.get(roomKey);
  if (!room || !isDbConnected()) return;

  if (room.saveTimer) {
    clearTimeout(room.saveTimer);
  }

  room.saveTimer = setTimeout(async () => {
    try {
      await Board.findOneAndUpdate(
        { roomKey },
        {
          $set: {
            elements: room.elements,
            comments: room.comments,
            versions: room.versions,
            name: room.name,
            defaultPermission: room.defaultPermission,
            lastActiveAt: new Date(),
          },
          $setOnInsert: { roomKey },
        },
        { upsert: true }
      );
    } catch (err) {
      console.error(`[xBoard] Failed to persist room ${roomKey}:`, err);
    }
  }, 450);
};

const getParticipantsList = (room: RoomMemory): Participant[] =>
  Array.from(room.participants.values());

const isEditor = (room: RoomMemory, socketId: string): boolean => {
  const p = room.participants.get(socketId);
  return p?.role === 'editor';
};

export const registerRoomHandlers = (io: Server) => {
  io.on('connection', (socket: Socket) => {
    let activeRoomKey: string | null = null;

    socket.on(
      'join-room',
      async (payload: {
        roomKey: string;
        name: string;
        color: string;
        userId?: string;
        requestedRole?: 'editor' | 'viewer';
        initialElements?: BoardElement[];
        boardName?: string;
      }) => {
        const roomKey = String(payload?.roomKey || '').trim().toUpperCase();
        if (!roomKey) return;

        if (activeRoomKey && activeRoomKey !== roomKey) {
          leaveCurrentRoom(socket, io, activeRoomKey);
        }

        activeRoomKey = roomKey;
        socket.join(roomKey);

        let room = rooms.get(roomKey);
        if (!room) {
          let loadedElements: BoardElement[] = Array.isArray(payload.initialElements)
            ? payload.initialElements
            : [];
          let loadedName =
            typeof payload.boardName === 'string' && payload.boardName.trim()
              ? payload.boardName.trim().slice(0, 80)
              : 'Live xBoard';
          let loadedComments: CommentThread[] = [];
          let loadedVersions: BoardVersion[] = [];
          let loadedPermission: 'editor' | 'viewer' = 'editor';

          if (isDbConnected()) {
            try {
              const existing = await Board.findOne({ roomKey }).lean();
              if (existing) {
                loadedElements = Array.isArray(existing.elements) ? existing.elements : [];
                loadedName = existing.name || loadedName;
                loadedComments = Array.isArray(existing.comments) ? existing.comments : [];
                loadedVersions = Array.isArray(existing.versions) ? existing.versions : [];
                loadedPermission = existing.defaultPermission === 'viewer' ? 'viewer' : 'editor';
              } else {
                await Board.create({
                  roomKey,
                  name: loadedName,
                  elements: loadedElements,
                  comments: [],
                  versions: [],
                  lastActiveAt: new Date(),
                });
              }
            } catch (err) {
              console.error(`[xBoard] Error loading room ${roomKey}:`, err);
            }
          }

          room = {
            name: loadedName,
            defaultPermission: loadedPermission,
            elements: loadedElements,
            comments: loadedComments,
            versions: loadedVersions,
            participants: new Map(),
            messages: [],
          };
          rooms.set(roomKey, room);
        }

        const role: 'editor' | 'viewer' =
          payload.requestedRole === 'viewer'
            ? 'viewer'
            : room.participants.size === 0
              ? 'editor'
              : room.defaultPermission;

        const participant: Participant = {
          socketId: socket.id,
          userId: payload.userId,
          name: (payload.name || 'Guest').trim().slice(0, 28) || 'Guest',
          color: payload.color || '#6366f1',
          role,
          inCall: false,
          isMuted: false,
          isSpeaking: false,
        };

        room.participants.set(socket.id, participant);

        socket.emit('room-state', {
          roomKey,
          name: room.name,
          role,
          defaultPermission: room.defaultPermission,
          elements: room.elements,
          comments: room.comments,
          versions: room.versions,
          participants: getParticipantsList(room),
          messages: room.messages,
        });

        socket.to(roomKey).emit('user-joined', {
          participant,
          participants: getParticipantsList(room),
        });
      }
    );

    socket.on('leave-room', () => {
      if (activeRoomKey) {
        leaveCurrentRoom(socket, io, activeRoomKey);
        activeRoomKey = null;
      }
    });

    socket.on(
      'room-permission-change',
      (payload: { roomKey: string; defaultPermission: 'editor' | 'viewer'; targetSocketId?: string; role?: 'editor' | 'viewer' }) => {
        const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
        const room = rooms.get(roomKey);
        if (!room || !isEditor(room, socket.id)) return;

        if (payload.targetSocketId && payload.role) {
          const target = room.participants.get(payload.targetSocketId);
          if (target) target.role = payload.role;
        }
        if (payload.defaultPermission === 'editor' || payload.defaultPermission === 'viewer') {
          room.defaultPermission = payload.defaultPermission;
        }

        io.to(roomKey).emit('room-permissions-updated', {
          defaultPermission: room.defaultPermission,
          participants: getParticipantsList(room),
        });
        scheduleBoardSave(roomKey);
      }
    );

    socket.on('board-rename', (payload: { roomKey: string; name: string }) => {
      const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
      const room = rooms.get(roomKey);
      const nextName = String(payload?.name || '').trim().slice(0, 80);
      if (!room || !nextName || !isEditor(room, socket.id)) return;

      room.name = nextName;
      socket.to(roomKey).emit('board-renamed', { name: nextName });
      scheduleBoardSave(roomKey);
    });

    socket.on('element-update', (payload: { roomKey: string; element: BoardElement }) => {
      const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
      const room = rooms.get(roomKey);
      if (!room || !payload?.element?.id || !isEditor(room, socket.id)) return;

      const idx = room.elements.findIndex((el) => el.id === payload.element.id);
      if (idx >= 0) {
        const existingTs = room.elements[idx].updatedAt || 0;
        const incomingTs = payload.element.updatedAt || Date.now();
        if (incomingTs >= existingTs) {
          room.elements[idx] = payload.element;
        }
      } else {
        room.elements.push(payload.element);
      }

      socket.to(roomKey).emit('element-updated', { element: payload.element });
      scheduleBoardSave(roomKey);
    });

    socket.on('elements-upsert', (payload: { roomKey: string; elements: BoardElement[] }) => {
      const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
      const room = rooms.get(roomKey);
      if (!room || !Array.isArray(payload?.elements) || payload.elements.length === 0 || !isEditor(room, socket.id)) {
        return;
      }

      for (const incoming of payload.elements) {
        if (!incoming?.id) continue;
        const idx = room.elements.findIndex((el) => el.id === incoming.id);
        if (idx >= 0) {
          const existingTs = room.elements[idx].updatedAt || 0;
          const incomingTs = incoming.updatedAt || Date.now();
          if (incomingTs >= existingTs) {
            room.elements[idx] = incoming;
          }
        } else {
          room.elements.push(incoming);
        }
      }

      socket.to(roomKey).emit('elements-upserted', { elements: payload.elements });
      scheduleBoardSave(roomKey);
    });

    socket.on('elements-delete', (payload: { roomKey: string; ids: string[] }) => {
      const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
      const room = rooms.get(roomKey);
      if (!room || !Array.isArray(payload?.ids) || payload.ids.length === 0 || !isEditor(room, socket.id)) {
        return;
      }

      const idSet = new Set(payload.ids);
      room.elements = room.elements.filter((el) => !idSet.has(el.id));
      socket.to(roomKey).emit('elements-deleted', { ids: payload.ids });
      scheduleBoardSave(roomKey);
    });

    socket.on('elements-replace', (payload: { roomKey: string; elements: BoardElement[] }) => {
      const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
      const room = rooms.get(roomKey);
      if (!room || !Array.isArray(payload?.elements) || !isEditor(room, socket.id)) return;

      room.elements = payload.elements;
      socket.to(roomKey).emit('elements-replaced', { elements: room.elements });
      scheduleBoardSave(roomKey);
    });

    // Live cursor & viewport sync (for Follow User)
    socket.on('cursor-move', (payload: { roomKey: string; x: number; y: number }) => {
      const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
      const room = rooms.get(roomKey);
      if (!room) return;

      const participant = room.participants.get(socket.id);
      if (participant) {
        participant.cursor = { x: payload.x, y: payload.y };
      }

      socket.to(roomKey).emit('cursor-moved', {
        socketId: socket.id,
        x: payload.x,
        y: payload.y,
      });
    });

    socket.on('viewport-sync', (payload: { roomKey: string; viewport: Viewport }) => {
      const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
      const room = rooms.get(roomKey);
      if (!room || !payload?.viewport) return;

      const participant = room.participants.get(socket.id);
      if (participant) {
        participant.viewport = payload.viewport;
      }

      socket.to(roomKey).emit('viewport-synced', {
        socketId: socket.id,
        viewport: payload.viewport,
      });
    });

    // Object Comments & Replies
    socket.on(
      'comment-add',
      (payload: { roomKey: string; elementId?: string; x: number; y: number; text: string }) => {
        const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
        const room = rooms.get(roomKey);
        const text = String(payload?.text || '').trim().slice(0, 500);
        if (!room || !text) return;

        const participant = room.participants.get(socket.id);
        const thread: CommentThread = {
          id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          elementId: payload.elementId,
          x: payload.x,
          y: payload.y,
          authorName: participant?.name || 'Guest',
          authorColor: participant?.color || '#6366f1',
          text,
          resolved: false,
          createdAt: Date.now(),
          replies: [],
        };

        room.comments.push(thread);
        io.to(roomKey).emit('comments-updated', { comments: room.comments });
        scheduleBoardSave(roomKey);
      }
    );

    socket.on('comment-reply', (payload: { roomKey: string; commentId: string; text: string }) => {
      const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
      const room = rooms.get(roomKey);
      const text = String(payload?.text || '').trim().slice(0, 500);
      if (!room || !text) return;

      const thread = room.comments.find((c) => c.id === payload.commentId);
      if (!thread) return;

      const participant = room.participants.get(socket.id);
      thread.replies.push({
        id: `r-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        authorName: participant?.name || 'Guest',
        authorColor: participant?.color || '#6366f1',
        text,
        createdAt: Date.now(),
      });

      io.to(roomKey).emit('comments-updated', { comments: room.comments });
      scheduleBoardSave(roomKey);
    });

    socket.on(
      'comment-resolve',
      (payload: { roomKey: string; commentId: string; resolved: boolean }) => {
        const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
        const room = rooms.get(roomKey);
        if (!room) return;

        const thread = room.comments.find((c) => c.id === payload.commentId);
        if (!thread) return;

        thread.resolved = Boolean(payload.resolved);
        io.to(roomKey).emit('comments-updated', { comments: room.comments });
        scheduleBoardSave(roomKey);
      }
    );

    socket.on('comment-delete', (payload: { roomKey: string; commentId: string }) => {
      const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
      const room = rooms.get(roomKey);
      if (!room) return;

      room.comments = room.comments.filter((c) => c.id !== payload.commentId);
      io.to(roomKey).emit('comments-updated', { comments: room.comments });
      scheduleBoardSave(roomKey);
    });

    // Version snapshots
    socket.on('version-save', (payload: { roomKey: string; name: string; elements: BoardElement[] }) => {
      const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
      const room = rooms.get(roomKey);
      if (!room || !isEditor(room, socket.id)) return;

      const participant = room.participants.get(socket.id);
      const version: BoardVersion = {
        id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: String(payload.name || '').trim() || `Version ${room.versions.length + 1}`,
        elements: Array.isArray(payload.elements) ? payload.elements : room.elements,
        createdBy: participant?.name || 'User',
        createdAt: Date.now(),
      };

      room.versions = [...room.versions.slice(-24), version];
      io.to(roomKey).emit('versions-updated', { versions: room.versions });
      scheduleBoardSave(roomKey);
    });

    // Room Text Chat
    socket.on('chat-message', (payload: { roomKey: string; text: string }) => {
      const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
      const room = rooms.get(roomKey);
      const text = String(payload?.text || '').trim().slice(0, 500);
      if (!room || !text) return;

      const participant = room.participants.get(socket.id);
      const msg: ChatMessage = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        senderId: socket.id,
        senderName: participant?.name || 'Guest',
        senderColor: participant?.color || '#6366f1',
        text,
        timestamp: Date.now(),
      };

      room.messages = [...room.messages.slice(-79), msg];
      io.to(roomKey).emit('chat-message', msg);
    });

    // WebRTC Voice Call Signaling
    socket.on('call-join', (payload: { roomKey: string }) => {
      const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
      const room = rooms.get(roomKey);
      if (!room) return;

      const participant = room.participants.get(socket.id);
      if (!participant) return;

      participant.inCall = true;
      participant.isMuted = false;

      io.to(roomKey).emit('call-state-updated', {
        participants: getParticipantsList(room),
      });

      socket.to(roomKey).emit('call-user-joined', {
        socketId: socket.id,
        name: participant.name,
        color: participant.color,
      });
    });

    socket.on('call-leave', (payload: { roomKey: string }) => {
      const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
      const room = rooms.get(roomKey);
      if (!room) return;

      const participant = room.participants.get(socket.id);
      if (participant) {
        participant.inCall = false;
        participant.isMuted = false;
        participant.isSpeaking = false;
      }

      io.to(roomKey).emit('call-state-updated', {
        participants: getParticipantsList(room),
      });
      socket.to(roomKey).emit('call-user-left', { socketId: socket.id });
    });

    socket.on('call-mute-toggle', (payload: { roomKey: string; isMuted: boolean }) => {
      const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
      const room = rooms.get(roomKey);
      if (!room) return;

      const participant = room.participants.get(socket.id);
      if (participant) {
        participant.isMuted = Boolean(payload.isMuted);
        if (participant.isMuted) participant.isSpeaking = false;
      }

      io.to(roomKey).emit('call-state-updated', {
        participants: getParticipantsList(room),
      });
    });

    socket.on('call-speaking', (payload: { roomKey: string; isSpeaking: boolean }) => {
      const roomKey = String(payload?.roomKey || activeRoomKey || '').trim().toUpperCase();
      const room = rooms.get(roomKey);
      if (!room) return;

      const participant = room.participants.get(socket.id);
      if (participant) {
        participant.isSpeaking = Boolean(payload.isSpeaking) && !participant.isMuted;
      }

      socket.to(roomKey).emit('call-speaking-updated', {
        socketId: socket.id,
        isSpeaking: Boolean(payload.isSpeaking),
      });
    });

    socket.on(
      'webrtc-offer',
      (payload: { targetSocketId: string; offer: Record<string, unknown> }) => {
        if (!payload?.targetSocketId) return;
        io.to(payload.targetSocketId).emit('webrtc-offer', {
          fromSocketId: socket.id,
          offer: payload.offer,
        });
      }
    );

    socket.on(
      'webrtc-answer',
      (payload: { targetSocketId: string; answer: Record<string, unknown> }) => {
        if (!payload?.targetSocketId) return;
        io.to(payload.targetSocketId).emit('webrtc-answer', {
          fromSocketId: socket.id,
          answer: payload.answer,
        });
      }
    );

    socket.on(
      'webrtc-ice-candidate',
      (payload: { targetSocketId: string; candidate: Record<string, unknown> }) => {
        if (!payload?.targetSocketId) return;
        io.to(payload.targetSocketId).emit('webrtc-ice-candidate', {
          fromSocketId: socket.id,
          candidate: payload.candidate,
        });
      }
    );

    socket.on(
      'laser-point',
      (payload: { roomKey: string; x: number; y: number; color?: string }) => {
        const roomKey = String(payload?.roomKey || activeRoomKey || '').toUpperCase();
        if (!roomKey) return;
        socket.to(roomKey).emit('laser-point', {
          socketId: socket.id,
          x: payload.x,
          y: payload.y,
          color: payload.color || '#ef4444',
        });
      }
    );

    socket.on('disconnect', () => {
      if (activeRoomKey) {
        leaveCurrentRoom(socket, io, activeRoomKey);
        activeRoomKey = null;
      }
    });
  });
};

const leaveCurrentRoom = (socket: Socket, io: Server, roomKey: string) => {
  socket.leave(roomKey);
  const room = rooms.get(roomKey);
  if (!room) return;

  const participant = room.participants.get(socket.id);
  const wasInCall = participant?.inCall;

  room.participants.delete(socket.id);

  if (wasInCall) {
    socket.to(roomKey).emit('call-user-left', { socketId: socket.id });
  }

  socket.to(roomKey).emit('user-left', {
    socketId: socket.id,
    participants: getParticipantsList(room),
  });

  if (room.participants.size === 0) {
    if (room.saveTimer) {
      clearTimeout(room.saveTimer);
    }
    if (isDbConnected()) {
      Board.findOneAndUpdate(
        { roomKey },
        {
          $set: {
            elements: room.elements,
            comments: room.comments,
            versions: room.versions,
            name: room.name,
            defaultPermission: room.defaultPermission,
            lastActiveAt: new Date(),
          },
          $setOnInsert: { roomKey },
        },
        { upsert: true }
      ).catch((err) => console.error(`[xBoard] Final flush failed for ${roomKey}:`, err));
    }
    rooms.delete(roomKey);
  }
};
