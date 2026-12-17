import { useEffect, useRef, useState } from 'react';
import type { Song } from './types';
import { API_BASE } from './services/api';

type Snapshot = { song_id: number; position: number; queue: number[]; revision: number };

export function usePlayback(token: string | null, song: Song | null, position: number,
  queue: Song[], playing: boolean) {
  const [saved, setSaved] = useState<Snapshot | null>(null);
  const [status, setStatus] = useState<'ok' | 'offline' | 'conflict'>('ok');
  const latest = useRef({ song, position, queue, playing });
  latest.current = { song, position, queue, playing };
  const commands = useRef({ save: () => {}, refresh: () => {}, resume: () => {} });

  useEffect(() => {
    setSaved(null);
    setStatus('ok');
    if (!token) {
      commands.current = { save: () => {}, refresh: () => {}, resume: () => {} };
      return;
    }
    let live = true;
    let revision = -1;
    let dirty = false;
    let busy = false;
    let pending = false;
    let blocked = false;
    const url = API_BASE + '/playback';
    const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
    const refresh = async () => {
      if (busy || !live) return;
      busy = true;
      try {
        const res = await fetch(url, { headers, cache: 'no-store' });
        if (!res.ok) throw new Error();
        const data: Snapshot | null = res.status === 204 ? null : await res.json();
        if (!live) return;
        const changed = revision >= 0 && revision !== (data?.revision || 0);
        if (changed && (latest.current.playing || dirty)) blocked = true;
        revision = data?.revision || 0;
        setSaved(data);
        setStatus(blocked ? 'conflict' : 'ok');
      } catch { if (live) setStatus('offline'); }
      finally { busy = false; }
      if (live && pending && !blocked && revision >= 0) void save();
    };
    const save = async () => {
      const current = latest.current;
      if (!live || !current.song || blocked || !dirty) return;
      if (busy) { pending = true; return; }
      if (revision < 0) { pending = true; await refresh(); return; }
      busy = true;
      pending = false;
      try {
        const body: Snapshot = {
          song_id: current.song.id, position: Math.max(0, current.position),
          queue: current.queue.slice(0,200).map(s => s.id), revision,
        };
        const res = await fetch(url, { method: 'PUT', headers, body: JSON.stringify(body), keepalive: true });
        if (!live) return;
        if (res.status === 409) {
          blocked = true;
          busy = false;
          await refresh();
          return;
        }
        if (!res.ok) throw new Error();
        const data: Snapshot = await res.json();
        if (!live) return;
        revision = data.revision;
        dirty = pending;
        setSaved(data);
        setStatus('ok');
      } catch { if (live) setStatus('offline'); }
      finally { busy = false; }
      if (pending && live && !blocked) void save();
    };
    const checkpoint = () => {
      if (latest.current.playing) dirty = true;
      void save();
    };
    const focus = () => { if (!latest.current.playing) void refresh(); };
    commands.current = {
      save: () => { dirty = true; void save(); },
      refresh: () => { void refresh(); },
      resume: () => { blocked = false; dirty = false; setStatus('ok'); },
    };
    void refresh();
    const interval = window.setInterval(checkpoint, 10000);
    window.addEventListener('pagehide', checkpoint);
    window.addEventListener('focus', focus);
    window.addEventListener('online', focus);
    return () => {
      live = false;
      clearInterval(interval);
      window.removeEventListener('pagehide', checkpoint);
      window.removeEventListener('focus', focus);
      window.removeEventListener('online', focus);
    };
  }, [token]);

  const previousQueue = useRef(queue);
  const wasPlaying = useRef(false);
  useEffect(() => {
    const editedQueue = previousQueue.current !== queue && !playing && !!song && saved?.song_id === song.id;
    previousQueue.current = queue;
    if (token && ((wasPlaying.current && !playing) || editedQueue)) commands.current.save();
    wasPlaying.current = playing;
  }, [playing, token, queue, saved?.song_id, song]);
  return { saved, status, commands };
}
