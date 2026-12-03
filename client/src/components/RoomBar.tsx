import React, { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileJson,
  FileText,
  Image as ImageIcon,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  PhoneOff,
  Radio,
  Sparkles,
  Sun,
  Upload,
  Users,
} from 'lucide-react';
import { Participant, ThemeMode } from '../types/board';
import { getDoodleButtonClass, getThemeSurfaceClass, isDarkTheme, isDoodleTheme } from '../utils/themes';

interface RoomBarProps {
  roomKey: string | null;
  connected: boolean;
  participants: Participant[];
  inCall: boolean;
  isMuted: boolean;
  unreadChatCount: number;
  roomPanelOpen: boolean;
  theme: ThemeMode;
  onOpenRoomModal: () => void;
  onLeaveRoom: () => void;
  onToggleRoomPanel: () => void;
  onJoinCall: () => void;
  onLeaveCall: () => void;
  onToggleMute: () => void;
  onToggleTheme: () => void;
  onExportPNG: () => void;
  onCopyPNG: () => void;
  onExportSVG: () => void;
  onExportPDF: () => void;
  onExportJSON: () => void;
  onImportJSON: (file: File) => void;
}

export const RoomBar: React.FC<RoomBarProps> = ({
  roomKey,
  connected,
  participants,
  inCall,
  isMuted,
  unreadChatCount,
  roomPanelOpen,
  theme,
  onOpenRoomModal,
  onLeaveRoom,
  onToggleRoomPanel,
  onJoinCall,
  onLeaveCall,
  onToggleMute,
  onToggleTheme,
  onExportPNG,
  onCopyPNG,
  onExportSVG,
  onExportPDF,
  onExportJSON,
  onImportJSON,
}) => {
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isDark = isDarkTheme(theme);
  const isDoodle = isDoodleTheme(theme);
  const surface = getThemeSurfaceClass(theme);

  const copyRoomKey = () => {
    if (!roomKey) return;
    const url = `${window.location.origin}?room=${roomKey}`;
    navigator.clipboard.writeText(url).catch(() => {
      navigator.clipboard.writeText(roomKey).catch(() => {});
    });
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const inCallCount = participants.filter((p) => p.inCall).length;

  const themeTooltip =
    theme === 'light'
      ? 'Clean Paper (Click for Dark)'
      : theme === 'dark'
        ? 'Dark Mode (Click for Doodle)'
        : 'Doodle Theme (Click for Clean Paper)';

  return (
    <div className="pointer-events-auto shrink-0 flex items-center gap-2">
      {/* Live Collaboration & Voice Bar */}
      <div className={`flex items-center gap-1.5 px-2 py-1.5 rounded-2xl ${surface}`}>
        {roomKey ? (
          <>
            {/* Room Key & Invite Copy */}
            <button
              onClick={copyRoomKey}
              title="Click to copy Room Invite Link"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                isDoodle ? 'border-2' : 'border'
              } ${
                connected
                  ? isDoodle
                    ? 'bg-yellow-300 border-slate-950 text-slate-950'
                    : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                  : 'bg-amber-400/20 border-amber-500 text-amber-700 dark:text-amber-300'
              }`}
            >
              <Radio className={`w-3.5 h-3.5 ${connected ? 'animate-pulse' : ''}`} />
              <span className="font-mono-ui">{roomKey}</span>
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3 h-3 opacity-75" />}
            </button>

            {/* People & Chat Drawer Toggle */}
            <button
              onClick={onToggleRoomPanel}
              title="See people in room & chat"
              className={`relative flex items-center gap-1.5 px-2 py-1 rounded-xl text-xs font-bold cursor-pointer ${getDoodleButtonClass(
                theme,
                roomPanelOpen
              )}`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{participants.length}</span>
              <MessageSquare className="w-3 h-3 opacity-75" />
              {unreadChatCount > 0 && !roomPanelOpen && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 border border-slate-900 text-white text-[9px] font-bold flex items-center justify-center">
                  {unreadChatCount > 9 ? '9+' : unreadChatCount}
                </span>
              )}
            </button>

            {/* Voice Mic Controls */}
            {!inCall ? (
              <button
                onClick={onJoinCall}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold cursor-pointer ${getDoodleButtonClass(
                  theme,
                  true
                )}`}
                title="Turn on microphone to talk with teammates in this room"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Join Mic{inCallCount > 0 ? ` (${inCallCount})` : ''}</span>
              </button>
            ) : (
              <div className="flex items-center gap-1">
                <button
                  onClick={onToggleMute}
                  title={isMuted ? 'Unmute your microphone' : 'Mute your microphone'}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                    isDoodle ? 'border-2 border-slate-950 shadow-[2px_2px_0px_#111827]' : 'border'
                  } ${
                    isMuted
                      ? 'bg-amber-300 text-slate-950 border-amber-500'
                      : 'bg-emerald-500 text-white border-emerald-600'
                  }`}
                >
                  {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{isMuted ? 'Muted' : 'Mic On'}</span>
                </button>
                <button
                  onClick={onLeaveCall}
                  title="Leave voice chat (stay on shared board)"
                  className={`p-1.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white cursor-pointer ${
                    isDoodle
                      ? 'border-2 border-slate-950 shadow-[2px_2px_0px_#111827] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none'
                      : 'border border-rose-600'
                  }`}
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Leave / End Live Room */}
            <button
              onClick={onLeaveRoom}
              title="Leave this live room and return to Solo mode"
              className={`flex items-center gap-1 px-2 py-1 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                isDoodle
                  ? 'bg-white hover:bg-rose-500 text-rose-600 hover:text-white border-2 border-slate-950 shadow-[2px_2px_0px_#111827] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none'
                  : 'bg-rose-500/10 hover:bg-rose-500 text-rose-600 dark:text-rose-400 hover:text-white border border-rose-500/30'
              }`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Leave</span>
            </button>
          </>
        ) : (
          <button
            onClick={onOpenRoomModal}
            className={`flex items-center gap-2 px-3 py-1 rounded-xl text-xs font-bold cursor-pointer ${getDoodleButtonClass(
              theme,
              true
            )}`}
            title="Start or join a live room to draw & talk together"
          >
            <Users className="w-3.5 h-3.5" />
            <span>Share / Go Live</span>
          </button>
        )}
      </div>

      {/* Theme Toggle & Export Menu */}
      <div className="relative">
        <div className={`flex items-center gap-1.5 p-1.5 rounded-2xl ${surface}`}>
          <button
            onClick={onToggleTheme}
            title={themeTooltip}
            className={`p-1.5 rounded-xl cursor-pointer ${getDoodleButtonClass(theme, isDoodle)}`}
          >
            {theme === 'dark' ? (
              <Moon className="w-4 h-4 text-indigo-300" />
            ) : theme === 'doodle' ? (
              <Sparkles className="w-4 h-4 text-slate-950" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500" />
            )}
          </button>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            title="Export & Import Board"
            className={`p-1.5 rounded-xl cursor-pointer ${getDoodleButtonClass(theme, menuOpen)}`}
          >
            <Download className="w-4 h-4" />
          </button>
        </div>

        {menuOpen && (
          <div className={`absolute right-0 mt-2 w-48 rounded-2xl p-1.5 ${surface}`}>
            <button
              onClick={() => {
                onExportPNG();
                setMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                isDark ? 'hover:bg-white/10' : 'hover:bg-violet-50'
              }`}
            >
              <ImageIcon className="w-4 h-4 text-violet-500" />
              Export as PNG
            </button>
            <button
              onClick={() => {
                onCopyPNG();
                setMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                isDark ? 'hover:bg-white/10' : 'hover:bg-violet-50'
              }`}
            >
              <Copy className="w-4 h-4 text-indigo-500" />
              Copy PNG to Clipboard
            </button>
            <button
              onClick={() => {
                onExportSVG();
                setMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                isDark ? 'hover:bg-white/10' : 'hover:bg-violet-50'
              }`}
            >
              <ImageIcon className="w-4 h-4 text-emerald-500" />
              Export as SVG
            </button>
            <button
              onClick={() => {
                onExportPDF();
                setMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                isDark ? 'hover:bg-white/10' : 'hover:bg-violet-50'
              }`}
            >
              <FileText className="w-4 h-4 text-rose-500" />
              Export as PDF
            </button>
            <button
              onClick={() => {
                onExportJSON();
                setMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                isDark ? 'hover:bg-white/10' : 'hover:bg-violet-50'
              }`}
            >
              <FileJson className="w-4 h-4 text-amber-500" />
              Save .xboard File
            </button>
            <button
              onClick={() => {
                fileInputRef.current?.click();
                setMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                isDark ? 'hover:bg-white/10' : 'hover:bg-violet-50'
              }`}
            >
              <Upload className="w-4 h-4 text-sky-500" />
              Load .xboard File
            </button>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.xboard,.xboard.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportJSON(file);
            e.target.value = '';
          }}
        />
      </div>
    </div>
  );
};
