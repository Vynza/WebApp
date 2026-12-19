import { useMemo, useState } from 'react';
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
  const storageKey = 'vynza.discovery.genres.' + (user?.id ?? 'guest');
  const [preferred, setPreferred] = useState<string[]>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(storageKey) || '[]');
      return Array.isArray(stored) ? stored.filter((genre): genre is string => typeof genre === 'string') : [];
    } catch { return []; }
  });
  const [editing, setEditing] = useState(false);
  const updateGenres = (genres: string[]) => {
    setPreferred(genres);
    try { localStorage.setItem(storageKey, JSON.stringify(genres)); } catch { /* Keep preferences for this session. */ }
  };
  const { recent, picks, trending, weekly, genres } = useMemo(() => {
    const byId = new Map(songs.map(s => [s.id, s]));
    const recent = history.map(id => byId.get(id)).filter((s): s is Song => !!s);
    const signals = [...recent.slice(0, 5), ...favorites];
    const favoriteIds = new Set(favorites.map(song => song.id));
    const seenIds = new Set(history);
    const suggestedIds = new Set(discovery.recommended);
    const artistIds = new Set(signals.map(song => song.artist_id));
    const inferredGenres = new Set(signals.map(song => song.genre).filter(Boolean));
    const chosenGenres = new Set(preferred);
    const genres = [...new Set(songs.map(song => song.genre).filter(Boolean))].sort();
    const trending = [...songs].sort((a, b) => b.play_count - a.play_count);
    const weekly = discovery.trending.map(id => byId.get(id)).filter((s): s is Song => !!s);
    const picks = trending.filter(song => !seenIds.has(song.id) && !favoriteIds.has(song.id)).map(song => {
      const preferredGenre = chosenGenres.has(song.genre);
      const similarArtist = artistIds.has(song.artist_id);
      const similarGenre = inferredGenres.has(song.genre);
      const score = (preferredGenre ? 8 : 0) + (similarArtist ? 4 : 0)
        + (suggestedIds.has(song.id) ? 2 : 0) + (similarGenre ? 1 : 0);
      return { song, score, preferredGenre, similarArtist, similarGenre };
    }).sort((a, b) => b.score - a.score);
    return { recent, picks, trending, weekly, genres };
  }, [songs, favorites, history, discovery, preferred]);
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
    {genres.length > 0 && <div className="mb-4">
      <button type="button" aria-expanded={editing} aria-controls="discovery-genres" onClick={() => setEditing(!editing)}
        className="glass glass-hover rounded-full px-4 py-2 text-sm">
        {t('Choose favorite genres', 'Pilih genre favorit')}
        {preferred.length > 0 && ` (${preferred.length})`}
      </button>
      {editing && <div id="discovery-genres" className="mt-3 flex flex-wrap gap-2">
        {genres.map(genre => <button type="button" key={genre} aria-pressed={preferred.includes(genre)}
          onClick={() => updateGenres(preferred.includes(genre) ? preferred.filter(item => item !== genre) : [...preferred, genre])}
          className={`rounded-full px-3 py-1.5 text-sm ${preferred.includes(genre) ? 'bg-white text-zinc-900' : 'glass glass-hover'}`}>
          {genre}
        </button>)}
        {preferred.length > 0 && <button type="button" onClick={() => updateGenres([])}
          className="px-3 py-1.5 text-sm underline">{t('Clear choices', 'Hapus pilihan')}</button>}
      </div>}
    </div>}
    {rail(t('Recently played','Baru diputar'), recent)}
    {picks.length > 0 && <section className="rail">
      <h2>{picks[0].score > 0 ? t('For you','Untuk kamu') : t('Discover tracks','Temukan lagu')}</h2>
      <div>{picks.slice(0, 10).map(({ song, preferredGenre, similarArtist, similarGenre }) =>
        <button key={song.id} onClick={() => play(song)}>
          <img loading="lazy" alt="" src={song.cover_url} />
          <strong>{song.title}</strong><small>{song.artist_name}</small>
          {(preferredGenre || similarGenre || similarArtist) && <small>
            {preferredGenre ? t('Favorite genre', 'Genre favorit') + ' · ' + song.genre
              : similarArtist ? t('Artist you listen to', 'Artis yang kamu dengarkan')
              : t('Similar genre', 'Genre serupa') + ' · ' + song.genre}
          </small>}
        </button>)}</div>
    </section>}
    {rail(t('Trending this week','Tren minggu ini'), weekly)}
    {rail(t('Most played','Paling sering diputar'), trending)}
  </>;
}
