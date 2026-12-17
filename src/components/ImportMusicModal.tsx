import { Language } from '../language';
import React, { useState } from 'react';
import { Upload, FolderSearch, X, CheckCircle2, Loader2, Music } from 'lucide-react';
import { api } from '../services/api';
import { Song } from '../types';
import { saveTrackOffline } from '../utils/offlineCache';

interface ImportMusicModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: (newSongs: Song[]) => void;
}

export const ImportMusicModal: React.FC<ImportMusicModalProps> = ({
  isOpen,
  onClose,
  onImported,
}) => {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [artistName, setArtistName] = useState('My Collection');
  const [genre, setGenre] = useState('Personal');
  const [cacheOffline, setCacheOffline] = useState(true);
  const [folderPath, setFolderPath] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const t = React.useContext(Language);
  if (!isOpen) return null;

  const handleUploadFiles = async () => {
    if (selectedFiles.length === 0) return;
    setIsUploading(true);
    setErrorMsg('');
    setStatusMsg(t('Uploading tracks...', 'Mengunggah lagu...'));

    const uploaded: Song[] = [];
    try {
      for (let i = 0; i < selectedFiles.length; i++) {
        const file = selectedFiles[i];
        setStatusMsg([t('Uploading','Mengunggah'), i + 1, '/', selectedFiles.length, file.name].join(' '));
        const fd = new FormData();
        fd.append('audio', file);
        fd.append('artist_name', artistName.trim() || 'My Collection');
        fd.append('genre', genre.trim() || 'Personal');

        const song = await api.importSong(fd);
        if (cacheOffline) {
          await saveTrackOffline(song.id, api.getStreamUrl(song.id)).catch(() => {});
        }
        uploaded.push(song);
      }

      setStatusMsg(t('Tracks imported','Lagu diimpor'));
      setSelectedFiles([]);
      onImported(uploaded);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal upload lagu');
    } finally {
      setIsUploading(false);
    }
  };

  const handleScanFolder = async () => {
    setIsUploading(true);
    setErrorMsg('');
    setStatusMsg(t('Scanning music folder...', 'Memindai folder musik lokal...'));
    try {
      const res = await api.scanLocalFolder(folderPath.trim());
      const importedSongs = res.songs || [];
      if (cacheOffline && importedSongs.length > 0) {
        for (const s of importedSongs) {
          await saveTrackOffline(s.id, api.getStreamUrl(s.id)).catch(() => {});
        }
      }
      setStatusMsg(
        importedSongs.length > 0
          ? t('Tracks imported','Lagu diimpor')
          : t('No new tracks in this folder','Tidak ada lagu baru di folder ini')
      );
      if (importedSongs.length > 0) {
        onImported(importedSongs);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memindai folder');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="bg-surface-3 border border-edge rounded-3xl p-6 max-w-lg w-full shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.06] transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center space-x-3 mb-5">
          <div className="w-10 h-10 rounded-xl glass flex items-center justify-center">
            <Music className="w-4 h-4 text-white" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-white">{t('Import audio','Import Lagu Sendiri')}</h3>
            <p className="text-xs text-zinc-400">
              {t('Upload MP3, WAV or FLAC files to the shared catalog.','Unggah MP3, WAV atau FLAC ke katalog bersama.')}
            </p>
          </div>
        </div>

        {/* Multi-File Upload Box */}
        <div className="space-y-3 mb-5">
          <label className="block border border-dashed border-edge-active hover:border-white/30 rounded-2xl p-5 text-center cursor-pointer glass transition">
            <input
              type="file"
              multiple
              accept=".mp3,.wav,.flac,.ogg,.m4a,audio/*"
              onChange={(e) => setSelectedFiles(Array.from(e.target.files || []))}
              className="hidden"
            />
            <Upload className="w-6 h-6 text-zinc-300 mx-auto mb-2" />
            <p className="text-xs font-semibold text-white">
              {selectedFiles.length > 0
                ? `${selectedFiles.length} ${t('files selected','file dipilih')}`
                : t('Choose audio files','Pilih file audio') + ' (.mp3, .wav, .flac, .ogg)'}
            </p>
            <p className="text-[11px] text-zinc-500 mt-1">{t('Select multiple files at once','Bisa pilih banyak file sekaligus')}</p>
          </label>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">{t('Artist or collection','Nama Artis / Koleksi')}</label>
              <input
                type="text"
                value={artistName}
                onChange={(e) => setArtistName(e.target.value)}
                className="w-full bg-surface-4 border border-edge rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-white/25"
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Genre</label>
              <input
                type="text"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full bg-surface-4 border border-edge rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-white/25"
              />
            </div>
          </div>

          <label className="flex items-center space-x-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={cacheOffline}
              onChange={(e) => setCacheOffline(e.target.checked)}
              className="accent-white rounded"
            />
            <span>{t('Automatically save offline in this browser (IndexedDB)','Otomatis simpan ke cache Offline browser (IndexedDB)')}</span>
          </label>

          <button
            disabled={isUploading || selectedFiles.length === 0}
            onClick={handleUploadFiles}
            className="w-full py-2.5 rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-40 text-xs font-semibold text-black transition flex items-center justify-center space-x-2"
          >
            {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            <span>{t('Upload to VYNZA','Upload ke VYNZA')}</span>
          </button>
        </div>

        {/* Scan Local Folder */}
        <div className="border-t border-edge pt-4 space-y-2.5">
          <div className="flex items-center space-x-2 text-xs font-semibold text-zinc-200">
            <FolderSearch className="w-4 h-4 text-zinc-300" />
            <span>{t('Scan the server music folder','Pindai folder musik di server')}</span>
          </div>
          <div className="flex space-x-2">
            <input
              type="text"
              placeholder={t('Server folder (optional)','Folder server (opsional)')}
              value={folderPath}
              onChange={(e) => setFolderPath(e.target.value)}
              className="flex-1 bg-surface-4 border border-edge rounded-xl px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/25"
            />
            <button
              disabled={isUploading}
              onClick={handleScanFolder}
              className="px-4 py-2 rounded-xl glass glass-hover disabled:opacity-40 text-xs font-semibold text-white transition shrink-0"
            >
              {t('Scan','Pindai')}
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="mt-4 p-2.5 rounded-xl glass-active text-xs text-zinc-200 flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-white" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="mt-4 p-2.5 rounded-xl bg-red-950/30 border border-red-500/20 text-xs text-red-300">
            {errorMsg}
          </div>
        )}
      </div>
    </div>
  );
};
