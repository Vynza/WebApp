# VYNZA WebApp

Pemutar React 19, TypeScript, Tailwind CSS dan Vite. Backend menyediakan katalog dan data akun. Web Audio API mengolah suara di browser.

## Pengembangan

```powershell
npm.cmd ci
npm.cmd run dev
```

Buka [localhost:3000](http://localhost:3000). Nilai awal VITE_API_BASE adalah http://localhost:8085/api/v1. Ganti melalui .env.local atau variabel terminal sebelum menjalankan Vite. Jangan memasukkan kredensial ke bundle.

## Pemutaran

- Masuk lewat Setelan untuk mengedit profil dan melanjutkan pemutaran dari perangkat lain. Tombol Lanjutkan memulihkan lagu dan antrean tanpa autoplay saat halaman dibuka.
- Gunakan pencarian untuk menggabungkan kata dari judul, artis, genre dan album. Buka album atau artis untuk melihat daftar lagu.
- Halaman artis menampilkan bio, kredit foto jika tersedia, album, dan lagu. Pilih album untuk membuka sampul, informasi artis, serta daftar lagu yang dapat diputar.
- Beranda memprioritaskan genre pilihan dan memakai riwayat, favorit, serta rekomendasi Backend untuk menyusun **Untuk kamu**. Pilihan genre tersimpan di browser dan terpisah untuk tamu dan tiap akun. Saat belum ada preferensi, **Temukan lagu** menampilkan pilihan berdasarkan popularitas.
- Gunakan antrean untuk mengatur urutan, membuat mix, atau memilih durasi crossfade. Nilai nol memilih penjadwalan tanpa jeda untuk audio yang bisa didekode di memori. Sumber besar, durasi tidak diketahui, atau sumber tanpa Content-Length memakai pemutar streaming.
- DSP menyediakan equalizer, bass, lebar stereo dan limiter. Mode Zen menerima lirik LRC serta sinkronisasi manual. Dukungan Picture-in-Picture bergantung browser.
- Pilihan bitrate hanya muncul jika backend menyediakan varian. Preferensi berlaku saat sumber dimuat berikutnya.

| Pintasan | Fungsi |
| --- | --- |
| Spasi | Putar atau jeda |
| Panah kiri atau kanan | Mundur atau maju lima detik |
| N atau P | Lagu berikutnya atau sebelumnya |
| M | Bisukan atau aktifkan suara |
| L, E, Q | Lirik, equalizer, antrean |

## Produksi dan offline

Untuk demo statis GitHub Pages, setel VITE_DEMO=1 saat menjalankan `npm run build -- --base=./`, lalu jalankan `node demo.mjs` untuk membuat katalog dan tiga WAV sintetis di dist/demo. Demo memakai sesi tamu dan harus disajikan dengan garis miring di akhir URL. Kosongkan VITE_DEMO untuk build dengan API.

```powershell
npm.cmd run build
npm.cmd run preview
```

Sajikan dist di root origin HTTPS atau localhost. Build menghasilkan sw.js yang menyimpan HTML, JS dan CSS pada kunjungan pertama. Pilih Unduh lagu untuk menyimpan audio di IndexedDB. Gunakan browser dan origin yang sama untuk membuka kembali aplikasi offline. Sampul eksternal belum tentu tersedia. Penghapusan data situs menghapus unduhan. API pribadi tidak masuk cache service worker.

Lihat LICENSE untuk lisensi.
