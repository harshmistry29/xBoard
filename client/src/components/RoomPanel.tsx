import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  LogOut,
  Mail,
  Mic,
  MicOff,
  Send,
  Shield,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { ChatMessage, Participant, ThemeMode } from '../types/board';
import { getThemeSurfaceClass, isDarkTheme } from '../utils/themes';

const SERVER_URL = (import.meta.env.VITE_SERVER_URL || '').replace(/\/$/, '');

interface RoomPanelProps {
  isOpen: boolean;
  onClose: () => void;
  roomKey: string;
  myRole: 'editor' | 'viewer';
  defaultPermission: 'editor' | 'viewer';
  followingSocketId: string | null;
  participants: Participant[];
  selfSocketId: string | null;
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  onFollowUser: (socketId: string | null) => void;
  onLeaveRoom: () => void;
  onChangePermission: (
    defaultPerm: 'editor' | 'viewer',
    targetSocketId?: string,
    role?: 'editor' | 'viewer'
  ) => void;
  theme: ThemeMode;
}

export const RoomPanel: React.FC<RoomPanelProps> = ({
  isOpen,
  onClose,
  roomKey,
  myRole,
  defaultPermission,
  followingSocketId,
  participants,
  selfSocketId,
  messages,
  onSendMessage,
  onFollowUser,
  onLeaveRoom,
  onChangePermission,
  theme,
}) => {
  const [draft, setDraft] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteSent, setInviteSent] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [isOpen, messages.length]);

  if (!isOpen) return null;

  const isDark = isDarkTheme(theme);
  const surface = getThemeSurfaceClass(theme);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    try {
      await fetch(`${SERVER_URL}/api/boards/${roomKey}/invite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inviteEmail.trim() }),
      });
      setInviteSent(`Invited ${inviteEmail.trim()}`);
      setInviteEmail('');
      setTimeout(() => setInviteSent(null), 2500);
    } catch {
      // Ignore offline error
    }
  };

  return (
    <div
      className={`fixed inset-x-3 top-16 bottom-[74px] md:inset-x-auto md:right-3 md:top-[74px] md:bottom-14 z-30 md:w-84 rounded-2xl flex flex-col overflow-hidden ${surface}`}
    >
      {/* Header */}
      <div
        className={`flex items-center justify-between px-4 py-3 border-b ${
          isDark ? 'border-slate-800' : 'border-slate-200/80'
        }`}
      >
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-indigo-500" />
          <span className="text-sm font-bold">Room</span>
          <span className="text-xs font-mono-ui px-1.5 py-0.5 rounded-md bg-indigo-500/15 text-indigo-500 font-semibold">
            {roomKey}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={onLeaveRoom}
            title="Leave this live room"
            className="px-2 py-1 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3 h-3" />
            Leave
          </button>
          <button
            onClick={onClose}
            className={`p-1 rounded-lg cursor-pointer ${
              isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Permissions & Email Invite */}
      {myRole === 'editor' && (
        <div
          className={`px-3.5 py-2.5 border-b space-y-2 ${
            isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-200/80 bg-slate-50/70'
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold opacity-75">
              <Shield className="w-3.5 h-3.5 text-indigo-500" />
              Link Access:
            </span>
            <select
              value={defaultPermission}
              onChange={(e) =>
                onChangePermission(e.target.value as 'editor' | 'viewer')
              }
              className={`px-2 py-1 rounded-lg border text-xs font-medium outline-none cursor-pointer ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-200'
                  : 'bg-white border-slate-200 text-slate-700'
              }`}
            >
              <option value="editor">Can Edit</option>
              <option value="viewer">View Only</option>
            </select>
          </div>

          <form onSubmit={handleInvite} className="flex gap-1.5">
            <div className="relative flex-1">
              <Mail className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-45" />
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Invite via email..."
                className={`w-full pl-8 pr-2 py-1 rounded-lg border text-xs outline-none ${
                  isDark
                    ? 'bg-slate-800 border-slate-700 text-white'
                    : 'bg-white border-slate-200 text-slate-900'
                }`}
              />
            </div>
            <button
              type="submit"
              className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
            >
              Invite
            </button>
          </form>
          {inviteSent && <div className="text-[11px] text-emerald-500 font-medium">{inviteSent}</div>}
        </div>
      )}

      {/* Participants List */}
      <div
        className={`px-3.5 py-2.5 border-b max-h-44 overflow-y-auto space-y-1.5 ${
          isDark ? 'border-slate-800' : 'border-slate-200/80'
        }`}
      >
        <div className="text-[11px] font-semibold uppercase tracking-wider opacity-60 mb-1">
          People ({participants.length})
        </div>
        {participants.map((p) => {
          const isSelf = p.socketId === selfSocketId;
          const isFollowing = followingSocketId === p.socketId;
          return (
            <div
              key={p.socketId}
              className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl text-xs ${
                isDark ? 'bg-slate-800/60' : 'bg-slate-100/80'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-6 h-6 rounded-full text-[10px] font-bold text-white flex items-center justify-center shrink-0 transition-shadow ${
                    p.isSpeaking ? 'ring-2 ring-emerald-400 shadow-sm shadow-emerald-500/50' : ''
                  }`}
                  style={{ backgroundColor: p.color }}
                >
                  {p.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="font-medium truncate">
                    {p.name}
                    {isSelf ? ' (You)' : ''}
                  </div>
                  <div className="text-[10px] opacity-60 capitalize">{p.role}</div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {!isSelf && (
                  <button
                    onClick={() => onFollowUser(isFollowing ? null : p.socketId)}
                    title={isFollowing ? 'Stop following viewport' : 'Follow user viewport'}
                    className={`p-1 rounded-lg cursor-pointer ${
                      isFollowing
                        ? 'bg-indigo-600 text-white'
                        : 'opacity-60 hover:opacity-100 hover:bg-black/10'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                )}

                {myRole === 'editor' && !isSelf && (
                  <button
                    onClick={() =>
                      onChangePermission(
                        defaultPermission,
                        p.socketId,
                        p.role === 'editor' ? 'viewer' : 'editor'
                      )
                    }
                    title="Toggle Editor / Viewer permission"
                    className="px-1.5 py-0.5 rounded bg-black/10 text-[10px] font-semibold cursor-pointer"
                  >
                    {p.role === 'editor' ? 'Edit' : 'View'}
                  </button>
                )}

                {p.inCall && (
                  <span>
                    {p.isMuted ? (
                      <MicOff className="w-3.5 h-3.5 text-amber-500" />
                    ) : p.isSpeaking ? (
                      <Volume2 className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
                    ) : (
                      <Mic className="w-3.5 h-3.5 text-emerald-500" />
                    )}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Room Chat Messages */}
      <div ref={listRef} className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center text-xs opacity-50 px-4">
            Send a message to teammates in this room.
          </div>
        ) : (
          messages.map((msg) => {
            const isSelf = msg.senderId === selfSocketId;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
              >
                <span className="text-[10px] font-semibold opacity-60 mb-0.5 px-1">
                  {isSelf ? 'You' : msg.senderName}
                </span>
                <div
                  className={`max-w-[85%] px-3 py-1.5 rounded-2xl text-xs break-words ${
                    isSelf
                      ? 'bg-indigo-600 text-white rounded-br-sm'
                      : isDark
                        ? 'bg-slate-800 text-slate-100 rounded-bl-sm'
                        : 'bg-slate-100 text-slate-800 rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Chat Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          onSendMessage(draft);
          setDraft('');
        }}
        className={`p-2.5 border-t flex items-center gap-2 ${
          isDark ? 'border-slate-800' : 'border-slate-200/80'
        }`}
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message room..."
          className={`flex-1 px-3 py-1.5 rounded-xl border text-xs outline-none focus:ring-2 focus:ring-indigo-500 ${
            isDark
              ? 'bg-slate-800 border-slate-700 text-white'
              : 'bg-slate-50 border-slate-200 text-slate-900'
          }`}
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
