export interface LyricLine {
  time: number; // in seconds
  text: string;
}

const LRC_TIME_REGEX = /^\[(\d{2}):(\d{2})\.(\d{2,3})\]\s*(.*)$/;

export function parseLrc(rawLines: string[]): LyricLine[] {
  const parsed: LyricLine[] = [];
  for (const line of rawLines) {
    const match = line.trim().match(LRC_TIME_REGEX);
    if (match) {
      const mins = parseInt(match[1], 10);
      const secs = parseInt(match[2], 10);
      const msPart = match[3].length === 2 ? parseInt(match[3], 10) * 10 : parseInt(match[3], 10);
      const time = mins * 60 + secs + msPart / 1000;
      const text = match[4].trim();
      if (text) {
        parsed.push({ time, text });
      }
    } else if (line.trim()) {
      parsed.push({ time: 0, text: line.trim() });
    }
  }
  return parsed.sort((a, b) => a.time - b.time);
}

export function getActiveLyricIndex(lines: LyricLine[], currentTime: number): number {
  if (lines.length === 0) return -1;
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    if (currentTime >= lines[i].time) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

const FALLBACK_RGB: [number, number, number] = [124, 58, 237]; // VYNZA neon purple

export async function extractDominantColor(imageUrl?: string): Promise<[number, number, number]> {
  if (!imageUrl) return FALLBACK_RGB;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(FALLBACK_RGB);

        canvas.width = 24;
        canvas.height = 24;
        ctx.drawImage(img, 0, 0, 24, 24);
        const data = ctx.getImageData(0, 0, 24, 24).data;

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let count = 0;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          // Skip near-black and near-white pixels for richer accent
          const brightness = (r + g + b) / 3;
          if (brightness > 30 && brightness < 225) {
            rSum += r;
            gSum += g;
            bSum += b;
            count++;
          }
        }

        if (count === 0) return resolve(FALLBACK_RGB);
        resolve([
          Math.round(rSum / count),
          Math.round(gSum / count),
          Math.round(bSum / count),
        ]);
      } catch {
        resolve(FALLBACK_RGB);
      }
    };
    img.onerror = () => resolve(FALLBACK_RGB);
    img.src = imageUrl;
  });
}
