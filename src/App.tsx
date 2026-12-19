import { Language } from './language';
import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, Pause, SkipForward, SkipBack, Volume2, Search, Heart, 
  Home, Compass, Library, PlusCircle, LogIn, LogOut, Music2,
  FileText, ArrowLeft, Sliders, ListMusic, PictureInPicture2,
  Upload, Download, CheckCircle2, ListPlus, FolderPlus, WifiOff, Trash2
} from 'lucide-react';
import { usePlayback } from './usePlayback';
import { Profile } from './components/Profile';
import { useStudio } from './useStudio';
import { Discovery } from './components/Discovery';
import './studio.css';
import { api, demo } from './services/api';
import { Song, Artist, Album, Playlist, User } from './types';
import { Gapless } from './audio/gapless';
import { audioEngine } from './audio/audioEngine';
import { AudioVisualizer } from './components/AudioVisualizer';
import { EqualizerModal } from './components/EqualizerModal';
import { ZenLyricsModal } from './components/ZenLyricsModal';
import { QueueDrawer } from './components/QueueDrawer';
import { ImportMusicModal } from './components/ImportMusicModal';
import { parseLrc, getActiveLyricIndex } from './utils/lyricsAndColor';
import { toggleFloatingMiniPlayer, updateFloatingMiniPlayer } from './utils/pipMiniPlayer';
import {
  getOfflineTrackUrl,
  listOfflineTrackIds,
  loadOfflineCatalog,
  removeTrackOffline,
  saveCatalogOffline,
  saveTrackOffline,
} from './utils/offlineCache';

// Sample lyrics mapping for demo tracks
const SAMPLE_LYRICS: Record<string, string[]> = {
  'Electric Sunset': [
    '[00:05.00] Neon lights flashing through the midnight sky',
    '[00:12.00] Cruising down the digital boulevard',
    '[00:20.00] Electric sunset fading into purple haze',
    '[00:30.00] Feel the rhythm, feel every beat inside',
    '[00:45.00] Synthesizers echo in the night',
    '[01:00.00] We will never fade away',
    '[01:15.00] In this cybernetic dream',
  ],
  'Cybernetic Highway': [
    '[00:04.00] 100 miles an hour on a glass road',
    '[00:15.00] Binary stars shining overhead',
    '[00:25.00] No speed limits in cyberspace',
    '[00:40.00] Accelerate into the future',
    '[00:55.00] Just feel every beat of VYNZA',
  ],
  'Whispering Stars': [
    '[00:06.00] Soft whispers falling from the galaxy',
    '[00:18.00] Looking up into the endless dark',
    '[00:28.00] You hold my hand and count the falling stars',
    '[00:42.00] In this quiet dream, music is our guide',
  ],
  'Raindrops on Asphalt': [
    '[00:05.00] Lo-fi crackle on a rainy evening',
    '[00:15.00] A warm cup of coffee by the window',
    '[00:25.00] City lights reflect on wet pavement',
    '[00:38.00] Relax your mind, let the music flow',
  ]
};

export default function App() {
  const [activeTab, setActiveTab] = useState<'home' | 'search' | 'library' | 'artist' | 'album'>('home');
  const [selectedArtist, setSelectedArtist] = useState<Artist | null>(null);
  const [selectedAlbum, setSelectedAlbum] = useState<Album | null>(null);
  const [albumReturn, setAlbumReturn] = useState<'artist' | 'search'>('search');
  const [showLyricsModal, setShowLyricsModal] = useState(false);
  const [showEqModal, setShowEqModal] = useState(false);
  const [showQueueDrawer, setShowQueueDrawer] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [playlistPickerSong, setPlaylistPickerSong] = useState<Song | null>(null);
  const [songToDelete, setSongToDelete] = useState<Song | null>(null);
  const [isDeletingSong, setIsDeletingSong] = useState(false);
  const [newPlaylistTitle, setNewPlaylistTitle] = useState('');
  const [offlineIds, setOfflineIds] = useState<number[]>([]);
  const [isOfflineMode, setIsOfflineMode] = useState(false);

  const [songs, setSongs] = useState<Song[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [favorites, setFavorites] = useState<Song[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(demo ? null : localStorage.getItem('vynza_token'));

  // Player & Dual-Deck Crossfade state
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [queue, setQueue] = useState<Song[]>([]);
  const [crossfadeSeconds, setCrossfadeSeconds] = useState<number>(() => Number(localStorage.getItem('vynza.crossfade') ?? 5));
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const audioARef = useRef<HTMLAudioElement | null>(null);
  const audioBRef = useRef<HTMLAudioElement | null>(null);
  const activeDeckRef = useRef<'A' | 'B'>('A');
  const isCrossfadingRef = useRef<boolean>(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');

  const [register, setRegister] = useState(false);
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [collection, setCollection] = useState<Playlist | null>(null);
  const [profile, setProfile] = useState(false);
  const gapless = useRef<Gapless | null>(null);
  const studio = useStudio(token, currentSong, isPlaying, audioARef, audioBRef, gapless, () => pauseDecks());
  const { t } = studio;
  const playback = usePlayback(token, currentSong, currentTime, queue, isPlaying);
  const savedSong = songs.find(song => song.id === playback.saved?.song_id);
  const resumeSaved = () => {
    const saved = playback.saved;
    if (!saved || !savedSong) return;
    playback.commands.current.resume();
    const byId = new Map(songs.map(s => [s.id, s]));
    setQueue((saved.queue || []).map(id => byId.get(id)).filter((s): s is Song => !!s));
    setCollection(null);
    void handlePlaySong(savedSong, true, saved.position);
  };
  const openCollection = (list: Playlist) => {
    setSearchQuery('');
    setCollection({ ...list, songs: list.songs || [] });
    document.querySelector('main')?.scrollTo(0, 0);
    setActiveTab('search');
  };
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const [playlistError, setPlaylistError] = useState('');
  const removeFromCollection = async (song: Song) => {
    if (!collection?.user_id || !token) return;
    try {
      await api.removeFromPlaylist(collection.id, song.id);
      setCollection(old => old?.id === collection.id && old.user_id === collection.user_id
        ? { ...old, songs: old.songs?.filter(s => s.id !== song.id) } : old);
    } catch { setError(t('Could not remove track','Lagu gagal dikeluarkan')); }
  };
  const openPlaylist = async (id: number) => {
    try {
      const list = await api.playlist(id);
      if (token === localStorage.getItem('vynza_token')) openCollection(list);
    } catch { setError(t('Playlist unavailable', 'Playlist tidak tersedia')); }
  };

  // Auth modal
  const [showAuthModal, toggleAuth] = useState(false);
  const setShowAuthModal = (open: boolean) => {
    if (open && demo) {
      setError(t('Guest demo. Accounts are unavailable.', 'Demo tamu. Fitur akun belum tersedia.'));
      return;
    }
    toggleAuth(open);
  };
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    const refresh = () => {
      void loadCatalog();
      if (token) void loadUserData(token);
    };
    refresh();
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    return () => {
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
    };
  }, [token]);

  const loadCatalog = async () => {
    setLoading(true);
    setError('');
    const cachedIds: number[] = await listOfflineTrackIds().catch(() => []);
    setOfflineIds(cachedIds);
    try {
      const [s, a, al] = await Promise.all([
        api.getSongs(),
        api.getArtists(),
        api.getAlbums(),
      ]);
      setSongs(s);
      setArtists(a);
      setAlbums(al);
      setIsOfflineMode(false);
      saveCatalogOffline(s, a, al);
      if (s.length > 0 && !currentSong) {
        setCurrentSong(s[0]);
      }
    } catch (e) {
      console.error('Backend unreachable, switching to Offline Catalog:', e);
      const offlineCat = loadOfflineCatalog();
      if (!offlineCat) setError(t('Catalog unavailable', 'Katalog tidak tersedia'));
      if (offlineCat) {
        const cachedSongs = offlineCat.songs.filter(s => cachedIds.includes(s.id));
        setSongs(cachedSongs);
        if (!cachedSongs.length) setError(t('No downloads available', 'Belum ada unduhan'));
        setArtists(offlineCat.artists);
        setAlbums(offlineCat.albums);
        setIsOfflineMode(true);
        if (!isPlaying && !cachedIds.includes(currentSong?.id || 0)) {
          setCurrentSong(cachedSongs[0] || null);
        }
      }
    } finally { setLoading(false); }
  };

  const loadUserData = async (jwt: string) => {
    try {
      const [u, p, f] = await Promise.all([
        api.getMe(jwt),
        api.getPlaylists(jwt),
        api.getFavorites(jwt),
      ]);
      if (localStorage.getItem("vynza_token") !== jwt) return;
      setUser(u);
      setPlaylists(p || []);
      setFavorites(f || []);
    } catch (e) {
      console.error(e);
      if (localStorage.getItem("vynza_token") === jwt && e instanceof Error && e.message === 'expired') handleLogout();
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = register ? await api.register(username.trim(), authEmail, authPassword) : await api.login(authEmail, authPassword);
      setAuthPassword('');
      localStorage.setItem('vynza_token', res.token);
      setToken(res.token);
      setUser(res.user);
      setShowAuthModal(false);
    } catch (err: any) {
      setAuthError(err.message || 'Login failed');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('vynza_token');
    pauseDecks();
    setCurrentTime(0);
    setCurrentSong(songs[0] || null);
    for (const audio of [audioARef.current, audioBRef.current]) {
      if (!audio) continue;
      if (audio.src.startsWith('blob:')) URL.revokeObjectURL(audio.src);
      audio.removeAttribute('src');
      delete audio.dataset.songId;
      audio.load();
    }
    setToken(null);
    setQueue([]);
    setPlaylistPickerSong(null);
    setPlaylistError('');
    setCreatingPlaylist(false);
    setBufferSong(null);
    setDuration(0);
    setUser(null);
    setCollection(null);
    setActiveTab('home');
    setFavorites([]);
    setPlaylists([]);
  };

  const getActiveAudio = () =>
    activeDeckRef.current === 'A' ? audioARef.current : audioBRef.current;

  const ensureAudioEngine = async () => {
    if (audioARef.current && audioBRef.current) {
      audioEngine.initDecks(audioARef.current, audioBRef.current);
      await audioEngine.resume();
    }
  };

  const getNextSongFromQueueOrCatalog = (): { nextSong: Song | null; fromQueue: boolean } => {
    if (queue.length > 0) {
      return { nextSong: queue[0], fromQueue: true };
    }
    if (!currentSong || songs.length === 0) return { nextSong: null, fromQueue: false };
    const currentIndex = songs.findIndex((s) => s.id === currentSong.id);
    const pool = collection?.songs?.length ? collection.songs : songs;
    const index = collection ? pool.findIndex(s => s.id === currentSong.id) : currentIndex;
    const step = studio.shuffle ? 1 + Math.floor(Math.random() * Math.max(1, pool.length - 1)) : 1;
    return { nextSong: pool[(index + step) % pool.length], fromQueue: false };
  };

  const [quality, setQuality] = useState(localStorage.getItem('vynza.quality') || 'original');
  const qualities = songs.find(s => s.id === currentSong?.id)?.qualities || [];
  const generation = useRef(0);
  const resolvePlayableUrl = async (songId: number): Promise<string> => {
    if (!isOfflineMode && songs.find(s => s.id === songId)?.qualities?.includes(quality)) {
      return api.getStreamUrl(songId) + '?quality=' + quality;
    }
    const offlineUrl = await getOfflineTrackUrl(songId).catch(() => null);
    if (offlineUrl) return offlineUrl;
    return api.getStreamUrl(songId);
  };

  const handleToggleOffline = async (song: Song) => {
    const isCached = offlineIds.includes(song.id);
    try {
      if (isCached) {
        await removeTrackOffline(song.id);
        setOfflineIds((prev) => prev.filter((id) => id !== song.id));
        if (isOfflineMode) setSongs(prev => prev.filter(s => s.id !== song.id));
      } else {
        await saveTrackOffline(song.id, api.getStreamUrl(song.id));
        setOfflineIds((prev) => [...prev, song.id]);
      }
    } catch (err) {
      console.error('Failed to toggle offline cache:', err);
    }
  };

  const handleConfirmDeleteSong = async () => {
    if (!songToDelete || isDeletingSong) return;
    setIsDeletingSong(true);
    const target = songToDelete;
    try {
      await api.deleteSong(target.id);
      await removeTrackOffline(target.id).catch(() => {});

      const updatedSongs = songs.filter((s) => s.id !== target.id);
      setSongs(updatedSongs);
      setOfflineIds((prev) => prev.filter((id) => id !== target.id));
      setFavorites((prev) => prev.filter((s) => s.id !== target.id));
      setQueue((prev) => prev.filter((s) => s.id !== target.id));
      saveCatalogOffline(updatedSongs, artists, albums);

      if (currentSong?.id === target.id) {
        if (audioARef.current) {
          audioARef.current.pause();
          audioARef.current.currentTime = 0;
        }
        if (audioBRef.current) {
          audioBRef.current.pause();
          audioBRef.current.currentTime = 0;
        }
        setIsPlaying(false);
        setCurrentTime(0);
        setDuration(0);
        pauseDecks();
        setCurrentSong(updatedSongs[0] || null);
      }
      setSongToDelete(null);
    } catch (err) {
      console.error('Failed to delete song:', err);
    } finally {
      setIsDeletingSong(false);
    }
  };

  const pauseDecks = () => {
    generation.current++;
    gapless.current?.stop();
    gapless.current = null;
    isCrossfadingRef.current = false;
    audioARef.current?.pause();
    audioBRef.current?.pause();
    audioEngine.setActiveDeckImmediate(activeDeckRef.current);
    setIsPlaying(false);
  };

  const setSource = async (deck: HTMLAudioElement, song: Song, version: number) => {
    const url = await resolvePlayableUrl(song.id);
    if (version !== generation.current) {
      if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      return false;
    }
    if (deck.src.startsWith('blob:')) URL.revokeObjectURL(deck.src);
    deck.src = url;
    deck.dataset.songId = String(song.id);
    deck.volume = volume;
    return true;
  };

  const nextRef = useRef(getNextSongFromQueueOrCatalog);
  nextRef.current = getNextSongFromQueueOrCatalog;
  const fallbackRef = useRef<() => void>(() => {});
  const urlRef = useRef(resolvePlayableUrl);
  urlRef.current = resolvePlayableUrl;
  const [bufferSong, setBufferSong] = useState<number | null>(null);
  const [scheduleId, setScheduleId] = useState(0);
  useEffect(() => {
    if (!gapless.current) return;
    if (crossfadeSeconds || studio.repeat || studio.shuffle) {
      if (currentSong) void handlePlaySong(currentSong, true, currentTime);
      return;
    }
    void gapless.current.plan();
  }, [scheduleId, collection, queue, quality, crossfadeSeconds, studio.repeat, studio.shuffle]);
  useEffect(() => { gapless.current?.setVolume(volume); }, [volume]);
  useEffect(() => () => gapless.current?.stop(), []);

  const handlePlaySong = async (song: Song, restart = false, start = 0) => {
    const deck = getActiveAudio();
    if (!deck) return;
    if (!restart && currentSong?.id === song.id && isPlaying) return pauseDecks();
    if (!restart && currentSong?.id === song.id && bufferSong === song.id) start = currentTime;
    const resume = !restart && !start && deck.dataset.songId === String(song.id) && !deck.error && !deck.ended;

    pauseDecks();
    const version = generation.current;
    setError('');
    try {
      await ensureAudioEngine();
      if (version !== generation.current) return;
      if (!crossfadeSeconds && !studio.repeat && !studio.shuffle && !resume) {
        const player = new Gapless({
          url: id => urlRef.current(id),
          next: () => nextRef.current().nextSong,
          progress: (time, length) => { setCurrentTime(time); setDuration(length); },
          advance: next => {
            setQueue(old => old[0]?.id === next.id ? old.slice(1) : old);
            setCurrentSong(next);
            setBufferSong(next.id);
            setScheduleId(n => n + 1);
          },
          fallback: () => fallbackRef.current(),
        }, volume);
        gapless.current = player;
        try {
          await player.start(song, start);
          if (generation.current !== version) return;
          delete deck.dataset.songId;
          setCurrentSong(song);
          setBufferSong(song.id);
          setIsPlaying(true);
          setScheduleId(n => n + 1);
          return;
        } catch {
          player.stop();
          if (version !== generation.current) return;
          gapless.current = null;
        }
      }
      setBufferSong(null);
      if (!resume && !(await setSource(deck, song, version))) return;
      if (version !== generation.current) return;
      if (!resume) {
        deck.currentTime = start;
        setCurrentTime(start);
      }
      setCurrentSong(song);
      await deck.play();
      if (version === generation.current) setIsPlaying(true);
    } catch {
      if (version === generation.current) {
        setIsPlaying(false);
        setError(t('Playback failed', 'Lagu gagal diputar'));
      }
    }
  };

  const prepared = useRef<{ id: number; version: number } | null>(null);
  const prepareNext = async () => {
    const { nextSong } = getNextSongFromQueueOrCatalog();
    const target = activeDeckRef.current === 'A' ? audioBRef.current : audioARef.current;
    if (!nextSong || !target || prepared.current?.version === generation.current) return;
    const version = generation.current;
    prepared.current = { id: nextSong.id, version };
    if (await setSource(target, nextSong, version)) target.load();
  };

  const triggerCrossfadeToNext = async () => {
    if (isCrossfadingRef.current) return;
    const { nextSong, fromQueue } = getNextSongFromQueueOrCatalog();
    const outgoing = getActiveAudio();
    const nextDeck = activeDeckRef.current === 'A' ? 'B' : 'A';
    const incoming = nextDeck === 'A' ? audioARef.current : audioBRef.current;
    if (!nextSong || !incoming || !outgoing) return;
    const version = ++generation.current;
    isCrossfadingRef.current = true;
    try {
      if (!(await setSource(incoming, nextSong, version))) return;
      await incoming.play();
    } catch {
      if (version === generation.current) {
        isCrossfadingRef.current = false;
        if (outgoing.ended) handleNext();
      }
      return;
    }
    if (version !== generation.current) return;
    if (fromQueue) setQueue(prev => prev.slice(1));
    activeDeckRef.current = nextDeck;
    setCurrentTime(0);
    setCurrentSong(nextSong);
    const seconds = Math.max(0.01, Math.min(crossfadeSeconds, outgoing.duration - outgoing.currentTime));
    audioEngine.crossfadeToDeck(nextDeck, seconds);
    window.setTimeout(() => {
      if (version !== generation.current) return;
      outgoing.pause();
      isCrossfadingRef.current = false;
      if (incoming.ended) handleNext();
    }, seconds * 1000);
  };

  const togglePlay = () => currentSong ? handlePlaySong(currentSong) : Promise.resolve();

  const handleNext = () => {
    const { nextSong, fromQueue } = getNextSongFromQueueOrCatalog();
    if (!nextSong) return;
    if (fromQueue) {
      setQueue((prev) => prev.slice(1));
    }
    const target = activeDeckRef.current === 'A' ? audioBRef.current : audioARef.current;
    if (!gapless.current && target && !target.error && prepared.current?.version === generation.current &&
        prepared.current.id === nextSong.id && target.dataset.songId === String(nextSong.id) && target.readyState >= 2) {
      activeDeckRef.current = activeDeckRef.current === 'A' ? 'B' : 'A';
      target.currentTime = 0;
      pauseDecks();
      const version = generation.current;
      setCurrentTime(0);
      setCurrentSong(nextSong);
      target.play().then(() => {
        if (version === generation.current) setIsPlaying(true);
      }).catch(() => {
        if (version === generation.current) setError(t('Playback failed','Lagu gagal diputar'));
      });
      return;
    }
    handlePlaySong(nextSong, true);
  };

  fallbackRef.current = handleNext;
  const seek = (time: number) => {
    const target = Math.min(duration, Math.max(0, time));
    if (currentSong && bufferSong === currentSong.id) {
      if (isPlaying) void handlePlaySong(currentSong, true, target);
      else setCurrentTime(target);
    } else {
      const deck = getActiveAudio();
      if (deck && duration) deck.currentTime = target;
    }
  };

  const handlePrev = () => {
    if (!currentSong || songs.length === 0) return;
    const pool = collection?.songs?.length ? collection.songs : songs;
    const index = pool.findIndex(s => s.id === currentSong.id);
    handlePlaySong(pool[(index - 1 + pool.length) % pool.length], true);
  };

  const handleReorderQueue = (fromIdx: number, toIdx: number) => {
    setQueue((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
  };

  const handleGenerateQuickMix = () => {
    if (songs.length === 0) return;
    const pool = songs.filter((s) => s.id !== currentSong?.id);
    const sameGenre = currentSong
      ? pool.filter((s) => s.genre.toLowerCase() === currentSong.genre.toLowerCase())
      : [];
    const others = pool.filter((s) => !sameGenre.includes(s));
    const shuffled = [...sameGenre.sort(() => Math.random() - 0.5), ...others.sort(() => Math.random() - 0.5)];
    setQueue(shuffled.slice(0, 10));
  };

  const isFavorite = (songId: number) => {
    return favorites.some((f) => f.id === songId);
  };

  const toggleFav = async (song: Song) => {
    if (!token) {
      setShowAuthModal(true);
      return;
    }
    const fav = isFavorite(song.id);
    try {
      await api.toggleFavorite(token, song.id, fav);
      if (fav) {
        setFavorites(favorites.filter((f) => f.id !== song.id));
      } else {
        setFavorites([...favorites, song]);
      }
    } catch (err) {
      setError(t('Could not update favorites', 'Favorit gagal diperbarui'));
    }
  };

  const handleOpenArtist = (artist: Artist) => {
    setCollection(null);
    document.querySelector('main')?.scrollTo(0, 0);
    setSelectedArtist(artist);
    setActiveTab('artist');
  };

  const handleOpenAlbum = (album: Album, from: 'artist' | 'search') => {
    setCollection(null);
    setSelectedAlbum(album);
    setAlbumReturn(from);
    setActiveTab('album');
    document.querySelector('main')?.scrollTo(0, 0);
  };

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${mins}:${s < 10 ? '0' : ''}${s}`;
  };

  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const terms = normalize(searchQuery).trim().split(/\s+/);
  const filteredSongs = collection?.songs ?? songs.filter(song => {
    const text = normalize([song.title, song.album_title, song.artist_name, song.genre].join(' '));
    return terms.every(term => text.includes(term));
  });

  const artistSongs = selectedArtist
    ? songs.filter((s) => s.artist_id === selectedArtist.id)
    : [];

  const currentLyrics = currentSong?.lyrics ? currentSong.lyrics.split('\n') :
    (currentSong?.audio_url.startsWith('https://www.soundhelix.com/examples/') && SAMPLE_LYRICS[currentSong.title]) || ['[00:00.00] ' + t('No lyrics yet','Lirik belum tersedia')];

  const parsedCurrentLyrics = parseLrc(currentLyrics);
  const activeLyricIdx = getActiveLyricIndex(parsedCurrentLyrics, currentTime);
  const activeLyricText =
    activeLyricIdx >= 0 ? parsedCurrentLyrics[activeLyricIdx]?.text || '' : '';

  // Sync Floating PiP Mini-Player
  useEffect(() => {
    updateFloatingMiniPlayer(currentSong, isPlaying, activeLyricText, {
      onTogglePlay: togglePlay,
      onNext: handleNext,
      onPrev: handlePrev,
    });
  }, [currentSong?.id, isPlaying, activeLyricText]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.key === 'Escape') {
        setShowLyricsModal(false);
        setShowEqModal(false);
        setShowQueueDrawer(false);
        setShowAuthModal(false);
        setShowImportModal(false);
        setPlaylistPickerSong(null);
        setCreatingPlaylist(false);
        setSongToDelete(null);
        return;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.ctrlKey || e.altKey || e.metaKey) return;
      if (tag === 'BUTTON' && e.code === 'Space') return;

      if (e.code === 'Space') {
        if (!showLyricsModal) {
          e.preventDefault();
          togglePlay();
        }
      } else if (e.key === 'ArrowRight') {
        seek(currentTime + 5);
      } else if (e.key === 'ArrowLeft') {
        seek(currentTime - 5);
      } else if (e.key.toLowerCase() === 'n') {
        handleNext();
      } else if (e.key.toLowerCase() === 'p') {
        handlePrev();
      } else if (e.key.toLowerCase() === 'm') {
        const nextVol = volume > 0 ? 0 : 0.8;
        setVolume(nextVol);
        if (audioARef.current) audioARef.current.volume = nextVol;
        if (audioBRef.current) audioBRef.current.volume = nextVol;
      } else if (e.key.toLowerCase() === 'l') {
        setShowLyricsModal((prev) => !prev);
      } else if (e.key.toLowerCase() === 'e') {
        setShowEqModal((prev) => !prev);
      } else if (e.key.toLowerCase() === 'q') {
        setShowQueueDrawer((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleDeckTimeUpdate = (deck: 'A' | 'B', el: HTMLAudioElement) => {
    if (gapless.current || activeDeckRef.current !== deck || Number(el.dataset.songId) !== currentSong?.id) return;
    const ct = el.currentTime;
    const dur = el.duration || 0;
    setCurrentTime(ct);
    setDuration(dur);
    if (!el.paused && !studio.repeat && !studio.shuffle && !crossfadeSeconds && dur > 0 && dur - ct < 8) {
      void prepareNext();
    }

    if (
      !el.paused && !studio.repeat && crossfadeSeconds > 0 &&
      dur > crossfadeSeconds * 2 &&
      dur - ct <= crossfadeSeconds &&
      !isCrossfadingRef.current
    ) {
      triggerCrossfadeToNext();
    }
  };

  return (
    <Language.Provider value={t}>
    <div data-theme={studio.theme} className="studio flex h-screen bg-surface-0 text-zinc-100 flex-col overflow-hidden font-sans selection:bg-white/20 selection:text-white">
      <audio
        ref={audioARef}
        crossOrigin="anonymous" loop={studio.repeat}
        onTimeUpdate={(e) => handleDeckTimeUpdate('A', e.currentTarget)}
        onEnded={() => {
          if (activeDeckRef.current === 'A' && !isCrossfadingRef.current) handleNext();
        }}
      />
      <audio
        ref={audioBRef}
        crossOrigin="anonymous" loop={studio.repeat}
        onTimeUpdate={(e) => handleDeckTimeUpdate('B', e.currentTarget)}
        onEnded={() => {
          if (activeDeckRef.current === 'B' && !isCrossfadingRef.current) handleNext();
        }}
      />

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-64 bg-surface-1 flex flex-col justify-between border-r border-edge p-4 shrink-0">
          <div>
            {/* Brand */}
            <div className="flex items-center space-x-3 px-2.5 py-3 mb-7">
              <div className="w-9 h-9 rounded-xl glass flex items-center justify-center">
                <Music2 className="w-4 h-4 text-white" />
              </div>
              <div>
                <span className="font-display text-lg font-extrabold tracking-[0.2em] text-white">VYNZA</span>
                <span className="block text-[9px] text-zinc-500 font-medium tracking-[0.22em] uppercase">
                  {t('Studio Player','Pemutar Studio')}
                </span>
              </div>
            </div>

            {/* Navigation */}
            <nav className="space-y-1">
              <button
                onClick={() => { setCollection(null); setSearchQuery(''); setActiveTab('home'); }}
                className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-200 border ${
                  activeTab === 'home'
                    ? 'glass-active text-white'
                    : 'border-transparent text-zinc-400 hover:text-white hover:bg-white/[0.03]'
                }`}
              >
                <Home className="w-4 h-4" />
                <span>{t('Home','Beranda')}</span>
              </button>

              <button
                onClick={() => { setCollection(null); setActiveTab('search'); }}
                className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-200 border ${
                  activeTab === 'search'
                    ? 'glass-active text-white'
                    : 'border-transparent text-zinc-400 hover:text-white hover:bg-white/[0.03]'
                }`}
              >
                <Compass className="w-4 h-4" />
                <span>{t('Explore & Search','Jelajah dan cari')}</span>
              </button>

              <button
                onClick={() => {
                  if (!token && !offlineIds.length) setShowAuthModal(true);
                  else { setCollection(null); setActiveTab('library'); }
                }}
                className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-200 border ${
                  activeTab === 'library'
                    ? 'glass-active text-white'
                    : 'border-transparent text-zinc-400 hover:text-white hover:bg-white/[0.03]'
                }`}
              >
                <Library className="w-4 h-4" />
                <span>{t('Your Library','Koleksi kamu')}</span>
              </button>

              <button
                hidden={user?.role !== 'admin'} onClick={() => setShowImportModal(true)}
                className="w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-[13px] font-medium glass glass-hover text-zinc-200 hover:text-white transition-all duration-200 mt-3"
              >
                <Upload className="w-4 h-4 text-zinc-300" />
                <span>+ {t('Import tracks','Impor lagu')}</span>
              </button>
            </nav>

            {/* Offline Status */}
            <div className="mt-4 px-3 flex items-center justify-between text-[11px] text-zinc-500">
              <span className="flex items-center gap-1.5">
                {isOfflineMode ? (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-zinc-300" />
                    <span className="text-zinc-300 font-medium">{t('Offline Mode','Mode offline')}</span>
                  </>
                ) : (
                  <span className="font-mono text-[10px] text-zinc-500">
                    {offlineIds.length} {t('downloaded','unduhan')}
                  </span>
                )}
              </span>
            </div>

            {/* Playlists */}
            <div className="mt-8">
              <div className="flex items-center justify-between px-3 text-[10px] font-semibold text-zinc-500 uppercase tracking-[0.18em]">
                <span>{t('Playlists','Playlist')}</span>
                <PlusCircle
                  onClick={() => {
                    if (!token) setShowAuthModal(true);
                    else setCreatingPlaylist(true);
                  }}
                  className="w-3.5 h-3.5 cursor-pointer text-zinc-500 hover:text-white transition"
                />
              </div>
              <div className="mt-2.5 space-y-0.5 overflow-y-auto max-h-48 pr-1">
                {playlists.length > 0 ? (
                  playlists.map((pl) => (
                    <button
                      key={pl.id} onClick={() => openPlaylist(pl.id)}
                      className="block w-full text-left px-3 py-2 rounded-lg text-xs text-zinc-400 hover:text-white hover:bg-white/[0.04] cursor-pointer truncate transition"
                    >
                      {pl.title}
                    </button>
                  ))
                ) : (
                  <div className="px-3 py-2 text-xs text-zinc-600">
                    {token ? t('No playlists yet','Belum ada playlist') : t('Sign in to create playlists','Masuk untuk membuat playlist')}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* User Profile / Auth */}
          <div className="pt-4 border-t border-edge">
            {user ? (
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center space-x-2.5 min-w-0">
                  <img
                    src={user.avatar_url || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}
                    alt="avatar"
                    className="w-8 h-8 rounded-full object-cover ring-1 ring-white/15"
                  />
                  <div className="truncate">
                    <p className="text-xs font-semibold text-white truncate">{user.username}</p>
                    <p className="text-[10px] text-zinc-500 capitalize">{user.role}</p>
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  title={t('Sign out','Keluar')}
                  className="p-1.5 text-zinc-500 hover:text-white rounded-lg hover:bg-white/[0.06] transition"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowAuthModal(true)}
                className="w-full flex items-center justify-center space-x-2 py-2.5 bg-white text-black hover:bg-zinc-200 rounded-xl text-xs font-semibold transition"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{t('Sign In','Masuk')}</span>
              </button>
            )}
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col overflow-y-auto bg-surface-0 relative">
          {/* Dynamic Ambient Glow from Currently Playing Cover Art */}
          {currentSong?.cover_url && (
            <div className="pointer-events-none fixed top-0 left-64 right-0 h-96 overflow-hidden z-0">
              <div
                className="ambient-glow"
                style={{
                  backgroundImage: `url(${currentSong.cover_url})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-b from-transparent via-surface-0/75 to-surface-0" />
            </div>
          )}

          <div className="relative z-10 px-8 py-7 max-w-6xl w-full mx-auto">
            <nav className="studio-nav">
              <button onClick={() => { setActiveTab('home'); setCollection(null); setSearchQuery(''); }}>{t('Home','Beranda')}</button>
              <button onClick={() => { setActiveTab('search'); setCollection(null); }}>{t('Explore','Jelajah')}</button>
              <button onClick={() => { setCollection(null); if (token || offlineIds.length) setActiveTab('library'); else setShowAuthModal(true); }}>{t('Library','Koleksi')}</button>
              <button aria-expanded={profile} onClick={() => setProfile(!profile)}>{user?.username || t('Settings','Setelan')}</button>
            </nav>
            {profile && <section className="studio-panel">
              {user && token && <Profile key={user.id} token={token} user={user} update={setUser} t={t} />}
              <strong>{user?.email || 'VYNZA'}</strong>
              <button onClick={() => user ? handleLogout() : setShowAuthModal(true)}>{user ? t('Sign out','Keluar') : t('Sign in','Masuk')}</button>
              <select aria-label="Theme" value={studio.theme} onChange={e => studio.setTheme(e.target.value)}>
                {['Midnight Violet','Light','AMOLED','Adaptive'].map(x => <option key={x}>{x}</option>)}
              </select>
              <button onClick={studio.changeLanguage}>{t('Bahasa Indonesia','English')}</button>
              {token && <button onClick={() => playback.commands.current.refresh()}>{t('Refresh playback','Muat posisi terbaru')}</button>}
              {token && <button onClick={() => setCreatingPlaylist(true)}>+ {t('New playlist','Playlist baru')}</button>}
              {playlists.map(p => <button key={p.id} onClick={() => openPlaylist(p.id)}>{p.title}</button>)}
            </section>}
            {error && <button role="alert" className="studio-link" onClick={loadCatalog}>{error} &middot; {t('Retry','Coba lagi')}</button>}
            {isOfflineMode && <p role="status">{t('Offline: downloads only','Offline: hanya unduhan')}</p>}
            {token && playback.status === 'offline' && <p role="status">{t('Sync unavailable','Sinkronisasi tidak tersedia')}</p>}
            {token && playback.status === 'conflict' && <p role="alert">{t('Playback changed on another device','Pemutaran berubah di perangkat lain')}</p>}
            {token && savedSong && playback.saved && (!isPlaying || playback.status === 'conflict') &&
              <button className="resume-card" onClick={resumeSaved}>
                <Play size={15} /> {t('Resume','Lanjutkan')} &middot; {savedSong.title} &middot; {formatTime(playback.saved.position)}
              </button>}
            {/* Top Bar */}
            <div className="flex items-center justify-between pb-8 gap-4">
              <div className="relative w-full max-w-sm">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder={t('Tracks, artists, albums, genres...', 'Lagu, artis, album, genre...')}
                  value={searchQuery}
                  onChange={(e) => { setCollection(null); setActiveTab('search'); setSearchQuery(e.target.value); }}
                  className="w-full glass text-xs text-zinc-100 placeholder:text-zinc-500 pl-10 pr-4 py-2.5 rounded-full focus:border-white/25 focus:outline-none transition"
                />
              </div>
              <div className="flex items-center space-x-2.5 shrink-0">
                <button
                  onClick={() => setShowLyricsModal(true)}
                  className="flex items-center space-x-1.5 text-xs font-medium text-zinc-300 hover:text-white glass glass-hover px-3.5 py-2 rounded-full transition"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{t('Zen Lyrics','Lirik Zen')}</span>
                </button>
              </div>
            </div>

            {/* Artist Page View */}
            {activeTab === 'artist' && selectedArtist ? (
              <div>
                <button
                  onClick={() => { setCollection(null); setSearchQuery(''); setActiveTab('home'); }}
                  className="flex items-center space-x-2 text-xs text-zinc-400 hover:text-white mb-6 transition"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{t('Back to Overview','Kembali')}</span>
                </button>

                <div className="flex flex-col sm:flex-row sm:items-center gap-6 mb-10 p-6 rounded-2xl glass">
                  <img
                    src={selectedArtist.image_url}
                    alt={selectedArtist.name}
                    className="w-28 h-28 rounded-full object-cover shadow-2xl ring-1 ring-white/10"
                  />
                  <div>
                    <span className="text-[10px] font-semibold text-zinc-400 uppercase tracking-[0.2em]">
                      {t('Artist','Artis')}
                    </span>
                    <h1 className="font-display text-4xl font-extrabold text-white mt-1 mb-2 tracking-tight">
                      {selectedArtist.name}
                    </h1>
                    <p className="text-sm text-zinc-400 max-w-xl leading-relaxed">{selectedArtist.bio?.split(' Foto: ')[0]}</p>
                    {selectedArtist.bio?.includes(' Foto: ') && (
                      <p className="mt-2 text-xs text-zinc-500">
                        Foto {selectedArtist.bio.split(' Foto: ')[1].split(' · ')[0]} ·{' '}
                        <a className="underline" href={selectedArtist.bio.split(' Foto: ')[1].split(' · ')[1]?.split(' ').pop()}
                          target="_blank" rel="noreferrer">{selectedArtist.bio.split(' Foto: ')[1].split(' · ')[1]?.split(' https:')[0]}</a>
                        {' · '}<a className="underline" href={selectedArtist.bio.split(' Foto: ')[1].split(' · ')[2]}
                          target="_blank" rel="noreferrer">{t('Source', 'Sumber')}</a>
                      </p>
                    )}
                    {artistSongs.length > 0 && (
                      <button type="button" onClick={() => void handlePlaySong(artistSongs[0], true)}
                        className="mt-4 rounded-full bg-white px-5 py-2 text-sm font-semibold text-black hover:bg-zinc-200">
                        {t('Play first track', 'Putar lagu pertama')}
                      </button>
                    )}
                  </div>
                </div>

                {albums.some(album => album.artist_id === selectedArtist.id) && (
                  <section className="mb-8">
                    <h3 className="font-display text-lg font-bold text-white mb-4">{t('Albums','Album')}</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                      {albums.filter(album => album.artist_id === selectedArtist.id).map(album => (
                        <button key={album.id} onClick={() => handleOpenAlbum(album, 'artist')}
                          className="glass glass-hover p-3 rounded-2xl text-left">
                          <img src={album.cover_url} alt="" className="aspect-square w-full rounded-xl object-cover mb-2" />
                          <span className="block text-sm font-semibold text-white truncate">{album.title}</span>
                          <span className="text-xs text-zinc-400">{songs.filter(song => song.album_id === album.id).length} {t('tracks','lagu')}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
                <h3 className="font-display text-lg font-bold text-white mb-4">{t('Songs','Lagu')} · {artistSongs.length}</h3>
                <div className="space-y-1">
                  {artistSongs.map((song, idx) => {
                    const isCurrent = currentSong?.id === song.id;
                    return (
                      <div
                        key={song.id}
                        onClick={() => handlePlaySong(song)}
                        className={`flex items-center justify-between px-4 py-2.5 rounded-xl transition group cursor-pointer ${
                          isCurrent ? 'glass-active' : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="flex items-center space-x-4 min-w-0">
                          <div className="w-6 flex items-center justify-center text-xs text-zinc-500 font-mono">
                            {isCurrent && isPlaying ? (
                              <div className="eq-bars text-white">
                                <span />
                                <span />
                                <span />
                              </div>
                            ) : (
                              <span>{idx + 1}</span>
                            )}
                          </div>
                          <img src={song.cover_url} alt="" className="w-10 h-10 rounded-lg object-cover" />
                          <div className="min-w-0">
                            <div className={`text-sm font-medium truncate ${isCurrent ? 'text-white' : 'text-zinc-200'}`}>
                              {song.title}
                            </div>
                            <div className="text-xs text-zinc-500">{song.genre}</div>
                          </div>
                        </div>
                        <span className="text-xs font-mono text-zinc-500">
                          {song.play_count.toLocaleString()} plays
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : activeTab === 'album' && selectedAlbum ? (
              <section>
                <button onClick={() => setActiveTab(albumReturn)}
                  className="flex items-center gap-2 text-xs text-zinc-400 hover:text-white mb-6">
                  <ArrowLeft className="w-4 h-4" /> {t('Back','Kembali')}
                </button>
                <div className="glass rounded-2xl p-5 flex flex-col sm:flex-row gap-6 items-start sm:items-end mb-8">
                  <img src={selectedAlbum.cover_url} alt={selectedAlbum.title}
                    className="w-40 h-40 sm:w-48 sm:h-48 object-cover rounded-xl shadow-xl" />
                  <div>
                    <span className="text-xs uppercase tracking-widest text-zinc-400">{t('Album','Album')}</span>
                    <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-1">{selectedAlbum.title}</h1>
                    <button className="text-sm text-zinc-300 underline mt-2" onClick={() => {
                      const artist = artists.find(item => item.id === selectedAlbum.artist_id);
                      if (artist) handleOpenArtist(artist);
                    }}>{selectedAlbum.artist_name || artists.find(item => item.id === selectedAlbum.artist_id)?.name}</button>
                    {selectedAlbum.release_date && <p className="text-xs text-zinc-400 mt-1">{selectedAlbum.release_date}</p>}
                  </div>
                </div>
                <div className="space-y-1">
                  {songs.filter(song => song.album_id === selectedAlbum.id).map((song, index) => (
                    <button key={song.id} onClick={() => void handlePlaySong(song)}
                      className="w-full flex items-center gap-4 text-left rounded-xl px-4 py-3 text-zinc-200 hover:bg-white/5">
                      <span className="text-xs text-zinc-500">{index + 1}</span>
                      <Play className="w-4 h-4" />
                      <span className="flex-1">{song.title}</span>
                      <span className="text-xs text-zinc-400">{formatTime(song.duration)}</span>
                    </button>
                  ))}
                </div>
              </section>
            ) : activeTab === 'library' ? (
              <div className="space-y-10">
                <div>
                  <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-[0.2em]">
                    {t('Collection','Koleksi')}
                  </span>
                  <h1 className="font-display text-3xl font-extrabold text-white mt-1">{t('Your Library','Koleksi kamu')}</h1>
                </div>

                {/* Offline Cached Tracks */}
                <div>
                  <h2 className="font-display text-base font-bold text-white mb-3 flex items-center gap-2">
                    <span>{t('Offline Saved','Unduhan')}</span>
                    <span className="text-xs font-mono text-zinc-500 font-normal">({offlineIds.length})</span>
                  </h2>
                  {songs.filter((s) => offlineIds.includes(s.id)).length === 0 ? (
                    <div className="glass rounded-2xl p-6 text-xs text-zinc-500">
                      {t('No downloads yet. Select the download icon to listen offline.','Belum ada lagu yang disimpan offline. Klik ikon download pada lagu untuk memutar tanpa internet.')}
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {songs
                        .filter((s) => offlineIds.includes(s.id))
                        .map((song, idx) => {
                          const isCurrent = currentSong?.id === song.id;
                          return (
                            <div
                              key={song.id}
                              onClick={() => handlePlaySong(song)}
                              className={`flex items-center justify-between px-4 py-2.5 rounded-xl transition cursor-pointer ${
                                isCurrent ? 'glass-active' : 'hover:bg-white/[0.03]'
                              }`}
                            >
                              <div className="flex items-center space-x-4 min-w-0">
                                <span className="w-5 text-center text-xs font-mono text-zinc-500">{idx + 1}</span>
                                <img src={song.cover_url} alt="" className="w-10 h-10 rounded-lg object-cover" />
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-white truncate">{song.title}</p>
                                  <p className="text-xs text-zinc-500 truncate">{song.artist_name}</p>
                                </div>
                              </div>
                              <CheckCircle2 className="w-4 h-4 text-zinc-300 shrink-0" />
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>

                {/* Favorites */}
                <div>
                  <h2 className="font-display text-base font-bold text-white mb-3 flex items-center gap-2">
                    <span>{t('Liked Tracks','Lagu favorit')}</span>
                    <span className="text-xs font-mono text-zinc-500 font-normal">({favorites.length})</span>
                  </h2>
                  {favorites.length === 0 ? (
                    <div className="glass rounded-2xl p-6 text-xs text-zinc-500">
                      {t('No favorites yet.','Belum ada lagu favorit.')}
                    </div>
                  ) : (
                    <div className="space-y-1">
                      {favorites.map((song, idx) => (
                        <div
                          key={song.id}
                          onClick={() => handlePlaySong(song)}
                          className="flex items-center justify-between px-4 py-2.5 rounded-xl hover:bg-white/[0.03] transition cursor-pointer"
                        >
                          <div className="flex items-center space-x-4 min-w-0">
                            <span className="w-5 text-center text-xs font-mono text-zinc-500">{idx + 1}</span>
                            <img src={song.cover_url} alt="" className="w-10 h-10 rounded-lg object-cover" />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-white truncate">{song.title}</p>
                              <p className="text-xs text-zinc-500 truncate">{song.artist_name}</p>
                            </div>
                          </div>
                          <Heart className="w-4 h-4 text-white fill-white shrink-0" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <>
                {demo && <p className="text-sm mb-3 text-zinc-400">{t('Guest demo · Original VYNZA instrumentals', 'Demo tamu · Instrumental orisinal VYNZA')}</p>}
                <Discovery key={user?.id ?? 'guest'} studio={studio} songs={songs} loading={loading} play={handlePlaySong} home={activeTab === 'home'} user={user} favorites={favorites} />
                {/* Now Playing / Featured Spotlight */}
                {activeTab === 'home' && (currentSong || songs[0]) && (
                  <div className="relative rounded-3xl overflow-hidden p-7 mb-10 glass">
                    <div className="flex flex-col md:flex-row md:items-center gap-7">
                      <div className="relative shrink-0">
                        <img
                          src={(currentSong || songs[0]).cover_url}
                          alt={(currentSong || songs[0]).title}
                          className="w-36 h-36 md:w-44 md:h-44 rounded-2xl object-cover shadow-2xl ring-1 ring-white/10"
                        />
                      </div>
                      <div className="max-w-xl">
                        <span className="text-[10px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
                          {isPlaying ? t('Now playing','Sedang diputar') : t('Featured track','Pilihan')}
                        </span>
                        <h1 className="font-display text-3xl md:text-4xl font-extrabold text-white mt-1.5 mb-2 tracking-tight">
                          {(currentSong || songs[0]).title}
                        </h1>
                        <p className="text-zinc-400 text-sm mb-6 leading-relaxed">
                          {(currentSong || songs[0]).artist_name} · {(currentSong || songs[0]).album_title || 'Single'} ·{' '}
                          <span className="text-zinc-500">{(currentSong || songs[0]).genre}</span>
                        </p>
                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => {
                              const target = currentSong || songs[0];
                              if (target) handlePlaySong(target);
                            }}
                            className="px-6 py-2.5 bg-white hover:bg-zinc-200 text-black font-semibold text-xs rounded-full flex items-center space-x-2 transition"
                          >
                            {isPlaying && currentSong ? (
                              <>
                                <Pause className="w-3.5 h-3.5 fill-black" />
                                <span>{t('Pause','Jeda')}</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5 fill-black" />
                                <span>{t('Play Track','Putar lagu')}</span>
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => setShowLyricsModal(true)}
                            className="px-4 py-2.5 glass glass-hover text-zinc-300 hover:text-white text-xs font-medium rounded-full transition"
                          >
                            {t('Open Zen Mode','Buka mode Zen')}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {collection && <section className="collection-hero">
                  {collection.cover_url && <img src={collection.cover_url} alt="" />}
                  <div>
                    <button onClick={() => { setCollection(null); setActiveTab('home'); }}>
                      {t('Back to home','Kembali ke beranda')}
                    </button>
                    <h1>{collection.title}</h1>
                    <p>{collection.user_id ? collection.description : filteredSongs[0]?.artist_name}</p>
                    {filteredSongs.length > 0 && <button className="resume-card"
                      onClick={() => void handlePlaySong(filteredSongs[0], true)}>
                      <Play size={14}/>{t('Play from start','Putar dari awal')}
                    </button>}
                  </div>
                </section>}
                <div className="mb-10">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="font-display text-lg font-bold text-white tracking-tight">
                      {collection ? t('Tracks','Lagu') : (searchQuery
                        ? t('Search Results','Hasil pencarian')
                        : activeTab === 'search'
                        ? t('Explore catalog','Jelajah katalog')
                        : t('Tracks','Lagu'))}
                    </h2>
                    <span className="text-[11px] font-mono text-zinc-500">{filteredSongs.length} {t('tracks','lagu')}</span>
                  </div>

                  <div className="space-y-1">
                    {!loading && !filteredSongs.length && <p>{t('No tracks found','Lagu tidak ditemukan')}</p>}
                    {filteredSongs.map((song, idx) => {
                      const isCurrent = currentSong?.id === song.id;
                      const isCached = offlineIds.includes(song.id);
                      const isFav = isFavorite(song.id);

                      return (
                        <div
                          key={song.id}
                          onClick={() => handlePlaySong(song)}
                          tabIndex={0} onKeyDown={e => { if (e.target === e.currentTarget && e.key === 'Enter') void handlePlaySong(song); }}
                          className={`song-row group flex items-center justify-between px-3.5 py-2.5 rounded-xl transition-all duration-150 cursor-pointer border ${
                            isCurrent
                              ? 'glass-active'
                              : 'border-transparent hover:bg-white/[0.035] hover:border-white/[0.05]'
                          }`}
                        >
                          {/* Left: Index/EQ + Cover + Title/Artist */}
                          <div className="flex items-center space-x-4 min-w-0 flex-1">
                            <div className="w-7 flex items-center justify-center shrink-0">
                              {isCurrent && isPlaying ? (
                                <div className="eq-bars text-white">
                                  <span />
                                  <span />
                                  <span />
                                </div>
                              ) : (
                                <>
                                  <span className="group-hover:hidden text-xs font-mono text-zinc-500">
                                    {idx + 1}
                                  </span>
                                  <Play className="w-3.5 h-3.5 hidden group-hover:block text-white fill-white" />
                                </>
                              )}
                            </div>

                            <img
                              src={song.cover_url}
                              alt=""
                              className="w-10 h-10 rounded-lg object-cover shrink-0 ring-1 ring-white/10"
                            />

                            <div className="min-w-0 flex-1">
                              <div
                                className={`text-sm font-medium truncate ${
                                  isCurrent ? 'text-white font-semibold' : 'text-zinc-200'
                                }`}
                              >
                                {song.title}
                              </div>
                              <div
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const art = artists.find((a) => a.id === song.artist_id);
                                  if (art) handleOpenArtist(art);
                                }}
                                className="text-xs text-zinc-500 hover:text-zinc-200 hover:underline cursor-pointer truncate inline-block max-w-full"
                              >
                                {song.artist_name}
                              </div>
                            </div>
                          </div>

                          {/* Middle: Album & Genre */}
                          <div className="hidden md:flex items-center space-x-4 w-56 px-3 shrink-0">
                            <span className="text-xs text-zinc-500 truncate flex-1">
                              {song.album_title || 'Single'}
                            </span>
                            <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-surface-5 text-zinc-400 shrink-0">
                              {song.genre}
                            </span>
                          </div>

                          {/* Right: Hover Actions + Play Count */}
                          <div className="flex items-center space-x-3 shrink-0">
                            <div
                              className={`flex items-center space-x-1 transition-opacity duration-150 ${
                                isCurrent || isCached || isFav
                                  ? 'opacity-100'
                                  : 'opacity-0 group-hover:opacity-100'
                              }`}
                            >
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleOffline(song);
                                }}
                                title={
                                  isCached
                                    ? t('Remove download','Hapus unduhan')
                                    : t('Download','Unduh lagu')
                                }
                                className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-white/[0.06] transition"
                              >
                                {isCached ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-zinc-200" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setQueue((prev) => [...prev, song]);
                                }}
                                title={t('Add to queue','Tambah ke antrean')}
                                className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-white/[0.06] transition"
                              >
                                <ListPlus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!token) setShowAuthModal(true);
                                  else setPlaylistPickerSong(song);
                                }}
                                title={t('Add to playlist','Tambah ke playlist')}
                                className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-white/[0.06] transition"
                              >
                                <FolderPlus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleFav(song);
                                }}
                                aria-label={t('Favorite','Favorit')} aria-pressed={isFav}
                                className="p-1.5 rounded-lg text-zinc-500 hover:text-white hover:bg-white/[0.06] transition"
                              >
                                <Heart
                                  className={`w-3.5 h-3.5 ${
                                    isFav ? 'text-white fill-white' : ''
                                  }`}
                                />
                              </button>
                              {!!collection?.user_id && <button title={t('Remove from playlist','Keluarkan dari playlist')}
                                onClick={e => { e.stopPropagation(); void removeFromCollection(song); }}>
                                <Trash2 size={15} />
                              </button>}
                              <button hidden={user?.role !== 'admin'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSongToDelete(song);
                                }}
                                title={t('Delete track','Hapus lagu')}
                                className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-white/[0.06] transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <span className="text-xs text-zinc-500 font-mono w-14 text-right hidden sm:inline">
                              {song.play_count.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Artists & Albums Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-8 pb-6">
                  <div>
                    <h3 className="font-display text-base font-bold mb-3.5 text-white">{t('Artists','Artis')}</h3>
                    <div className="grid grid-cols-3 gap-3">
                      {artists.map((art) => (
                        <div
                          key={art.id}
                          onClick={() => handleOpenArtist(art)}
                          className="glass glass-hover p-3.5 rounded-2xl text-center cursor-pointer transition"
                        >
                          <img
                            src={art.image_url}
                            alt={art.name}
                            className="w-16 h-16 rounded-full mx-auto object-cover mb-2.5 ring-1 ring-white/10"
                          />
                          <h5 className="text-xs font-semibold text-white truncate">{art.name}</h5>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display text-base font-bold mb-3.5 text-white">{t('Albums','Album')}</h3>
                    <div className="grid grid-cols-3 gap-3">
                      {albums.map((alb) => (
                        <button key={alb.id} onClick={() => handleOpenAlbum(alb, 'search')} className="glass p-3.5 rounded-2xl text-center">
                          <img
                            src={alb.cover_url}
                            alt={alb.title}
                            className="w-16 h-16 rounded-xl mx-auto object-cover mb-2.5 ring-1 ring-white/10"
                          />
                          <h5 className="text-xs font-semibold text-white truncate">{alb.title}</h5>
                          <p className="text-[10px] text-zinc-500 truncate mt-0.5">{alb.artist_name}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </main>
      </div>

      {/* Zen Mode Synced Karaoke Lyrics */}
      <ZenLyricsModal
        isOpen={showLyricsModal}
        onClose={() => setShowLyricsModal(false)}
        song={currentSong}
        rawLyrics={currentLyrics}
        currentTime={currentTime}
        duration={duration}
        isPlaying={isPlaying}
        onTogglePlay={togglePlay}
        onNext={handleNext}
        onPrev={handlePrev}
        onSeek={seek}
      />

      {/* Bottom Sticky Player Bar */}
      <div className="glass border-t border-edge z-40">
        <div className="px-6 pt-1.5 opacity-85">
          <AudioVisualizer isPlaying={isPlaying} barCount={72} height={20} />
        </div>
        <div className="studio-tools">
          <button aria-pressed={studio.shuffle} onClick={() => studio.setShuffle(!studio.shuffle)}>{t('Shuffle','Acak')}</button>
          <button aria-pressed={studio.repeat} onClick={() => studio.setRepeat(!studio.repeat)}>{t('Repeat one','Ulang satu')}</button>
          <select aria-label="Sleep timer" value={studio.minutes} onChange={e => studio.setMinutes(Number(e.target.value))}>
            <option value={0}>{t('Sleep timer','Timer tidur')}</option>
            {[5,15,30,45,60].map(n => <option key={n} value={n}>{n} min</option>)}
          </select>
          <select aria-label="Audio quality" title={t('Applies on next play','Berlaku saat pemutaran berikutnya')}
            value={qualities.includes(quality) && !isOfflineMode ? quality : 'original'}
            onChange={e => { localStorage.setItem('vynza.quality', e.target.value); setQuality(e.target.value); }}>
            <option value="original">{t('Original','Asli')}</option>
            {!isOfflineMode && qualities.map(q => <option key={q} value={q}>{q} kbps</option>)}
          </select>
          <button onClick={() => setShowLyricsModal(true)}>Zen</button>
        </div>
        <footer className="h-20 px-6 flex items-center justify-between gap-4">
          <div className="flex items-center space-x-3.5 w-1/4 min-w-[200px]">
            {currentSong && (
              <>
                <img
                  src={currentSong.cover_url}
                  alt={currentSong.title}
                  className="w-12 h-12 rounded-xl object-cover shadow-lg ring-1 ring-white/10"
                />
                <div className="truncate">
                  <h4 className="text-sm font-semibold text-white truncate">{currentSong.title}</h4>
                  <p className="text-xs text-zinc-400 truncate">{currentSong.artist_name}</p>
                </div>
                <button
                  aria-label={t('Favorite','Favorit')} aria-pressed={isFavorite(currentSong.id)}
                  onClick={() => toggleFav(currentSong)}
                  className="p-1.5 text-zinc-500 hover:text-white transition"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      isFavorite(currentSong.id) ? 'text-white fill-white' : ''
                    }`}
                  />
                </button>
              </>
            )}
          </div>

          <div className="flex flex-col items-center w-2/4 max-w-xl">
            <div className="flex items-center space-x-6 mb-1.5">
              <button aria-label={t('Previous','Sebelumnya')} onClick={handlePrev} className="text-zinc-400 hover:text-white transition">
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                aria-label={isPlaying ? t('Pause','Jeda') : t('Play','Putar')} onClick={togglePlay}
                className="w-9 h-9 rounded-full bg-white hover:bg-zinc-200 text-black flex items-center justify-center transition shadow-lg"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-black" />
                ) : (
                  <Play className="w-4 h-4 fill-black ml-0.5" />
                )}
              </button>
              <button aria-label={t('Next','Berikutnya')} onClick={handleNext} className="text-zinc-400 hover:text-white transition">
                <SkipForward className="w-4 h-4" />
              </button>
            </div>

            <div className="w-full flex items-center space-x-3 text-[11px] text-zinc-500 font-mono">
              <span>{formatTime(currentTime)}</span>
              <input type="range" aria-label={t('Playback position','Posisi lagu')} min={0} step={0.1}
                max={duration || 1} disabled={!duration} value={Math.min(currentTime, duration || 1)}
                className="flex-1 min-w-0 cursor-pointer accent-violet-500"
                onChange={e => seek(Number(e.target.value))} />
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          <div className="flex items-center justify-end space-x-2 w-1/4">
            <button
              onClick={() => setShowEqModal(true)}
              title="VYNZA Studio DSP & Equalizer (E)"
              className="p-2 text-zinc-400 hover:text-white hover:bg-white/[0.06] rounded-xl transition flex items-center space-x-1.5"
            >
              <Sliders className="w-4 h-4" />
              <span className="text-[11px] font-medium hidden xl:inline">DSP</span>
            </button>
            <button
              onClick={() => setShowQueueDrawer(true)}
              title="Smart Queue & DJ Crossfade (Q)"
              className="p-2 text-zinc-400 hover:text-white hover:bg-white/[0.06] rounded-xl transition relative"
            >
              <ListMusic className="w-4 h-4" />
              {queue.length > 0 && (
                <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-white text-[9px] font-bold text-black flex items-center justify-center">
                  {queue.length}
                </span>
              )}
            </button>
            <button
              onClick={() =>
                toggleFloatingMiniPlayer(currentSong, isPlaying, activeLyricText, {
                  onTogglePlay: togglePlay,
                  onNext: handleNext,
                  onPrev: handlePrev,
                })
              }
              title="Floating PiP Mini-Player"
              className="p-2 text-zinc-400 hover:text-white hover:bg-white/[0.06] rounded-xl transition"
            >
              <PictureInPicture2 className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowLyricsModal(true)}
              title="Zen Mode Lyrics (L)"
              className="p-2 text-zinc-400 hover:text-white hover:bg-white/[0.06] rounded-xl transition"
            >
              <FileText className="w-4 h-4" />
            </button>
            <div className="flex items-center space-x-2 pl-1">
              <Volume2 className="w-4 h-4 text-zinc-400" />
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={volume}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setVolume(val);
                  if (audioARef.current) audioARef.current.volume = val;
                  if (audioBRef.current) audioBRef.current.volume = val;
                }}
                className="w-20"
              />
            </div>
          </div>
        </footer>
      </div>

      {/* Studio DSP Equalizer Modal */}
      <EqualizerModal
        isOpen={showEqModal}
        onClose={() => setShowEqModal(false)}
        isPlaying={isPlaying}
      />

      {/* Smart Queue & DJ Crossfade Drawer */}
      <QueueDrawer
        isOpen={showQueueDrawer}
        onClose={() => setShowQueueDrawer(false)}
        currentSong={currentSong}
        queue={queue}
        crossfadeSeconds={crossfadeSeconds}
        onCrossfadeChange={value => {
          setCrossfadeSeconds(value);
          localStorage.setItem('vynza.crossfade', String(value));
        }}
        onPlayFromQueue={(song, index) => {
          setQueue(prev => prev.filter((_, i) => i !== index));
          void handlePlaySong(song, true);
        }}
        onReorderQueue={handleReorderQueue}
        onRemoveFromQueue={(idx) =>
          setQueue((prev) => prev.filter((_, i) => i !== idx))
        }
        onClearQueue={() => setQueue([])}
        onGenerateQuickMix={handleGenerateQuickMix}
      />

      {/* Import Personal Music Modal */}
      <ImportMusicModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onImported={async () => {
          await loadCatalog();
        }}
      />

      {/* Add to Playlist Picker Modal */}
      {(playlistPickerSong || creatingPlaylist) && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <div className="bg-surface-3 border border-edge rounded-3xl p-6 w-full max-w-sm shadow-2xl">
            <h3 className="font-display text-base font-bold text-white mb-1">{creatingPlaylist ? t('New playlist','Playlist baru') : t('Add to playlist','Tambah ke playlist')}</h3>
            {playlistError && <p role="alert">{playlistError}</p>}
            <p className="text-xs text-zinc-400 mb-5 truncate">{playlistPickerSong?.title}</p>

            <div className="space-y-1.5 max-h-48 overflow-y-auto mb-4">
              {!playlistPickerSong ? null : playlists.length === 0 ? (
                <p className="text-xs text-zinc-500">{t('No playlists yet. Create one below.','Belum ada playlist. Buat playlist baru di bawah.')}</p>
              ) : (
                playlists.map((pl) => (
                  <button
                    key={pl.id}
                    onClick={async () => {
                      if (!token) return;
                      try { await api.addSongToPlaylist(token, pl.id, playlistPickerSong.id); }
                      catch { setPlaylistError(t('Could not add track','Gagal menambahkan lagu')); return; }
                      setPlaylistError('');
                      if (collection?.user_id && collection.id === pl.id) void openPlaylist(pl.id);
                      setPlaylistPickerSong(null);
                    }}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl glass glass-hover text-xs font-medium text-white transition"
                  >
                    {pl.title}
                  </button>
                ))
              )}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!token || !newPlaylistTitle.trim()) return;
                try {
                const created = await api.createPlaylist(token, newPlaylistTitle.trim(), 'Personal Mix');
                setPlaylists((prev) => [created, ...prev]);
                if (playlistPickerSong) await api.addSongToPlaylist(token, created.id, playlistPickerSong.id);
                setCreatingPlaylist(false);
                setPlaylistError('');
                setNewPlaylistTitle('');
                setPlaylistPickerSong(null);
                } catch { setPlaylistError(t('Check the playlist and try again','Periksa playlist dan coba lagi')); }
              }}
              className="flex space-x-2 mb-3"
            >
              <input
                type="text"
                placeholder={t('New playlist...', 'Buat playlist baru...')}
                value={newPlaylistTitle}
                onChange={(e) => setNewPlaylistTitle(e.target.value)}
                className="flex-1 bg-surface-4 border border-edge rounded-xl px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/25"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-white hover:bg-zinc-200 rounded-xl text-xs font-semibold text-black transition"
              >
                {t('Create','Buat')}
              </button>
            </form>

            <button
              onClick={() => { setPlaylistPickerSong(null); setCreatingPlaylist(false); setPlaylistError(''); }}
              className="w-full py-2 glass glass-hover rounded-xl text-xs font-medium text-zinc-300 transition"
            >
              {t('Close','Tutup')}
            </button>
          </div>
        </div>
      )}

      {/* Delete Song Confirmation Modal */}
      {songToDelete && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <div className="bg-surface-3 border border-edge rounded-3xl p-6 w-full max-w-sm shadow-2xl">
            <div className="flex items-center space-x-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-center shrink-0">
                <Trash2 className="w-4 h-4 text-red-400" />
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-white">{t('Delete track?','Hapus Lagu?')}</h3>
                <p className="text-xs text-zinc-400 truncate">{songToDelete.title}</p>
              </div>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed mb-5">
              {t('This will permanently remove the track and any local file or offline copy.','Lagu ini akan dihapus permanen dari katalog VYNZA (dan file lokal / cache offline-nya jika ada).')}
            </p>
            <div className="flex space-x-2.5">
              <button
                type="button"
                disabled={isDeletingSong}
                onClick={() => setSongToDelete(null)}
                className="w-1/2 py-2.5 glass glass-hover rounded-xl text-xs font-medium text-zinc-300 transition"
              >
                {t('Cancel','Batal')}
              </button>
              <button
                type="button"
                disabled={isDeletingSong}
                onClick={handleConfirmDeleteSong}
                className="w-1/2 py-2.5 bg-red-500 hover:bg-red-400 disabled:opacity-50 text-white rounded-xl text-xs font-semibold transition"
              >
                {isDeletingSong ? t('Deleting...','Menghapus...') : t('Delete','Hapus')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auth Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
          <div className="bg-surface-3 border border-edge rounded-3xl p-6 w-full max-w-sm shadow-2xl">
            <h3 className="font-display text-lg font-bold text-white mb-1">{register ? t('Create account','Daftar') : t('Sign in','Masuk')}</h3>
            <button className="studio-link" onClick={() => { setRegister(!register); setAuthError(''); }}>{register ? t('Sign in','Masuk') : t('Create account','Daftar')}</button>
            <p className="text-xs text-zinc-400 mb-5">{t('Sign in to manage favorites and playlists.','Masuk untuk mengelola favorit dan playlist.')}</p>
            {authError && (
              <div className="text-xs text-red-400 bg-red-950/30 border border-red-500/20 p-2.5 rounded-xl mb-4">
                {authError}
              </div>
            )}
            <form onSubmit={handleLogin} className="space-y-3.5">
              {register && <input required minLength={2} value={username} onChange={e => setUsername(e.target.value)} placeholder={t('Username','Nama pengguna')} className="glass rounded-xl w-full p-3" />}
              <div>
                <label className="text-[11px] text-zinc-400 block mb-1.5">Email</label>
                <input
                  autoComplete="email" type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="w-full bg-surface-4 border border-edge rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-white/25"
                  required
                />
              </div>
              <div>
                <label className="text-[11px] text-zinc-400 block mb-1.5">{t('Password','Kata sandi')}</label>
                <input
                  autoComplete={register ? "new-password" : "current-password"} minLength={register ? 6 : undefined}
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="w-full bg-surface-4 border border-edge rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-white/25"
                  required
                />
              </div>
              <div className="pt-2 flex space-x-2.5">
                <button
                  type="button"
                  onClick={() => setShowAuthModal(false)}
                  className="w-1/2 py-2.5 glass glass-hover rounded-xl text-xs font-medium text-zinc-300 transition"
                >
                  {t('Cancel','Batal')}
                </button>
                <button
                  type="submit"
                  className="w-1/2 py-2.5 bg-white hover:bg-zinc-200 text-black rounded-xl text-xs font-semibold transition"
                >
                  {register ? t('Register','Daftar') : t('Sign in','Masuk')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
    </Language.Provider>
  );
}
