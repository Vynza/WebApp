import { Language } from '../language';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X, Play, Pause, SkipBack, SkipForward, Sparkles, Timer, RotateCcw, Check, Edit3
} from 'lucide-react';
import { Song } from '../types';
import { AudioVisualizer } from './AudioVisualizer';
import {
  extractDominantColor,
  getActiveLyricIndex,
  LyricLine,
  parseLrc,
} from '../utils/lyricsAndColor';

interface ZenLyricsModalProps {
  isOpen: boolean;
  onClose: () => void;
  song: Song | null;
  rawLyrics: string[];
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (time: number) => void;
}

export const ZenLyricsModal: React.FC<ZenLyricsModalProps> = ({
  isOpen,
  onClose,
  song,
  rawLyrics,
  currentTime,
  duration,
  isPlaying,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
}) => {
  const [dominantRgb, setDominantRgb] = useState<[number, number, number]>([124, 58, 237]);
  const [syncMode, setSyncMode] = useState(false);
  const [syncCursor, setSyncCursor] = useState(0);
  const [editMode, setEditMode] = useState(false);
  const [lyricsDraft, setLyricsDraft] = useState('');
  const [customLines, setCustomLines] = useState<LyricLine[] | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  const storageKey = song ? `vynza_custom_lyrics_${song.id}` : '';

  // Load custom synced lyrics if saved locally
  useEffect(() => {
    if (!song) return;
    setSyncMode(false);
    setEditMode(false);
    setSyncCursor(0);
    try {
      const saved = localStorage.getItem(`vynza_custom_lyrics_${song.id}`);
      if (saved) {
        setCustomLines(JSON.parse(saved));
      } else {
        setCustomLines(null);
      }
    } catch {
      setCustomLines(null);
    }
  }, [song?.id]);

  // Extract album art dominant color
  useEffect(() => {
    let active = true;
    if (song?.cover_url) {
      extractDominantColor(song.cover_url).then((rgb) => {
        if (active) setDominantRgb(rgb);
      });
    }
    return () => {
      active = false;
    };
  }, [song?.cover_url]);

  const lyrics: LyricLine[] = useMemo(() => {
    if (customLines && customLines.length > 0) return customLines;
    return parseLrc(rawLyrics);
  }, [customLines, rawLyrics]);

  const activeIndex = useMemo(
    () => getActiveLyricIndex(lyrics, currentTime),
    [lyrics, currentTime]
  );

  // Smooth auto-scroll to active lyric line
  useEffect(() => {
    if (!isOpen || syncMode) return;
    if (activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeIndex, isOpen, syncMode]);

  // Tap-to-sync handler (Spacebar or button)
  const handleTapSync = () => {
    if (!syncMode || !song || syncCursor >= lyrics.length) return;
    const base = customLines ? [...customLines] : lyrics.map((l) => ({ ...l }));
    base[syncCursor] = { ...base[syncCursor], time: Number(currentTime.toFixed(2)) };
    setCustomLines(base);
    localStorage.setItem(storageKey, JSON.stringify(base));
    if (syncCursor + 1 < lyrics.length) {
      setSyncCursor(syncCursor + 1);
    } else {
      setSyncMode(false);
      setSyncCursor(0);
    }
  };

  useEffect(() => {
    if (!isOpen || !syncMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleTapSync();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleOpenEditLyrics = () => {
    setSyncMode(false);
    setLyricsDraft(lyrics.map((l) => l.text).join('\n'));
    setEditMode((prev) => !prev);
  };

  const handleSavePastedLyrics = () => {
    if (!song) return;
    const rawLines = lyricsDraft
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (rawLines.length === 0) {
      localStorage.removeItem(storageKey);
      setCustomLines(null);
      setEditMode(false);
      return;
    }

    const hasLrcTags = rawLines.some((l) => /\[\d{1,2}:\d{2}/.test(l));
    let nextLines: LyricLine[];
    if (hasLrcTags) {
      nextLines = parseLrc(rawLines);
    } else {
      const totalDur = duration > 10 ? duration : rawLines.length * 4;
      const step = totalDur / rawLines.length;
      nextLines = rawLines.map((text, idx) => ({
        time: Number((idx * step).toFixed(2)),
        text,
      }));
    }

    setCustomLines(nextLines);
    localStorage.setItem(storageKey, JSON.stringify(nextLines));
    setEditMode(false);
  };

  const t = React.useContext(Language);
  if (!isOpen || !song) return null;

  const [r, g, b] = dominantRgb;
  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${mins}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-hidden text-white transition-colors duration-1000"
      style={{
        background: `radial-gradient(circle at 20% 25%, rgba(${r}, ${g}, ${b}, 0.48), transparent 55%),
                     radial-gradient(circle at 80% 75%, rgba(${Math.min(255, r + 40)}, ${Math.max(0, g - 20)}, ${Math.min(255, b + 60)}, 0.35), transparent 60%),
                     #07070b`,
      }}
    >
      {/* Subtle blurred cover art layer */}
      <div
        className="absolute inset-0 opacity-20 blur-3xl scale-110 pointer-events-none bg-cover bg-center transition-all duration-1000"
        style={{ backgroundImage: `url(${song.cover_url})` }}
      />

      {/* Top Bar */}
      <div className="relative z-10 flex items-center justify-between px-6 md:px-10 py-5">
        <div className="flex items-center space-x-2.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase bg-white/10 backdrop-blur-md border border-white/15">
            <Sparkles className="w-3.5 h-3.5 text-purple-300" />
            {t('Zen Mode Lyrics','Lirik mode Zen')}
          </span>
          {customLines && (
            <button
              onClick={() => {
                localStorage.removeItem(storageKey);
                setCustomLines(null);
              }}
              title={t('Reset sync','Atur ulang sinkronisasi')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] bg-white/10 hover:bg-white/20 text-zinc-300 transition"
            >
              <RotateCcw className="w-3 h-3" />
              {t('Reset Sync','Atur ulang sinkronisasi')}
            </button>
          )}
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={handleOpenEditLyrics}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition border ${
              editMode
                ? 'bg-white text-black border-white'
                : 'bg-white/10 hover:bg-white/20 border-white/15 text-zinc-200'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{editMode ? t('Close editor','Tutup editor') : t('Edit lyrics','Edit lirik')}</span>
          </button>

          <button
            onClick={() => {
              setEditMode(false);
              setSyncMode((prev) => !prev);
              setSyncCursor(0);
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition border ${
              syncMode
                ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                : 'bg-white/10 hover:bg-white/20 border-white/15 text-zinc-200'
            }`}
          >
            {syncMode ? <Check className="w-3.5 h-3.5" /> : <Timer className="w-3.5 h-3.5" />}
            <span>{syncMode ? t('Done','Selesai') : t('Tap to sync','Ketuk untuk sinkronisasi')}</span>
          </button>

          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md transition"
            title={t('Close Zen mode','Tutup mode Zen')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-8 px-6 md:px-12 pb-8 overflow-hidden items-center">
        {/* Left: Cover Art + Controls */}
        <div className="lg:col-span-5 flex flex-col items-center lg:items-start justify-center space-y-5 max-w-md mx-auto w-full">
          <div className="relative group w-56 h-56 md:w-72 md:h-72 rounded-3xl overflow-hidden shadow-2xl border border-white/15">
            <img
              src={song.cover_url}
              alt={song.title}
              className={`w-full h-full object-cover transition-transform duration-700 ${
                isPlaying ? 'scale-105' : 'scale-100'
              }`}
            />
          </div>

          <div className="text-center lg:text-left w-full">
            <h2 className="text-2xl md:text-3xl font-black tracking-tight text-white truncate">
              {song.title}
            </h2>
            <p className="text-sm md:text-base text-white/70 font-medium mt-1">
              {song.artist_name}
            </p>
          </div>

          {/* 60FPS Audio Visualizer */}
          <div className="w-full bg-black/25 backdrop-blur-md border border-white/10 rounded-2xl p-3">
            <AudioVisualizer isPlaying={isPlaying} barCount={48} height={40} />
          </div>

          {/* Seek & Playback Controls */}
          <div className="w-full space-y-3">
            <div className="flex items-center space-x-3 text-xs font-mono text-white/70">
              <span>{formatTime(currentTime)}</span>
              <div
                className="flex-1 h-1.5 bg-white/20 rounded-full cursor-pointer overflow-hidden"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pos = (e.clientX - rect.left) / rect.width;
                  if (duration) onSeek(pos * duration);
                }}
              >
                <div
                  className="h-full bg-white rounded-full transition-all"
                  style={{ width: `${duration ? (currentTime / duration) * 100 : 0}%` }}
                />
              </div>
              <span>{formatTime(duration)}</span>
            </div>

            <div className="flex items-center justify-center lg:justify-start space-x-6">
              <button onClick={onPrev} className="p-2 text-white/80 hover:text-white transition">
                <SkipBack className="w-6 h-6" />
              </button>
              <button
                onClick={onTogglePlay}
                className="w-12 h-12 rounded-full bg-white text-black hover:scale-105 transition flex items-center justify-center shadow-xl"
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 fill-black" />
                ) : (
                  <Play className="w-5 h-5 fill-black ml-0.5" />
                )}
              </button>
              <button onClick={onNext} className="p-2 text-white/80 hover:text-white transition">
                <SkipForward className="w-6 h-6" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Synced Karaoke Lyrics or Paste Editor */}
        <div className="lg:col-span-7 h-full max-h-[60vh] lg:max-h-[75vh] flex flex-col justify-center overflow-hidden">
          {editMode ? (
            <div className="bg-black/45 backdrop-blur-xl border border-white/15 rounded-3xl p-5 flex flex-col h-full max-h-[62vh]">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h4 className="text-sm font-bold text-white">{t('Paste lyrics','Paste Lirik Lagu')}</h4>
                  <p className="text-[11px] text-zinc-400">
                    {t('Paste lyrics line by line or use LRC [mm:ss.xx].','Tempel lirik per baris atau gunakan format LRC [mm:ss.xx].')}
                  </p>
                </div>
              </div>
              <textarea
                value={lyricsDraft}
                onChange={(e) => setLyricsDraft(e.target.value)}
                placeholder={t('Paste lyrics here...', 'Tempel lirik di sini...')}
                className="flex-1 w-full bg-black/50 border border-white/10 rounded-2xl p-4 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/30 resize-none leading-relaxed"
              />
              <div className="flex items-center justify-between mt-4 gap-3">
                <span className="text-[11px] text-zinc-400">
                  {t('After saving, tap to sync each line.', 'Setelah menyimpan, ketuk untuk menyelaraskan setiap baris.')}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => setEditMode(false)}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-zinc-200 transition"
                  >
                    {t('Cancel','Batal')}
                  </button>
                  <button
                    onClick={handleSavePastedLyrics}
                    className="px-5 py-2 rounded-xl bg-white hover:bg-zinc-200 text-xs font-semibold text-black transition"
                  >
                    {t('Save lyrics','Simpan Lirik')}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
              {syncMode && (
                <div className="mb-4 p-3 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-between">
                  <p className="text-xs text-emerald-200">
                    {t('Press Space or tap at line ', 'Tekan spasi atau ketuk pada baris ')}{syncCursor + 1}.
                  </p>
                  <button
                    onClick={handleTapSync}
                    className="px-3 py-1 rounded-lg bg-emerald-500 text-black text-xs font-bold hover:bg-emerald-400 transition"
                  >
                    Tap ({syncCursor + 1}/{lyrics.length})
                  </button>
                </div>
              )}

              <div
                className="overflow-y-auto pr-2 space-y-6 py-24 scroll-smooth"
                style={{
                  maskImage: 'linear-gradient(to bottom, transparent 0%, black 15%, black 85%, transparent 100%)',
                  WebkitMaskImage:
                    'linear-gradient(to bottom, transparent 0%, black 15%, black 85%, transparent 100%)',
                }}
              >
                {lyrics.map((line, idx) => {
                  const isActive = syncMode ? idx === syncCursor : idx === activeIndex;
                  const isPast = !syncMode && activeIndex > -1 && idx < activeIndex;

                  return (
                    <button
                      key={`${idx}-${line.time}`}
                      ref={isActive ? activeLineRef : null}
                      onClick={() => {
                        if (!syncMode) onSeek(line.time);
                      }}
                      className={`block w-full text-left transition-all duration-500 ease-out origin-left ${
                        isActive
                          ? 'text-2xl md:text-4xl font-black text-white scale-[1.03] drop-shadow-[0_0_24px_rgba(255,255,255,0.55)]'
                          : isPast
                          ? 'text-xl md:text-2xl font-bold text-white/30 hover:text-white/60'
                          : 'text-xl md:text-2xl font-bold text-white/55 hover:text-white/85'
                      }`}
                    >
                      {line.text}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
