import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  BoardElement,
  BoardVersion,
  ChatMessage,
  CommentThread,
  Participant,
  Viewport,
} from '../types/board';

const SERVER_URL = (import.meta.env.VITE_SERVER_URL || '').replace(/\/$/, '');

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

interface UseCollaborationOptions {
  onRemoteRoomState: (payload: {
    elements: BoardElement[];
    boardName: string;
    role: 'editor' | 'viewer';
    defaultPermission: 'editor' | 'viewer';
    comments: CommentThread[];
    versions: BoardVersion[];
  }) => void;
  onRemoteElementUpdate: (element: BoardElement) => void;
  onRemoteElementsUpsert: (elements: BoardElement[]) => void;
  onRemoteElementsDelete: (ids: string[]) => void;
  onRemoteElementsReplace: (elements: BoardElement[]) => void;
  onRemoteBoardRename: (name: string) => void;
  onRemoteCommentsUpdate: (comments: CommentThread[]) => void;
  onRemoteVersionsUpdate: (versions: BoardVersion[]) => void;
  onRemoteViewportSync: (socketId: string, viewport: Viewport) => void;
  onRemoteLaserPoint?: (socketId: string, x: number, y: number, color: string) => void;
}

const generateClientRoomKey = (): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const part = (len: number) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `XB-${part(4)}-${part(2)}`;
};

export type ServerStatus = 'checking' | 'online' | 'offline';

export const useCollaboration = ({
  onRemoteRoomState,
  onRemoteElementUpdate,
  onRemoteElementsUpsert,
  onRemoteElementsDelete,
  onRemoteElementsReplace,
  onRemoteBoardRename,
  onRemoteCommentsUpdate,
  onRemoteVersionsUpdate,
  onRemoteViewportSync,
  onRemoteLaserPoint,
}: UseCollaborationOptions) => {
  const [roomKey, setRoomKey] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [serverStatus, setServerStatus] = useState<ServerStatus>('checking');
  const [myRole, setMyRole] = useState<'editor' | 'viewer'>('editor');
  const [defaultPermission, setDefaultPermission] = useState<'editor' | 'viewer'>('editor');
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selfSocketId, setSelfSocketId] = useState<string | null>(null);
  const [inCall, setInCall] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const remoteAudioRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const activeRoomRef = useRef<string | null>(null);
  const isMutedRef = useRef<boolean>(false);
  const participantsRef = useRef<Participant[]>([]);
  const sendOfferToPeerRef = useRef<(peerSocketId: string) => Promise<void>>(async () => {});

  const audioCtxRef = useRef<AudioContext | null>(null);
  const vadTimerRef = useRef<number | null>(null);
  const lastSpeakingRef = useRef<boolean>(false);

  const lastElementEmitRef = useRef<number>(0);
  const pendingElementTimerRef = useRef<number | null>(null);
  const queuedElementRef = useRef<BoardElement | null>(null);

  const callbacksRef = useRef({
    onRemoteRoomState,
    onRemoteElementUpdate,
    onRemoteElementsUpsert,
    onRemoteElementsDelete,
    onRemoteElementsReplace,
    onRemoteBoardRename,
    onRemoteCommentsUpdate,
    onRemoteVersionsUpdate,
    onRemoteViewportSync,
    onRemoteLaserPoint,
  });
  callbacksRef.current = {
    onRemoteRoomState,
    onRemoteElementUpdate,
    onRemoteElementsUpsert,
    onRemoteElementsDelete,
    onRemoteElementsReplace,
    onRemoteBoardRename,
    onRemoteCommentsUpdate,
    onRemoteVersionsUpdate,
    onRemoteViewportSync,
    onRemoteLaserPoint,
  };

  const checkServerStatus = useCallback(async (): Promise<ServerStatus> => {
    setServerStatus('checking');
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3000);
    try {
      const res = await fetch(`${SERVER_URL}/api/health`, { signal: controller.signal });
      window.clearTimeout(timer);
      if (res.ok) {
        setServerStatus('online');
        return 'online';
      }
      setServerStatus('offline');
      return 'offline';
    } catch {
      window.clearTimeout(timer);
      setServerStatus('offline');
      return 'offline';
    }
  }, []);

  const stopVoiceActivityDetector = useCallback(() => {
    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    lastSpeakingRef.current = false;
  }, []);

  const startVoiceActivityDetector = useCallback(
    (stream: MediaStream) => {
      stopVoiceActivityDetector();
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        audioCtxRef.current = ctx;

        const data = new Uint8Array(analyser.frequencyBinCount);
        vadTimerRef.current = window.setInterval(() => {
          if (isMutedRef.current) {
            if (lastSpeakingRef.current) {
              lastSpeakingRef.current = false;
              if (socketRef.current?.connected && activeRoomRef.current) {
                socketRef.current.emit('call-speaking', {
                  roomKey: activeRoomRef.current,
                  isSpeaking: false,
                });
              }
            }
            return;
          }

          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length;
          const speaking = avg > 16;

          if (speaking !== lastSpeakingRef.current) {
            lastSpeakingRef.current = speaking;
            setParticipants((prev) =>
              prev.map((p) =>
                p.socketId === socketRef.current?.id ? { ...p, isSpeaking: speaking } : p
              )
            );
            if (socketRef.current?.connected && activeRoomRef.current) {
              socketRef.current.emit('call-speaking', {
                roomKey: activeRoomRef.current,
                isSpeaking: speaking,
              });
            }
          }
        }, 140);
      } catch {
        // Optional VAD
      }
    },
    [stopVoiceActivityDetector]
  );

  const cleanupPeer = useCallback((peerSocketId: string) => {
    const pc = peersRef.current.get(peerSocketId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.close();
      peersRef.current.delete(peerSocketId);
    }
    pendingIceRef.current.delete(peerSocketId);
    const audio = remoteAudioRef.current.get(peerSocketId);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
      remoteAudioRef.current.delete(peerSocketId);
    }
  }, []);

  const cleanupAllAudio = useCallback(() => {
    stopVoiceActivityDetector();
    for (const peerId of Array.from(peersRef.current.keys())) {
      cleanupPeer(peerId);
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    isMutedRef.current = false;
    setInCall(false);
    setIsMuted(false);
  }, [cleanupPeer, stopVoiceActivityDetector]);

  const flushPendingIce = useCallback(async (peerSocketId: string, pc: RTCPeerConnection) => {
    const queued = pendingIceRef.current.get(peerSocketId);
    if (!queued || queued.length === 0) return;
    pendingIceRef.current.delete(peerSocketId);
    for (const c of queued) {
      await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
    }
  }, []);

  const createPeerConnection = useCallback(
    (peerSocketId: string): RTCPeerConnection => {
      const earlyIce = pendingIceRef.current.get(peerSocketId);
      cleanupPeer(peerSocketId);
      if (earlyIce?.length) {
        pendingIceRef.current.set(peerSocketId, earlyIce);
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          if (localStreamRef.current) {
            pc.addTrack(track, localStreamRef.current);
          }
        });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate && socketRef.current) {
          socketRef.current.emit('webrtc-ice-candidate', {
            targetSocketId: peerSocketId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (!stream) return;
        let audio = remoteAudioRef.current.get(peerSocketId);
        if (!audio) {
          audio = document.createElement('audio');
          audio.autoplay = true;
          audio.setAttribute('playsinline', 'true');
          audio.style.display = 'none';
          document.body.appendChild(audio);
          remoteAudioRef.current.set(peerSocketId, audio);
        }
        audio.srcObject = stream;
        audio.play().catch(() => {});
      };

      peersRef.current.set(peerSocketId, pc);
      return pc;
    },
    [cleanupPeer]
  );

  const sendOfferToPeer = useCallback(
    async (peerSocketId: string) => {
      if (!socketRef.current?.connected || !peerSocketId) return;
      try {
        const pc = createPeerConnection(peerSocketId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socketRef.current.emit('webrtc-offer', { targetSocketId: peerSocketId, offer });
      } catch (err) {
        console.error('[xBoard WebRTC] Failed creating offer:', err);
      }
    },
    [createPeerConnection]
  );
  sendOfferToPeerRef.current = sendOfferToPeer;

  // Retry audio playback on user gesture in case browser blocked autoplay before interaction
  useEffect(() => {
    const unlockAudio = () => {
      for (const audio of remoteAudioRef.current.values()) {
        if (audio.paused && audio.srcObject) {
          audio.play().catch(() => {});
        }
      }
    };
    window.addEventListener('pointerdown', unlockAudio);
    return () => window.removeEventListener('pointerdown', unlockAudio);
  }, []);

  const disconnectRoom = useCallback(() => {
    if (pendingElementTimerRef.current !== null) {
      window.clearTimeout(pendingElementTimerRef.current);
      pendingElementTimerRef.current = null;
    }
    queuedElementRef.current = null;

    if (socketRef.current) {
      socketRef.current.emit('leave-room');
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    cleanupAllAudio();
    activeRoomRef.current = null;
    participantsRef.current = [];
    setRoomKey(null);
    setConnected(false);
    setConnecting(false);
    setMyRole('editor');
    setParticipants([]);
    setMessages([]);
    setSelfSocketId(null);
    setErrorMessage(null);
  }, [cleanupAllAudio]);

  const joinRoom = useCallback(
    (
      targetKey: string,
      userName: string,
      userColor: string,
      options?: {
        userId?: string;
        requestedRole?: 'editor' | 'viewer';
        initialElements?: BoardElement[];
        boardName?: string;
      }
    ): Promise<boolean> => {
      const normalizedKey = targetKey.trim().toUpperCase();
      if (!normalizedKey) return Promise.resolve(false);

      disconnectRoom();
      setConnecting(true);
      setErrorMessage(null);

      return new Promise<boolean>((resolve) => {
        let settled = false;
        const finish = (ok: boolean) => {
          if (!settled) {
            settled = true;
            resolve(ok);
          }
        };

        const socket = io(SERVER_URL || undefined, {
          path: '/socket.io',
          transports: ['websocket', 'polling'],
          reconnectionAttempts: 6,
          timeout: 5000,
        });

        socketRef.current = socket;
        activeRoomRef.current = normalizedKey;
        let hasJoinedOnce = false;

        const joinTimeout = window.setTimeout(() => {
          if (!settled) {
            setConnecting(false);
            setServerStatus('offline');
            setErrorMessage(
              'Live server timed out. Start the backend (npm run dev in xBoard) to collaborate live.'
            );
            socket.disconnect();
            socketRef.current = null;
            activeRoomRef.current = null;
            finish(false);
          }
        }, 6000);

        socket.on('connect', () => {
          setConnected(true);
          setServerStatus('online');
          setSelfSocketId(socket.id || null);
          socket.emit('join-room', {
            roomKey: normalizedKey,
            name: userName,
            color: userColor,
            userId: options?.userId,
            requestedRole: options?.requestedRole,
            initialElements: hasJoinedOnce ? undefined : options?.initialElements,
            boardName: hasJoinedOnce ? undefined : options?.boardName,
          });
          hasJoinedOnce = true;
        });

        socket.on('disconnect', () => {
          setConnected(false);
        });

        socket.on('connect_error', () => {
          window.clearTimeout(joinTimeout);
          setConnecting(false);
          setConnected(false);
          setServerStatus('offline');
          setErrorMessage(
            'Could not reach xBoard live server. Run "npm run dev" inside xBoard/ to start it.'
          );
          if (!settled) {
            socket.disconnect();
            socketRef.current = null;
            activeRoomRef.current = null;
            finish(false);
          }
        });

        socket.on(
          'room-state',
          (payload: {
            roomKey?: string;
            name?: string;
            role?: 'editor' | 'viewer';
            defaultPermission?: 'editor' | 'viewer';
            elements: BoardElement[];
            comments?: CommentThread[];
            versions?: BoardVersion[];
            participants: Participant[];
            messages?: ChatMessage[];
          }) => {
            window.clearTimeout(joinTimeout);
            setConnecting(false);
            setRoomKey(payload.roomKey || normalizedKey);
            const resolvedRole = payload.role === 'viewer' ? 'viewer' : 'editor';
            const resolvedPerm = payload.defaultPermission === 'viewer' ? 'viewer' : 'editor';
            setMyRole(resolvedRole);
            setDefaultPermission(resolvedPerm);
            const nextList = payload.participants || [];
            participantsRef.current = nextList;
            setParticipants(nextList);
            setMessages(payload.messages || []);
            callbacksRef.current.onRemoteRoomState({
              elements: payload.elements || [],
              boardName: payload.name || 'Live xBoard',
              role: resolvedRole,
              defaultPermission: resolvedPerm,
              comments: payload.comments || [],
              versions: payload.versions || [],
            });
            finish(true);
          }
        );

        socket.on(
          'room-permissions-updated',
          (payload: { defaultPermission: 'editor' | 'viewer'; participants: Participant[] }) => {
            setDefaultPermission(payload.defaultPermission);
            const nextList = payload.participants || [];
            participantsRef.current = nextList;
            setParticipants(nextList);
            const me = nextList.find((p) => p.socketId === socket.id);
            if (me) setMyRole(me.role);
          }
        );

        socket.on(
          'user-joined',
          (payload: { participant?: Participant; participants: Participant[] }) => {
            const incomingList = payload.participants || [];
            participantsRef.current = incomingList;
            setParticipants((prev) =>
              incomingList.map((incoming) => {
                const existing = prev.find((p) => p.socketId === incoming.socketId);
                return existing?.cursor ? { ...incoming, cursor: existing.cursor } : incoming;
              })
            );
            // If we already have our mic active, immediately stream audio to the new room member
            if (
              localStreamRef.current &&
              payload.participant?.socketId &&
              payload.participant.socketId !== socket.id
            ) {
              sendOfferToPeerRef.current(payload.participant.socketId);
            }
          }
        );

        socket.on('user-left', (payload: { socketId: string; participants: Participant[] }) => {
          const incomingList = payload.participants || [];
          participantsRef.current = incomingList;
          setParticipants((prev) =>
            incomingList.map((incoming) => {
              const existing = prev.find((p) => p.socketId === incoming.socketId);
              return existing?.cursor ? { ...incoming, cursor: existing.cursor } : incoming;
            })
          );
          cleanupPeer(payload.socketId);
        });

        socket.on('board-renamed', (payload: { name: string }) => {
          if (payload?.name) callbacksRef.current.onRemoteBoardRename(payload.name);
        });

        socket.on('element-updated', (payload: { element: BoardElement }) => {
          if (payload?.element) callbacksRef.current.onRemoteElementUpdate(payload.element);
        });

        socket.on('elements-upserted', (payload: { elements: BoardElement[] }) => {
          if (Array.isArray(payload?.elements)) {
            callbacksRef.current.onRemoteElementsUpsert(payload.elements);
          }
        });

        socket.on('elements-deleted', (payload: { ids: string[] }) => {
          if (Array.isArray(payload?.ids)) {
            callbacksRef.current.onRemoteElementsDelete(payload.ids);
          }
        });

        socket.on('elements-replaced', (payload: { elements: BoardElement[] }) => {
          if (Array.isArray(payload?.elements)) {
            callbacksRef.current.onRemoteElementsReplace(payload.elements);
          }
        });

        socket.on('comments-updated', (payload: { comments: CommentThread[] }) => {
          if (Array.isArray(payload?.comments)) {
            callbacksRef.current.onRemoteCommentsUpdate(payload.comments);
          }
        });

        socket.on('versions-updated', (payload: { versions: BoardVersion[] }) => {
          if (Array.isArray(payload?.versions)) {
            callbacksRef.current.onRemoteVersionsUpdate(payload.versions);
          }
        });

        socket.on('cursor-moved', (payload: { socketId: string; x: number; y: number }) => {
          setParticipants((prev) =>
            prev.map((p) =>
              p.socketId === payload.socketId ? { ...p, cursor: { x: payload.x, y: payload.y } } : p
            )
          );
        });

        socket.on('viewport-synced', (payload: { socketId: string; viewport: Viewport }) => {
          if (payload?.socketId && payload?.viewport) {
            callbacksRef.current.onRemoteViewportSync(payload.socketId, payload.viewport);
          }
        });

        socket.on(
          'laser-point',
          (payload: { socketId: string; x: number; y: number; color?: string }) => {
            if (payload?.socketId) {
              callbacksRef.current.onRemoteLaserPoint?.(
                payload.socketId,
                payload.x,
                payload.y,
                payload.color || '#ef4444'
              );
            }
          }
        );

        socket.on('chat-message', (msg: ChatMessage) => {
          if (msg?.id) setMessages((prev) => [...prev.slice(-79), msg]);
        });

        socket.on('call-state-updated', (payload: { participants: Participant[] }) => {
          const incomingList = payload.participants || [];
          participantsRef.current = incomingList;
          setParticipants((prev) =>
            incomingList.map((incoming) => {
              const existing = prev.find((p) => p.socketId === incoming.socketId);
              return existing?.cursor ? { ...incoming, cursor: existing.cursor } : incoming;
            })
          );
        });

        socket.on('call-speaking-updated', (payload: { socketId: string; isSpeaking: boolean }) => {
          setParticipants((prev) =>
            prev.map((p) =>
              p.socketId === payload.socketId ? { ...p, isSpeaking: payload.isSpeaking } : p
            )
          );
        });

        socket.on('call-user-joined', () => {
          // The user who just enabled mic initiates offers to all participants cleanly (prevents glare)
        });

        socket.on('call-user-left', (payload: { socketId: string }) => {
          cleanupPeer(payload.socketId);
          // If we still have our mic on and that peer is still in the room, re-offer so they still hear us
          if (
            localStreamRef.current &&
            payload.socketId !== socket.id &&
            participantsRef.current.some((p) => p.socketId === payload.socketId)
          ) {
            sendOfferToPeerRef.current(payload.socketId);
          }
        });

        socket.on(
          'webrtc-offer',
          async (payload: { fromSocketId: string; offer: RTCSessionDescriptionInit }) => {
            try {
              // Accept incoming voice even if this listener has NOT joined mic (receive-only mode)
              const pc = createPeerConnection(payload.fromSocketId);
              await pc.setRemoteDescription(new RTCSessionDescription(payload.offer));
              await flushPendingIce(payload.fromSocketId, pc);
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              socket.emit('webrtc-answer', { targetSocketId: payload.fromSocketId, answer });
            } catch (err) {
              console.error('[xBoard WebRTC] Failed handling offer:', err);
            }
          }
        );

        socket.on(
          'webrtc-answer',
          async (payload: { fromSocketId: string; answer: RTCSessionDescriptionInit }) => {
            const pc = peersRef.current.get(payload.fromSocketId);
            if (!pc) return;
            try {
              await pc.setRemoteDescription(new RTCSessionDescription(payload.answer));
              await flushPendingIce(payload.fromSocketId, pc);
            } catch (err) {
              console.error('[xBoard WebRTC] Failed handling answer:', err);
            }
          }
        );

        socket.on(
          'webrtc-ice-candidate',
          async (payload: { fromSocketId: string; candidate: RTCIceCandidateInit }) => {
            if (!payload.candidate) return;
            const pc = peersRef.current.get(payload.fromSocketId);
            if (pc && pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
            } else {
              const list = pendingIceRef.current.get(payload.fromSocketId) || [];
              list.push(payload.candidate);
              pendingIceRef.current.set(payload.fromSocketId, list);
            }
          }
        );
      });
    },
    [cleanupPeer, createPeerConnection, disconnectRoom, flushPendingIce]
  );

  const createLiveRoom = useCallback(
    async (
      userName: string,
      userColor: string,
      initialElements: BoardElement[],
      boardName: string
    ): Promise<string | null> => {
      const roomCode = generateClientRoomKey();
      const ok = await joinRoom(roomCode, userName, userColor, {
        initialElements,
        boardName,
      });
      return ok ? roomCode : null;
    },
    [joinRoom]
  );

  const emitLaserPoint = useCallback((x: number, y: number, color = '#ef4444') => {
    if (socketRef.current?.connected && activeRoomRef.current) {
      socketRef.current.emit('laser-point', {
        roomKey: activeRoomRef.current,
        x,
        y,
        color,
      });
    }
  }, []);

  const emitElementUpdate = useCallback((element: BoardElement, immediate = false) => {
    if (!socketRef.current?.connected || !activeRoomRef.current) return;

    const sendNow = (el: BoardElement) => {
      if (socketRef.current?.connected && activeRoomRef.current) {
        socketRef.current.emit('element-update', {
          roomKey: activeRoomRef.current,
          element: el,
        });
      }
    };

    if (immediate) {
      if (pendingElementTimerRef.current !== null) {
        window.clearTimeout(pendingElementTimerRef.current);
        pendingElementTimerRef.current = null;
      }
      queuedElementRef.current = null;
      lastElementEmitRef.current = performance.now();
      sendNow(element);
      return;
    }

    const now = performance.now();
    const elapsed = now - lastElementEmitRef.current;
    if (elapsed >= 28) {
      lastElementEmitRef.current = now;
      queuedElementRef.current = null;
      sendNow(element);
    } else {
      queuedElementRef.current = element;
      if (pendingElementTimerRef.current === null) {
        pendingElementTimerRef.current = window.setTimeout(() => {
          pendingElementTimerRef.current = null;
          if (queuedElementRef.current) {
            lastElementEmitRef.current = performance.now();
            sendNow(queuedElementRef.current);
            queuedElementRef.current = null;
          }
        }, 28 - elapsed);
      }
    }
  }, []);

  const emitElementsUpsert = useCallback((elements: BoardElement[]) => {
    if (socketRef.current?.connected && activeRoomRef.current && elements.length > 0) {
      socketRef.current.emit('elements-upsert', { roomKey: activeRoomRef.current, elements });
    }
  }, []);

  const emitElementsDelete = useCallback((ids: string[]) => {
    if (socketRef.current?.connected && activeRoomRef.current && ids.length > 0) {
      socketRef.current.emit('elements-delete', { roomKey: activeRoomRef.current, ids });
    }
  }, []);

  const emitElementsReplace = useCallback((elements: BoardElement[]) => {
    if (socketRef.current?.connected && activeRoomRef.current) {
      socketRef.current.emit('elements-replace', { roomKey: activeRoomRef.current, elements });
    }
  }, []);

  const emitBoardRename = useCallback((name: string) => {
    if (socketRef.current?.connected && activeRoomRef.current) {
      socketRef.current.emit('board-rename', { roomKey: activeRoomRef.current, name });
    }
  }, []);

  const emitRoomPermission = useCallback(
    (
      nextDefault: 'editor' | 'viewer',
      targetSocketId?: string,
      role?: 'editor' | 'viewer'
    ) => {
      if (socketRef.current?.connected && activeRoomRef.current) {
        socketRef.current.emit('room-permission-change', {
          roomKey: activeRoomRef.current,
          defaultPermission: nextDefault,
          targetSocketId,
          role,
        });
      }
    },
    []
  );

  const addComment = useCallback((x: number, y: number, text: string, elementId?: string) => {
    if (socketRef.current?.connected && activeRoomRef.current && text.trim()) {
      socketRef.current.emit('comment-add', {
        roomKey: activeRoomRef.current,
        x,
        y,
        text: text.trim(),
        elementId,
      });
    }
  }, []);

  const replyComment = useCallback((commentId: string, text: string) => {
    if (socketRef.current?.connected && activeRoomRef.current && text.trim()) {
      socketRef.current.emit('comment-reply', {
        roomKey: activeRoomRef.current,
        commentId,
        text: text.trim(),
      });
    }
  }, []);

  const resolveComment = useCallback((commentId: string, resolved: boolean) => {
    if (socketRef.current?.connected && activeRoomRef.current) {
      socketRef.current.emit('comment-resolve', {
        roomKey: activeRoomRef.current,
        commentId,
        resolved,
      });
    }
  }, []);

  const deleteComment = useCallback((commentId: string) => {
    if (socketRef.current?.connected && activeRoomRef.current) {
      socketRef.current.emit('comment-delete', {
        roomKey: activeRoomRef.current,
        commentId,
      });
    }
  }, []);

  const saveVersionRemote = useCallback((name: string, elements: BoardElement[]) => {
    if (socketRef.current?.connected && activeRoomRef.current) {
      socketRef.current.emit('version-save', {
        roomKey: activeRoomRef.current,
        name,
        elements,
      });
    }
  }, []);

  const sendChatMessage = useCallback((text: string) => {
    if (socketRef.current?.connected && activeRoomRef.current && text.trim()) {
      socketRef.current.emit('chat-message', {
        roomKey: activeRoomRef.current,
        text: text.trim(),
      });
    }
  }, []);

  const lastCursorSentRef = useRef<number>(0);
  const emitCursorMove = useCallback((x: number, y: number) => {
    const now = performance.now();
    if (now - lastCursorSentRef.current < 30) return;
    lastCursorSentRef.current = now;

    if (socketRef.current?.connected && activeRoomRef.current) {
      socketRef.current.emit('cursor-move', { roomKey: activeRoomRef.current, x, y });
    }
  }, []);

  const lastViewportSentRef = useRef<number>(0);
  const emitViewportSync = useCallback((viewport: Viewport) => {
    const now = performance.now();
    if (now - lastViewportSentRef.current < 60) return;
    lastViewportSentRef.current = now;

    if (socketRef.current?.connected && activeRoomRef.current) {
      socketRef.current.emit('viewport-sync', { roomKey: activeRoomRef.current, viewport });
    }
  }, []);

  const joinCall = useCallback(async () => {
    if (!socketRef.current?.connected || !activeRoomRef.current) return;
    setErrorMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localStreamRef.current = stream;
      isMutedRef.current = false;
      setInCall(true);
      setIsMuted(false);
      startVoiceActivityDetector(stream);
      socketRef.current.emit('call-join', { roomKey: activeRoomRef.current });

      // Stream mic audio to ALL participants in the room (whether or not they joined mic)
      const selfId = socketRef.current.id;
      for (const p of participantsRef.current) {
        if (p.socketId && p.socketId !== selfId) {
          sendOfferToPeer(p.socketId);
        }
      }
    } catch {
      setErrorMessage('Microphone permission denied or no audio input device found.');
    }
  }, [sendOfferToPeer, startVoiceActivityDetector]);

  const leaveCall = useCallback(() => {
    if (socketRef.current?.connected && activeRoomRef.current) {
      socketRef.current.emit('call-leave', { roomKey: activeRoomRef.current });
    }
    cleanupAllAudio();
  }, [cleanupAllAudio]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    const nextMuted = !isMuted;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);
    if (socketRef.current?.connected && activeRoomRef.current) {
      socketRef.current.emit('call-mute-toggle', {
        roomKey: activeRoomRef.current,
        isMuted: nextMuted,
      });
    }
  }, [isMuted]);

  useEffect(() => {
    return () => {
      disconnectRoom();
    };
  }, [disconnectRoom]);

  return {
    roomKey,
    connected,
    connecting,
    serverStatus,
    myRole,
    defaultPermission,
    participants,
    messages,
    selfSocketId,
    inCall,
    isMuted,
    errorMessage,
    clearError: () => setErrorMessage(null),
    checkServerStatus,
    createLiveRoom,
    joinRoom,
    disconnectRoom,
    emitElementUpdate,
    emitElementsUpsert,
    emitElementsDelete,
    emitElementsReplace,
    emitBoardRename,
    emitRoomPermission,
    addComment,
    replyComment,
    resolveComment,
    deleteComment,
    saveVersionRemote,
    sendChatMessage,
    emitCursorMove,
    emitViewportSync,
    emitLaserPoint,
    joinCall,
    leaveCall,
    toggleMute,
  };
};
