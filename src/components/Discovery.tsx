import { useMemo } from 'react';
import type { Song, User } from '../types';
import type { useStudio } from '../useStudio';

type Props = {
  studio: ReturnType<typeof useStudio>;
  songs: Song[];
  favorites: Song[];
  loading: boolean;
  play: (song: Song) => void;
  home: boolean;
  user: User | null;
};

export function Discovery({ studio, songs, favorites, loading, play, home, user }: Props) {
  const { t, history, discovery } = studio;
  const { recent, picks, trending, weekly } = useMemo(() => {
    const byId = new Map(songs.map(s => [s.id, s]));
    const recent = history.map(id => byId.get(id)).filter((s): s is Song => !!s);
    const genres = new Set([...recent.slice(0,5), ...favorites].map(s => s.genre));
    const trending = [...songs].sort((a,b) => b.play_count - a.play_count);
    const resolve = (ids: number[]) => ids.map(id => byId.get(id)).filter((s): s is Song => !!s);
    const weekly = resolve(discovery.trending);
    const picks = [...resolve(discovery.recommended), ...trending.filter(s => genres.has(s.genre))]
      .filter((s, i, all) => !history.includes(s.id) && all.indexOf(s) === i);
    return { recent, picks, trending, weekly };
  }, [songs, favorites, history, discovery]);
  if (loading) return <div aria-busy="true" className="animate-pulse glass rounded-3xl h-40 mb-6" />;
  if (!home) return null;
  const rail = (title: string, tracks: Song[]) => tracks.length > 0 && (
    <section className="rail">
      <h2>{title}</h2>
      <div>{tracks.slice(0,10).map(track =>
        <button key={track.id} onClick={() => play(track)}>
          <img loading="lazy" alt="" src={track.cover_url} />
          <strong>{track.title}</strong><small>{track.artist_name}</small>
        </button>)}</div>
    </section>);
  return <>
    <h1 className="welcome">{t('Welcome','Selamat datang')}{user && ', ' + user.username}</h1>
    {studio.syncError && <p role="status">{t('History sync unavailable','Riwayat belum tersinkron')}</p>}
    {rail(t('Recently played','Baru diputar'), recent)}
    {rail(t('For you','Untuk kamu'), picks)}
    {rail(t('Trending this week','Tren minggu ini'), weekly)}
    {rail(t('Most played','Paling sering diputar'), trending)}
  </>;
}
