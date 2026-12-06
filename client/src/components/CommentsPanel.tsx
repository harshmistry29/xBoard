import React, { useState } from 'react';
import { Check, MessageSquare, RotateCcw, Send, Trash2, X } from 'lucide-react';
import { CommentThread, ThemeMode } from '../types/board';
import { getThemeSurfaceClass, isDarkTheme } from '../utils/themes';

interface CommentsPanelProps {
  comments: CommentThread[];
  activeCommentId: string | null;
  pendingPin: { x: number; y: number; elementId?: string } | null;
  onCancelPending: () => void;
  onSubmitNew: (text: string) => void;
  onSelectComment: (id: string | null) => void;
  onReply: (commentId: string, text: string) => void;
  onResolve: (commentId: string, resolved: boolean) => void;
  onDelete: (commentId: string) => void;
  theme: ThemeMode;
}

export const CommentsPanel: React.FC<CommentsPanelProps> = ({
  comments,
  activeCommentId,
  pendingPin,
  onCancelPending,
  onSubmitNew,
  onSelectComment,
  onReply,
  onResolve,
  onDelete,
  theme,
}) => {
  const [newText, setNewText] = useState('');
  const [replyText, setReplyText] = useState('');

  if (!pendingPin && !activeCommentId) return null;

  const isDark = isDarkTheme(theme);
  const surface = getThemeSurfaceClass(theme);

  const activeThread = comments.find((c) => c.id === activeCommentId);

  return (
    <div
      className={`fixed inset-x-3 bottom-[74px] md:inset-x-auto md:bottom-16 md:right-3 z-40 md:w-80 rounded-2xl p-3.5 ${surface}`}
    >
      {pendingPin ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newText.trim()) return;
            onSubmitNew(newText.trim());
            setNewText('');
          }}
          className="space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
              <span>Add Comment</span>
            </div>
            <button type="button" onClick={onCancelPending} className="p-1 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <textarea
            autoFocus
            rows={2}
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            placeholder="Write a comment on this object or spot..."
            className={`w-full px-2.5 py-2 rounded-xl border text-xs outline-none focus:ring-2 focus:ring-indigo-500 resize-none ${
              isDark
                ? 'bg-slate-800 border-slate-700 text-white'
                : 'bg-slate-50 border-slate-200 text-slate-900'
            }`}
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancelPending}
              className="px-2.5 py-1 rounded-lg text-xs opacity-70 hover:opacity-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newText.trim()}
              className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer"
            >
              Post
            </button>
          </div>
        </form>
      ) : activeThread ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className="w-5 h-5 rounded-full text-[10px] font-bold text-white flex items-center justify-center"
                style={{ backgroundColor: activeThread.authorColor }}
              >
                {activeThread.authorName.slice(0, 1).toUpperCase()}
              </span>
              <span className="text-xs font-bold">{activeThread.authorName}</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => onResolve(activeThread.id, !activeThread.resolved)}
                title={activeThread.resolved ? 'Reopen' : 'Mark Resolved'}
                className={`p-1 rounded-lg cursor-pointer ${
                  activeThread.resolved
                    ? 'text-amber-500 hover:bg-amber-500/10'
                    : 'text-emerald-500 hover:bg-emerald-500/10'
                }`}
              >
                {activeThread.resolved ? (
                  <RotateCcw className="w-3.5 h-3.5" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                onClick={() => onDelete(activeThread.id)}
                title="Delete Thread"
                className="p-1 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onSelectComment(null)}
                className="p-1 rounded-lg cursor-pointer opacity-70 hover:opacity-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <p className={`text-xs leading-relaxed ${activeThread.resolved ? 'line-through opacity-55' : ''}`}>
            {activeThread.text}
          </p>

          {activeThread.replies.length > 0 && (
            <div
              className={`max-h-36 overflow-y-auto space-y-2 pt-2 border-t ${
                isDark ? 'border-slate-800' : 'border-slate-200'
              }`}
            >
              {activeThread.replies.map((r) => (
                <div key={r.id} className="text-xs space-y-0.5">
                  <div className="flex items-center gap-1.5 font-semibold text-[11px]">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: r.authorColor }}
                    />
                    <span>{r.authorName}</span>
                  </div>
                  <p className="opacity-85 pl-3.5">{r.text}</p>
                </div>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!replyText.trim()) return;
              onReply(activeThread.id, replyText.trim());
              setReplyText('');
            }}
            className="flex gap-1.5 pt-1"
          >
            <input
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Reply..."
              className={`flex-1 px-2.5 py-1.5 rounded-xl border text-xs outline-none focus:ring-2 focus:ring-indigo-500 ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />
            <button
              type="submit"
              disabled={!replyText.trim()}
              className="p-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
};
