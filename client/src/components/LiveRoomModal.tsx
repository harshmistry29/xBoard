import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Radio,
  RefreshCw,
  Sparkles,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { ServerStatus } from '../hooks/useCollaboration';
import { ThemeMode } from '../types/board';
import { getThemeSurfaceClass, isDarkTheme } from '../utils/themes';

interface LiveRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialRoomKey?: string;
  defaultName: string;
  defaultColor: string;
  currentRoomKey: string | null;
  connecting: boolean;
  serverStatus: ServerStatus;
  errorMessage: string | null;
  isAuthenticated: boolean;
  onRequireSignIn: () => void;
  onRetryServerCheck: () => void;
  onCreateRoom: (name: string, color: string) => void;
  onJoinRoom: (roomKey: string, name: string, color: string) => void;
  onGoOffline: () => void;
  theme: ThemeMode;
}

const USER_COLORS = ['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#06b6d4', '#8b5cf6'];

export const LiveRoomModal: React.FC<LiveRoomModalProps> = ({
  isOpen,
  onClose,
  initialRoomKey = '',
  defaultName,
  defaultColor,
  currentRoomKey,
  connecting,
  serverStatus,
  errorMessage,
  isAuthenticated,
  onRequireSignIn,
  onRetryServerCheck,
  onCreateRoom,
  onJoinRoom,
  onGoOffline,
  theme,
}) => {
  const [name, setName] = useState(defaultName);
  const [color, setColor] = useState(defaultColor);
  const [joinKey, setJoinKey] = useState(initialRoomKey);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      onRetryServerCheck();
    }
  }, [isOpen, onRetryServerCheck]);

  if (!isOpen) return null;

  const isDark = isDarkTheme(theme);

  const copyShareInfo = () => {
    if (!currentRoomKey) return;
    const url = `${window.location.origin}?room=${currentRoomKey}`;
    navigator.clipboard.writeText(url).catch(() => {
      navigator.clipboard.writeText(currentRoomKey).catch(() => {});
    });
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div
        className={`w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl p-5 sm:p-6 ${getThemeSurfaceClass(theme)}`}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <Radio className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold leading-tight">Live Co-Drawing &amp; Voice</h2>
              <p className="text-xs opacity-65">
                Anyone with the Room Key can draw together in real time &amp; optionally join voice mic
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-1.5 rounded-lg cursor-pointer ${
              isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Server Connectivity Status */}
        <div
          className={`mb-4 px-3 py-2 rounded-xl border text-xs flex items-center justify-between ${
            serverStatus === 'online'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
              : serverStatus === 'offline'
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-500'
                : isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-300'
                  : 'bg-slate-100 border-slate-200 text-slate-600'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            <span
              className={`w-2 h-2 rounded-full ${
                serverStatus === 'online'
                  ? 'bg-emerald-500'
                  : serverStatus === 'offline'
                    ? 'bg-rose-500'
                    : 'bg-amber-400 animate-pulse'
              }`}
            />
            {serverStatus === 'online' && 'Live Server Online (Ready for rooms & voice)'}
            {serverStatus === 'offline' && 'Live Server Offline — run "npm run dev" in xBoard/'}
            {serverStatus === 'checking' && 'Checking live server connection...'}
          </div>
          <button
            onClick={onRetryServerCheck}
            title="Re-check server connection"
            className="p-1 rounded-md hover:bg-black/10 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${serverStatus === 'checking' ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {errorMessage && (
          <div className="mb-4 px-3 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-500 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Active Room Share Card */}
        {currentRoomKey && (
          <div
            className={`mb-4 p-3 rounded-xl border ${
              isDark ? 'bg-slate-800/70 border-slate-700' : 'bg-indigo-50/70 border-indigo-200'
            }`}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider opacity-70 mb-1">
              Currently Connected Room Key
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-ui text-base font-bold text-indigo-500">
                {currentRoomKey}
              </span>
              <button
                onClick={copyShareInfo}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied Link' : 'Copy Invite Link'}
              </button>
            </div>
          </div>
        )}

        {/* Display Name & Cursor Color */}
        <div className="space-y-3 mb-5">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider opacity-70 mb-1">
              Your Display Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Harsh"
              className={`w-full px-3 py-2 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-indigo-500 ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider opacity-70 mb-1.5">
              Cursor Badge Color
            </label>
            <div className="flex items-center gap-2">
              {USER_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                    color === c ? 'ring-2 ring-offset-2 ring-indigo-500 scale-110' : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Create New Live Room */}
        {isAuthenticated ? (
          <button
            disabled={connecting || !name.trim() || serverStatus === 'offline'}
            onClick={() => onCreateRoom(name.trim() || 'Guest', color)}
            className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors mb-4"
          >
            <Sparkles className="w-4 h-4" />
            {connecting ? 'Connecting to Room...' : 'Start New Live Room (Carry Over Canvas)'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onRequireSignIn}
            className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors mb-4"
          >
            <Sparkles className="w-4 h-4" />
            Sign In to Create &amp; Host a Live Room
          </button>
        )}

        <div className="relative flex items-center justify-center my-3">
          <div className={`w-full border-t ${isDark ? 'border-slate-700' : 'border-slate-200'}`} />
          <span
            className={`px-3 text-xs font-medium uppercase ${
              isDark ? 'bg-slate-900 text-slate-400' : 'bg-white text-slate-400'
            }`}
          >
            Or Join with Room Key
          </span>
          <div className={`w-full border-t ${isDark ? 'border-slate-700' : 'border-slate-200'}`} />
        </div>

        {/* Join Existing Room */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!joinKey.trim() || connecting || serverStatus === 'offline') return;
            onJoinRoom(joinKey.trim().toUpperCase(), name.trim() || 'Guest', color);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              type="text"
              value={joinKey}
              onChange={(e) => setJoinKey(e.target.value.toUpperCase())}
              placeholder="XB-XXXX-XX"
              className={`w-full pl-9 pr-3 py-2 rounded-xl border text-sm font-mono-ui uppercase outline-none focus:ring-2 focus:ring-indigo-500 ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />
          </div>
          <button
            type="submit"
            disabled={!joinKey.trim() || connecting || serverStatus === 'offline'}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Users className="w-4 h-4" />
            Join
          </button>
        </form>

        {currentRoomKey && (
          <button
            onClick={onGoOffline}
            className={`mt-4 w-full py-2 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 cursor-pointer ${
              isDark
                ? 'border-slate-700 hover:bg-slate-800 text-slate-300'
                : 'border-slate-200 hover:bg-slate-100 text-slate-700'
            }`}
          >
            <WifiOff className="w-4 h-4" />
            Leave Room & Switch to Offline Mode
          </button>
        )}
      </div>
    </div>
  );
};
