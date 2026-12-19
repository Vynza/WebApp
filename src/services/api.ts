import { Song, Artist, Album, Playlist, User } from '../types';

export const API_BASE = (import.meta as ImportMeta & { env: { VITE_API_BASE?: string } }).env.VITE_API_BASE || 'http://localhost:8085/api/v1';
export const demo = (import.meta as ImportMeta & { env: { VITE_DEMO?: string } }).env.VITE_DEMO === '1';
const catalogUrl = (resource: string) => demo ? './demo/' + resource + '.json' : API_BASE + '/' + resource;
const authorization = () => ({ Authorization: 'Bearer ' + (localStorage.getItem('vynza_token') || '') });
const resolveSongCover = (song: Song): Song => song.cover_url?.startsWith('/uploads/')
  ? { ...song, cover_url: new URL(song.cover_url, new URL(API_BASE, location.href)).href }
  : song;

export const api = {
  async history(token: string, songId?: number): Promise<number[]> {
    const res = await fetch(API_BASE + '/history', {
      method: songId ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: songId ? JSON.stringify({ song_id: songId }) : undefined,
    });
    if (!res.ok) throw new Error('History unavailable');
    return songId ? [] : res.json();
  },
  async discovery(token: string | null, signal: AbortSignal): Promise<{ trending: number[]; recommended: number[] }> {
    const res = await fetch(catalogUrl('discovery'), {
      headers: token ? { Authorization: 'Bearer ' + token } : {}, signal,
    });
    if (!res.ok) throw new Error('Discovery unavailable');
    return res.json();
  },
  async removeFromPlaylist(id: number, song: number) {
    const res = await fetch(API_BASE + '/playlists/' + id + '/songs/' + song, {
      method: 'DELETE', headers: authorization(),
    });
    if (!res.ok) throw new Error('Playlist unavailable');
  },
  async playlist(id: number): Promise<Playlist> {
    const res = await fetch(API_BASE + '/playlists/' + id, { headers: authorization() });
    if (!res.ok) throw new Error('Playlist unavailable');
    const playlist: Playlist = await res.json();
    return { ...playlist, songs: playlist.songs?.map(resolveSongCover) };
  },
  // Auth
  async login(email: string, password: string): Promise<{ token: string; user: User }> {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Login failed');
    }
    return res.json();
  },

  async register(username: string, email: string, password: string): Promise<{ token: string; user: User }> {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Registration failed');
    }
    return res.json();
  },

  async getMe(token: string): Promise<User> {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(res.status === 401 ? 'expired' : 'Failed to get user profile');
    return res.json();
  },

  // Songs
  async getSongs(search = '', genre = ''): Promise<Song[]> {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (genre) params.append('genre', genre);
    const res = await fetch(catalogUrl('songs') + '?' + params.toString());
    if (!res.ok) throw new Error('Failed to fetch songs');
    const data: Song[] | null = await res.json();
    return (data || []).map(resolveSongCover);
  },

  async getArtists(): Promise<Artist[]> {
    const res = await fetch(catalogUrl('artists'));
    if (!res.ok) throw new Error('Failed to fetch artists');
    return (await res.json()) || [];
  },

  async getAlbums(): Promise<Album[]> {
    const res = await fetch(catalogUrl('albums'));
    if (!res.ok) throw new Error('Failed to fetch albums');
    return (await res.json()) || [];
  },

  // Favorites
  async getFavorites(token: string): Promise<Song[]> {
    const res = await fetch(`${API_BASE}/favorites`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Failed to fetch favorites');
    const data: Song[] | null = await res.json();
    return (data || []).map(resolveSongCover);
  },

  async toggleFavorite(token: string, songId: number, isFav: boolean): Promise<void> {
    const method = isFav ? 'DELETE' : 'POST';
    const response = await fetch(`${API_BASE}/favorites/${songId}`, {
      method,
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error('Favorite update failed');
  },

  // Playlists
  async getPlaylists(token: string): Promise<Playlist[]> {
    const res = await fetch(`${API_BASE}/playlists`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Failed to fetch playlists');
    return (await res.json()) || [];
  },

  async createPlaylist(token: string, title: string, description: string): Promise<Playlist> {
    const res = await fetch(`${API_BASE}/playlists`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ title, description }),
    });
    if (!res.ok) throw new Error('Failed to create playlist');
    return res.json();
  },

  async addSongToPlaylist(token: string, playlistId: number, songId: number): Promise<void> {
    const res = await fetch(`${API_BASE}/playlists/${playlistId}/songs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ song_id: songId }),
    });
    if (!res.ok) throw new Error('Failed to add song to playlist');
  },

  async importSong(formData: FormData): Promise<Song> {
    const res = await fetch(`${API_BASE}/songs/import`, {
      method: 'POST',
      headers: authorization(), body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to import audio file');
    }
    return res.json();
  },

  async scanLocalFolder(folderPath = ''): Promise<{ imported: number; songs: Song[] }> {
    const res = await fetch(`${API_BASE}/songs/scan-local`, {
      method: 'POST',
      headers: { ...authorization(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ folder_path: folderPath }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to scan local folder');
    }
    return res.json();
  },

  async deleteSong(songId: number): Promise<void> {
    const res = await fetch(`${API_BASE}/songs/${songId}`, {
      method: 'DELETE', headers: authorization(),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete song');
    }
  },

  getStreamUrl(songId: number): string {
    if (demo) return './demo/' + songId + '.wav';
    return `${API_BASE}/songs/${songId}/stream`;
  }
};
