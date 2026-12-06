import React, { useMemo, useState } from 'react';
import {
  Clock,
  Copy,
  Layers,
  LayoutGrid,
  Menu,
  Moon,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { ThemeMode } from '../types/board';
import { LocalCanvasRecord } from '../utils/localBoards';
import {
  getDoodleButtonClass,
  getThemeSurfaceClass,
  isDarkTheme,
  isDoodleTheme,
} from '../utils/themes';

interface WorkspaceDashboardProps {
  isOpen: boolean;
  onClose: () => void;
  canvases: LocalCanvasRecord[];
  activeCanvasId: string;
  onOpenCanvas: (id: string) => void;
  onCreateCanvas: (name: string) => void;
  onRenameCanvas: (id: string, name: string) => void;
  onToggleFavorite: (id: string) => void;
  onDuplicateCanvas: (id: string) => void;
  onTrashCanvas: (id: string, permanent: boolean) => void;
  onRestoreCanvas: (id: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

type FilterTab = 'all' | 'favorites' | 'trash';

const TAB_LABELS: Record<FilterTab, string> = {
  all: 'All Canvases',
  favorites: 'Starred Canvases',
  trash: 'Trash',
};

export const WorkspaceDashboard: React.FC<WorkspaceDashboardProps> = ({
  isOpen,
  onClose,
  canvases,
  activeCanvasId,
  onOpenCanvas,
  onCreateCanvas,
  onRenameCanvas,
  onToggleFavorite,
  onDuplicateCanvas,
  onTrashCanvas,
  onRestoreCanvas,
  theme,
  onToggleTheme,
}) => {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [creatingName, setCreatingName] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const isDark = isDarkTheme(theme);
  const isDoodle = isDoodleTheme(theme);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return canvases
      .filter((c) => {
        if (filter === 'trash') return Boolean(c.isTrashed);
        if (c.isTrashed) return false;
        if (filter === 'favorites') return Boolean(c.isFavorite);
        return true;
      })
      .filter((c) => (!q ? true : c.name.toLowerCase().includes(q)))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [canvases, filter, search]);

  if (!isOpen) return null;

  const navItems: { id: FilterTab; label: string; icon: React.ReactNode }[] = [
    { id: 'all', label: 'All Canvases', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'favorites', label: 'Favorites', icon: <Star className="w-4 h-4" /> },
    { id: 'trash', label: 'Trash', icon: <Trash2 className="w-4 h-4" /> },
  ];

  return (
    <div
      className={`fixed inset-0 z-50 flex ${
        isDoodle
          ? 'bg-[#fffbeb] text-neutral-900'
          : isDark
            ? 'bg-slate-950 text-slate-100'
            : 'bg-slate-50 text-slate-900'
      }`}
    >
      {mobileSidebarOpen && (
        <div
          onClick={() => setMobileSidebarOpen(false)}
          className="md:hidden fixed inset-0 z-40 bg-black/45 backdrop-blur-xs"
        />
      )}

      {/* Left Workspace Sidebar Rail (Slide-over drawer on mobile) */}
      <aside
        className={`${
          mobileSidebarOpen ? 'fixed inset-y-0 left-0 z-50 flex shadow-2xl' : 'hidden md:flex'
        } md:static w-64 shrink-0 flex-col justify-between p-4 ${
          isDoodle
            ? 'bg-white border-r-2 border-neutral-900'
            : isDark
              ? 'bg-slate-900 border-r border-slate-800'
              : 'bg-white border-r border-slate-200'
        }`}
      >
        <div className="space-y-5">
          {/* Brand */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-8 h-8 rounded-xl font-bold text-sm flex items-center justify-center ${
                  isDoodle
                    ? 'bg-amber-300 border-2 border-neutral-900 shadow-[2px_2px_0px_#111827] text-neutral-950'
                    : isDark
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white'
                }`}
              >
                xB
              </div>
              <div>
                <div className="text-sm font-bold leading-tight">xBoard</div>
                <div className="text-[11px] opacity-55">My Canvases</div>
              </div>
            </div>
            <button
              onClick={() => setMobileSidebarOpen(false)}
              className="md:hidden p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Primary Create Button */}
          <button
            onClick={() => {
              setCreatingName('');
              setCreateModalOpen(true);
            }}
            className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${getDoodleButtonClass(
              theme,
              true
            )}`}
          >
            <Plus className="w-4 h-4" />
            New Canvas
          </button>

          {/* Navigation */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setFilter(item.id);
                    setMobileSidebarOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    active
                      ? getDoodleButtonClass(theme, true)
                      : isDoodle
                        ? 'hover:bg-amber-50 text-neutral-800 border-2 border-transparent'
                        : isDark
                          ? 'hover:bg-slate-800 text-slate-300'
                          : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="text-[11px] opacity-55 px-1 leading-relaxed">
          All canvases auto-save directly in your browser. Use <strong>Share / Go Live</strong> on any canvas to collaborate.
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header
          className={`px-4 md:px-7 py-3.5 md:py-4 flex flex-wrap items-center justify-between gap-3 border-b ${
            isDoodle
              ? 'border-neutral-900/15 bg-white/60'
              : isDark
                ? 'border-slate-800 bg-slate-900/50'
                : 'border-slate-200 bg-white/80'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className={`md:hidden p-2 rounded-xl cursor-pointer ${getDoodleButtonClass(theme, false)}`}
              title="Open Workspace Menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-base md:text-lg font-bold tracking-tight">{TAB_LABELS[filter]}</h1>
              <p className="text-[11px] md:text-xs opacity-60">
                {filtered.length} {filtered.length === 1 ? 'canvas' : 'canvases'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-64 md:w-72">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-45" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search canvases..."
                className={`w-full pl-9 pr-3 py-2 rounded-xl text-xs outline-none ${
                  isDoodle
                    ? 'bg-white border-2 border-neutral-900 shadow-[2px_2px_0px_#111827]'
                    : isDark
                      ? 'bg-slate-900 border border-slate-700 focus:ring-2 focus:ring-sky-500'
                      : 'bg-slate-50 border border-slate-200 focus:ring-2 focus:ring-indigo-500'
                }`}
              />
            </div>

            <button
              onClick={onToggleTheme}
              title="Cycle Theme (Light / Dark / Doodle)"
              className={`p-2 rounded-xl cursor-pointer shrink-0 ${getDoodleButtonClass(theme, isDoodle)}`}
            >
              {theme === 'dark' ? (
                <Moon className="w-4 h-4 text-sky-400" />
              ) : theme === 'doodle' ? (
                <Sparkles className="w-4 h-4 text-neutral-950" />
              ) : (
                <Sun className="w-4 h-4 text-amber-500" />
              )}
            </button>

            <button
              onClick={onClose}
              title="Back to Active Canvas"
              className={`px-2.5 sm:px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 ${getDoodleButtonClass(
                theme,
                false
              )}`}
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Close</span>
            </button>
          </div>
        </header>

        {/* Canvas Grid */}
        <main className="flex-1 overflow-y-auto p-4 md:p-7">
          {filtered.length === 0 ? (
            <div
              className={`max-w-md mx-auto mt-14 p-8 rounded-3xl text-center space-y-3 ${getThemeSurfaceClass(
                theme
              )}`}
            >
              <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
                <Layers className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold">
                {filter === 'all' ? 'No Canvases Yet' : `Nothing in ${TAB_LABELS[filter]}`}
              </h2>
              <p className="text-xs opacity-65 leading-relaxed">
                {filter === 'all'
                  ? 'Create a new canvas to start sketching, diagramming, or collaborating.'
                  : 'Canvases matching this view will appear here.'}
              </p>
              {filter === 'all' && (
                <button
                  onClick={() => {
                    setCreatingName('');
                    setCreateModalOpen(true);
                  }}
                  className={`mt-2 px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${getDoodleButtonClass(
                    theme,
                    true
                  )}`}
                >
                  <Plus className="w-4 h-4" />
                  Create New Canvas
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {filtered.map((c) => {
                const isActive = c.id === activeCanvasId;
                return (
                  <div
                    key={c.id}
                    className={`group rounded-2xl overflow-hidden flex flex-col transition-all hover:-translate-y-0.5 ${getThemeSurfaceClass(
                      theme
                    )} ${isActive ? 'ring-2 ring-indigo-500' : ''}`}
                  >
                    {/* Thumbnail Preview */}
                    <div
                      onClick={() => {
                        if (!c.isTrashed) onOpenCanvas(c.id);
                      }}
                      className={`aspect-[16/10] flex items-center justify-center relative overflow-hidden ${
                        c.isTrashed ? 'cursor-default opacity-60' : 'cursor-pointer'
                      } ${
                        isDoodle
                          ? 'bg-[#fffbeb] border-b-2 border-neutral-900'
                          : isDark
                            ? 'bg-slate-950 border-b border-slate-800'
                            : 'bg-slate-100/80 border-b border-slate-200/80'
                      }`}
                    >
                      {c.thumbnail ? (
                        <img
                          src={c.thumbnail}
                          alt={c.name}
                          className="w-full h-full object-contain p-2"
                        />
                      ) : (
                        <span className="font-hand text-2xl opacity-30 px-4 truncate">{c.name}</span>
                      )}

                      {isActive && !c.isTrashed && (
                        <span className="absolute top-2.5 left-2.5 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-indigo-600 text-white">
                          Open
                        </span>
                      )}

                      {!c.isTrashed && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavorite(c.id);
                          }}
                          title={c.isFavorite ? 'Remove favorite' : 'Add to favorites'}
                          className={`absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-black/50 text-white cursor-pointer transition-opacity ${
                            c.isFavorite ? 'text-amber-400 opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${c.isFavorite ? 'fill-amber-400' : ''}`} />
                        </button>
                      )}

                      {!c.isTrashed && (
                        <div className="opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-2 right-2 px-2.5 py-1 rounded-lg bg-black/75 text-white text-[10px] font-semibold">
                          Open →
                        </div>
                      )}
                    </div>

                    {/* Details & Quick Actions */}
                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                      <div>
                        {renamingId === c.id ? (
                          <input
                            autoFocus
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onBlur={() => {
                              if (renameValue.trim()) {
                                onRenameCanvas(c.id, renameValue.trim());
                              }
                              setRenamingId(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === 'Escape') {
                                (e.target as HTMLInputElement).blur();
                              }
                            }}
                            className="w-full text-sm font-bold bg-transparent border-b border-indigo-500 outline-none"
                          />
                        ) : (
                          <h3
                            onDoubleClick={() => {
                              setRenamingId(c.id);
                              setRenameValue(c.name);
                            }}
                            title="Double-click to rename"
                            className="text-sm font-bold truncate cursor-pointer"
                          >
                            {c.name}
                          </h3>
                        )}

                        <div className="flex items-center gap-2 text-[11px] opacity-60 mt-1">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {new Date(c.updatedAt).toLocaleDateString()}
                          </span>
                          <span>•</span>
                          <span>{c.elements.length} shapes</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-1 pt-1.5 border-t border-slate-500/15">
                        {c.isTrashed ? (
                          <>
                            <button
                              onClick={() => onRestoreCanvas(c.id)}
                              title="Restore"
                              className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-500 cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => onTrashCanvas(c.id, true)}
                              title="Delete Permanently"
                              className="p-1.5 rounded-lg bg-rose-500/15 text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => onDuplicateCanvas(c.id)}
                              title="Duplicate"
                              className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => onTrashCanvas(c.id, false)}
                              title="Move to Trash"
                              className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {/* Create Canvas Prompt Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onCreateCanvas(creatingName.trim() || 'Untitled Canvas');
              setCreateModalOpen(false);
            }}
            className={`w-full max-w-sm rounded-2xl p-5 space-y-4 ${getThemeSurfaceClass(theme)}`}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">New Canvas</h3>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              autoFocus
              type="text"
              value={creatingName}
              onChange={(e) => setCreatingName(e.target.value)}
              placeholder="e.g. System Architecture Diagram"
              className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${
                isDoodle
                  ? 'border-2 border-neutral-900 bg-white'
                  : isDark
                    ? 'bg-slate-800 border-slate-700 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${getDoodleButtonClass(
                  theme,
                  false
                )}`}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${getDoodleButtonClass(
                  theme,
                  true
                )}`}
              >
                Create &amp; Open
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
