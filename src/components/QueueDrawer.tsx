import { Language } from '../language';
import React, { useState } from 'react';
import { X, GripVertical, Trash2, Sparkles, Disc3, Play } from 'lucide-react';
import { Song } from '../types';

interface QueueDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentSong: Song | null;
  queue: Song[];
  crossfadeSeconds: number;
  onCrossfadeChange: (seconds: number) => void;
  onPlayFromQueue: (song: Song, index: number) => void;
  onReorderQueue: (fromIdx: number, toIdx: number) => void;
  onRemoveFromQueue: (idx: number) => void;
  onClearQueue: () => void;
  onGenerateQuickMix: () => void;
}

export const QueueDrawer: React.FC<QueueDrawerProps> = ({
  isOpen,
  onClose,
  currentSong,
  queue,
  crossfadeSeconds,
  onCrossfadeChange,
  onPlayFromQueue,
  onReorderQueue,
  onRemoveFromQueue,
  onClearQueue,
  onGenerateQuickMix,
}) => {
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const t = React.useContext(Language);
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-sm bg-surface-2/95 backdrop-blur-2xl border-l border-edge h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-edge">
          <div className="flex items-center space-x-2.5">
            <Disc3 className="w-5 h-5 text-white animate-spin" style={{ animationDuration: '6s' }} />
            <h3 className="font-display text-base font-bold text-white">{t('Smart Queue & DJ Mix','Antrean dan mix DJ')}</h3>
          </div>
          <button
            aria-label={t('Close queue','Tutup antrean')} onClick={onClose}
            className="p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.06] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* DJ Crossfade Control */}
        <div className="p-4 border-b border-edge bg-surface-1/80 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-200">{t('Seamless DJ Crossfade','Crossfade antarlagu')}</span>
            <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-surface-5 text-zinc-300 border border-edge">
              {crossfadeSeconds === 0 ? t('Gapless','Tanpa jeda') : `${crossfadeSeconds}s`}
            </span>
          </div>
          <input
            aria-label="Crossfade" type="range"
            min={0}
            max={12}
            step={1}
            value={crossfadeSeconds}
            onChange={(e) => onCrossfadeChange(parseInt(e.target.value, 10))}
            className="w-full cursor-pointer"
          />

          <button
            onClick={onGenerateQuickMix}
            className="w-full py-2.5 px-3 rounded-xl bg-white hover:bg-zinc-200 text-xs font-semibold text-black flex items-center justify-center space-x-2 transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('Quick Mix Radio (Auto-DJ)','Radio instan (Auto-DJ)')}</span>
          </button>
        </div>

        {/* Now Playing */}
        {currentSong && (
          <div className="px-4 pt-4 pb-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-500">
              {t('Now Playing','Sedang diputar')}
            </span>
            <div className="mt-2 flex items-center space-x-3 p-2.5 rounded-xl glass-active">
              <img
                src={currentSong.cover_url}
                alt={currentSong.title}
                className="w-11 h-11 rounded-lg object-cover ring-1 ring-white/10"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white truncate">{currentSong.title}</p>
                <p className="text-xs text-zinc-400 truncate">{currentSong.artist_name}</p>
              </div>
            </div>
          </div>
        )}

        {/* Up Next List */}
        <div className="flex items-center justify-between px-4 pt-3 pb-1">
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-500">
            {t('Up next','Berikutnya')} ({queue.length})
          </span>
          {queue.length > 0 && (
            <button
              onClick={onClearQueue}
              className="text-[11px] text-zinc-500 hover:text-white transition"
            >
              {t('Clear','Kosongkan')}
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-6 space-y-1.5">
          {queue.length === 0 ? (
            <div className="text-center py-12 text-zinc-500 text-xs leading-relaxed">
              {t('Add tracks or start a quick mix.', 'Tambahkan lagu atau mulai radio instan.')}
            </div>
          ) : (
            queue.map((song, idx) => (
              <div
                key={`${song.id}-${idx}`}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null && dragIdx !== idx) {
                    onReorderQueue(dragIdx, idx);
                  }
                  setDragIdx(null);
                }}
                className={`group flex items-center space-x-2.5 p-2 rounded-xl border transition cursor-grab active:cursor-grabbing ${
                  dragIdx === idx
                    ? 'glass-active'
                    : 'bg-surface-3/60 border-edge hover:border-edge-hover'
                }`}
              >
                <GripVertical className="w-4 h-4 text-zinc-600 group-hover:text-zinc-400 shrink-0" />
                <img
                  src={song.cover_url}
                  alt={song.title}
                  className="w-9 h-9 rounded-lg object-cover shrink-0"
                />
                <div
                  className="min-w-0 flex-1 cursor-pointer"
                  onClick={() => onPlayFromQueue(song, idx)}
                >
                  <p className="text-xs font-semibold text-white truncate">
                    {song.title}
                  </p>
                  <p className="text-[11px] text-zinc-500 truncate">{song.artist_name}</p>
                </div>
                <button
                  onClick={() => onPlayFromQueue(song, idx)}
                  className="p-1 text-zinc-400 hover:text-white opacity-0 group-hover:opacity-100 transition"
                  title={t('Play now','Putar sekarang')}
                >
                  <Play className="w-3.5 h-3.5" />
                </button>
                {idx > 0 && <button className="p-1" aria-label={t('Move up','Geser ke atas')}
                  onClick={() => onReorderQueue(idx, idx - 1)}>&uarr;</button>}
                {idx + 1 < queue.length && <button className="p-1" aria-label={t('Move down','Geser ke bawah')}
                  onClick={() => onReorderQueue(idx, idx + 1)}>&darr;</button>}
                <button
                  onClick={() => onRemoveFromQueue(idx)}
                  className="p-1 text-zinc-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition"
                  title={t('Remove','Hapus')}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
