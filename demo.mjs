import { mkdirSync, writeFileSync } from 'node:fs';

const dir = 'dist/demo/';
mkdirSync(dir, { recursive: true });
const save = (name, value) => writeFileSync(dir + name + '.json', JSON.stringify(value));
const rate = 22050;
const duration = 32;
const sine = (hz, t) => Math.sin(2 * Math.PI * hz * t);

function render(notes, beat) {
  const wav = Buffer.alloc(44 + 2 * rate * duration);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  for (let i = 0; i < duration * rate; i++) {
    const t = i / rate;
    const step = Math.floor(t / beat);
    const age = t % beat;
    const bar = t % (8 * beat);
    const root = notes[Math.floor(step / 8) % notes.length];
    const hz = root * [2, 3, 4, 5, 6, 4, 3, 4][step % 8];
    const pluck = Math.sin(Math.PI * age / beat) * Math.exp(-4 * age);
    const pad = Math.sin(Math.PI * bar / (8 * beat));
    const tone = pluck * (sine(hz, age) + .22 * sine(2 * hz, age))
      + pad * (.48 * sine(root, bar) + .22 * sine(root * 1.5, bar));
    wav.writeInt16LE(Math.round(14500 * tone * Math.min(1, duration - t)), 44 + i * 2);
  }
  return wav;
}

const songs = [
  ['Violet Hours', 'Ambient', '#853ded', [110, 130.81, 98, 87.31], .5],
  ['Sunlit Glass', 'Chill', '#ef6a40', [146.83, 110, 123.47, 98], .4],
  ['Tidal Signal', 'Electronic', '#078789', [82.41, 98, 130.81, 110], .25],
].map(([title, genre, color, notes, beat], index) => {
  const id = index + 1;
  writeFileSync(dir + id + '.wav', render(notes, beat));
  const rings = Array.from({length: 25}, (_, n) =>
    '<circle cx="220" cy="' + (150 + n * (3 + id)) + '" r="' + (28 + n * 6) + '"/>').join('');
  writeFileSync(dir + id + '.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 440"><rect width="440" height="440" fill="' +
    color + '"/><g fill="none" stroke="white" stroke-width="2" opacity=".78">' + rings + '</g></svg>');
  return { id, title, genre, duration, artist_id: 1, artist_name: 'VYNZA Studio',
    album_id: 1, album_title: 'First Light', play_count: 0,
    cover_url: './demo/' + id + '.svg', audio_url: './demo/' + id + '.wav' };
});
save('songs', songs);
save('artists', [{ id: 1, name: 'VYNZA Studio', image_url: songs[0].cover_url, bio: 'First Light · Instrumental' }]);
save('albums', [{ id: 1, artist_id: 1, artist_name: 'VYNZA Studio', title: 'First Light', cover_url: songs[0].cover_url }]);
save('discovery', { trending: [], recommended: [] });
