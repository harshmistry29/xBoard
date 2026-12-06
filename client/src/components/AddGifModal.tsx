import React, { useRef, useState } from 'react';
import { Film, Link2, Upload, X } from 'lucide-react';
import { ThemeMode } from '../types/board';
import { getDoodleButtonClass, getThemeSurfaceClass, isDarkTheme } from '../utils/themes';

interface AddGifModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertGifFile: (file: File) => void;
  onInsertGifUrl: (url: string) => void;
  theme: ThemeMode;
}

export const AddGifModal: React.FC<AddGifModalProps> = ({
  isOpen,
  onClose,
  onInsertGifFile,
  onInsertGifUrl,
  theme,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [previewError, setPreviewError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const isDark = isDarkTheme(theme);
  const trimmedUrl = urlInput.trim();
  const isValidUrl = /^https?:\/\/.+/i.test(trimmedUrl);

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidUrl) return;
    onInsertGifUrl(trimmedUrl);
    setUrlInput('');
    setPreviewError(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className={`w-full max-w-md rounded-2xl p-5 shadow-2xl ${getThemeSurfaceClass(theme)}`}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-fuchsia-500 to-indigo-600 text-white flex items-center justify-center shadow-sm">
              <Film className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold leading-tight">Add Animated GIF</h2>
              <p className="text-[11px] opacity-65">Upload a .gif file or paste a direct GIF link</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-1.5 rounded-xl cursor-pointer ${
              isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={`w-full mb-4 py-5 px-4 rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            isDark
              ? 'border-slate-700 hover:border-indigo-400 hover:bg-slate-800/50'
              : 'border-slate-300 hover:border-indigo-500 hover:bg-indigo-50/40'
          }`}
        >
          <Upload className="w-5 h-5 text-indigo-500" />
          <span className="text-xs font-semibold">Choose GIF from device</span>
          <span className="text-[11px] opacity-60">Supports animated .gif (or drag &amp; drop onto canvas)</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/gif,image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              onInsertGifFile(f);
              onClose();
            }
            e.target.value = '';
          }}
        />

        <div className="flex items-center gap-2 mb-3">
          <div className={`h-px flex-1 ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`} />
          <span className="text-[10px] font-bold uppercase tracking-wider opacity-50">
            or paste GIF URL
          </span>
          <div className={`h-px flex-1 ${isDark ? 'bg-slate-700' : 'bg-slate-200'}`} />
        </div>

        <form onSubmit={handleUrlSubmit} className="space-y-3">
          <div className="relative">
            <Link2 className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
            <input
              type="url"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                setPreviewError(false);
              }}
              placeholder="https://media.giphy.com/media/.../giphy.gif"
              className={`w-full pl-8 pr-3 py-2 rounded-xl border text-xs outline-none ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-100 focus:border-indigo-500'
                  : 'bg-white border-slate-300 text-slate-800 focus:border-indigo-500'
              }`}
            />
          </div>

          {isValidUrl && (
            <div
              className={`rounded-xl border p-2 flex items-center justify-center min-h-[110px] max-h-[180px] overflow-hidden ${
                isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              {previewError ? (
                <span className="text-[11px] text-rose-500 font-medium">
                  Could not preview this URL (check that it links directly to a GIF/image)
                </span>
              ) : (
                <img
                  src={trimmedUrl}
                  alt="GIF Preview"
                  onError={() => setPreviewError(true)}
                  className="max-h-[160px] max-w-full rounded-lg object-contain"
                />
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={!isValidUrl || previewError}
            className={`w-full py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${getDoodleButtonClass(
              theme,
              true
            )}`}
          >
            <Film className="w-3.5 h-3.5" />
            Add GIF to Canvas
          </button>
        </form>
      </div>
    </div>
  );
};
