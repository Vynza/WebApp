import { useEffect, useRef, useState, type RefObject } from 'react';
import { api } from './services/api';
import { extractDominantColor } from './utils/lyricsAndColor';
import type { Song } from './types';

type Deck = RefObject<HTMLAudioElement | null>;

export function useStudio(token: string | null, song: Song | null, playing: boolean,
  a: Deck, b: Deck, gapless: RefObject<unknown>, pause: () => void) {
  const [theme, setTheme] = useState(localStorage.getItem('vynza.theme') || 'Midnight Violet');
  const [lang, setLang] = useState(localStorage.getItem('vynza.lang') || 'id');
  const stop = useRef(pause);
  stop.current = pause;
  const [minutes, setMinutes] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [history, setHistory] = useState<number[]>([]);
  const [discovery, setDiscovery] = useState<{ trending: number[]; recommended: number[] }>({ trending: [], recommended: [] });
  useEffect(() => {
    const controller = new AbortController();
    api.discovery(token, controller.signal).then(data => {
      if (!controller.signal.aborted) setDiscovery(data);
    }).catch(() => { if (!controller.signal.aborted) setDiscovery({ trending: [], recommended: [] }); });
    return () => controller.abort();
  }, [token, history]);
  const last = useRef<number | null>(null);
  const [syncError, setSyncError] = useState(false);
  useEffect(() => {
    localStorage.setItem('vynza.theme', theme);
    localStorage.setItem('vynza.lang', lang);
    document.documentElement.lang = lang;
    let valid = true;
    const root = document.documentElement.style;
    root.removeProperty('--cover');
    if (theme === 'Adaptive') extractDominantColor(song?.cover_url).then(rgb => {
      if (valid) root.setProperty('--cover', rgb.join(' '));
    }).catch(() => {});
    return () => { valid = false; };
  }, [theme, lang, song?.cover_url]);

  useEffect(() => {
    if (!minutes) return;
    const timeout = window.setTimeout(() => {
      stop.current();
      setMinutes(0);
    }, minutes * 60000);
    return () => window.clearTimeout(timeout);
  }, [minutes]);

  useEffect(() => {
    let live = true;
    last.current = null;
    setHistory([]);
    setSyncError(false);
    if (!token) return;
    const load = () => api.history(token).then(ids => {
      if (live) { setHistory(ids); setSyncError(false); }
    }).catch(() => { if (live) setSyncError(true); });
    load();
    window.addEventListener('focus', load);
    return () => { live = false; window.removeEventListener('focus', load); };
  }, [token]);
  useEffect(() => {
    if (!song || !playing || last.current === song.id) return;
    const timer = window.setTimeout(() => {
      if (!gapless.current && a.current?.paused && b.current?.paused) return;
      last.current = song.id;
      setHistory(ids => [song.id, ...ids.filter(id => id !== song.id)].slice(0,30));
      if (token) api.history(token, song.id).catch(() => setSyncError(true));
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [song, playing, token, a, b]);

  return { theme, setTheme, minutes, setMinutes, shuffle, setShuffle, repeat, setRepeat,
    discovery, history, syncError, changeLanguage: () => setLang(lang === 'id' ? 'en' : 'id'),
    t: (en: string, id: string) => lang === 'id' ? id : en };
}
