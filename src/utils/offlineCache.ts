import { Album, Artist, Song } from '../types';

const DB_NAME = 'vynza_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';
const CATALOG_KEY = 'vynza_offline_catalog_v1';

interface StoredTrack {
  songId: number;
  blob: Blob;
  savedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'songId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveTrackOffline(songId: number, streamUrl: string): Promise<void> {
  const res = await fetch(streamUrl);
  if (!res.ok) throw new Error(`Failed to download track (${res.status})`);
  const blob = await res.blob();
  if (!blob.size || res.status !== 200 || blob.type.startsWith('text/')) throw new Error('Incomplete audio');

  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const record: StoredTrack = { songId, blob, savedAt: Date.now() };
    store.put(record);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

export async function getOfflineTrackUrl(songId: number): Promise<string | null> {
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(songId);
      req.onsuccess = () => {
        const result = req.result as StoredTrack | undefined;
        if (result?.blob) {
          resolve(URL.createObjectURL(result.blob));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function removeTrackOffline(songId: number): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(songId);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function listOfflineTrackIds(): Promise<number[]> {
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAllKeys();
      req.onsuccess = () => resolve((req.result as number[]) || []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export function saveCatalogOffline(songs: Song[], artists: Artist[], albums: Album[]) {
  try {
    localStorage.setItem(CATALOG_KEY, JSON.stringify({ songs, artists, albums }));
  } catch {
    // ignore quota errors
  }
}

export function loadOfflineCatalog(): { songs: Song[]; artists: Artist[]; albums: Album[] } | null {
  try {
    const raw = localStorage.getItem(CATALOG_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
