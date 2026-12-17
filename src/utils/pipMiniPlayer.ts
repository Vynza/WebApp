import { Song } from '../types';

interface PipCallbacks {
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
}

interface DocumentPipApi {
  requestWindow(options?: { width?: number; height?: number }): Promise<Window>;
  window?: Window | null;
}

let activePipWindow: Window | null = null;

export function isPipOpen(): boolean {
  return Boolean(activePipWindow && !activePipWindow.closed);
}

export async function toggleFloatingMiniPlayer(
  song: Song | null,
  isPlaying: boolean,
  activeLyric: string,
  callbacks: PipCallbacks
): Promise<boolean> {
  if (activePipWindow && !activePipWindow.closed) {
    activePipWindow.close();
    activePipWindow = null;
    return false;
  }

  const docPip = (window as unknown as { documentPictureInPicture?: DocumentPipApi })
    .documentPictureInPicture;

  let pipWin: Window | null = null;
  if (docPip) {
    pipWin = await docPip.requestWindow({ width: 360, height: 156 });
  } else {
    pipWin = window.open(
      '',
      'VYNZA_Mini_Player',
      'popup=yes,width=360,height=170,resizable=yes'
    );
  }

  if (!pipWin) return false;
  activePipWindow = pipWin;

  pipWin.document.title = 'VYNZA Mini Player';
  pipWin.document.body.style.cssText =
    'margin:0;padding:12px;background:#0a0a12;color:#fff;font-family:system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;justify-content:space-between;height:100vh;box-sizing:border-box;overflow:hidden;';

  renderPipContent(pipWin, song, isPlaying, activeLyric, callbacks);

  pipWin.addEventListener('pagehide', () => {
    activePipWindow = null;
  });

  return true;
}

export function updateFloatingMiniPlayer(
  song: Song | null,
  isPlaying: boolean,
  activeLyric: string,
  callbacks: PipCallbacks
) {
  if (!activePipWindow || activePipWindow.closed) return;
  renderPipContent(activePipWindow, song, isPlaying, activeLyric, callbacks);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderPipContent(
  win: Window,
  song: Song | null,
  isPlaying: boolean,
  activeLyric: string,
  callbacks: PipCallbacks
) {
  const title = escapeHtml(song?.title || 'No Track Selected');
  const artist = escapeHtml(song?.artist_name || 'VYNZA Web Player');
  const cover = escapeHtml(song?.cover_url || '');
  const lyric = escapeHtml(activeLyric || 'High-Fidelity Studio Audio');

  win.document.body.innerHTML = `
    <div style="display:flex;align-items:center;gap:12px;">
      ${
        cover
          ? `<img src="${cover}" style="width:52px;height:52px;border-radius:10px;object-fit:cover;box-shadow:0 4px 16px rgba(124,58,237,0.35);" />`
          : `<div style="width:52px;height:52px;border-radius:10px;background:#2e1065;"></div>`
      }
      <div style="flex:1;min-width:0;">
        <div style="font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${title}</div>
        <div style="font-size:11px;color:#a78bfa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${artist}</div>
        <div style="font-size:11px;color:#a1a1aa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:4px;font-style:italic;">${lyric}</div>
      </div>
    </div>
    <div style="display:flex;align-items:center;justify-content:center;gap:18px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);">
      <button id="vynza-pip-prev" style="background:none;border:none;color:#d4d4d8;cursor:pointer;font-size:15px;">⏮</button>
      <button id="vynza-pip-play" style="background:#fff;color:#000;border:none;width:32px;height:32px;border-radius:999px;cursor:pointer;font-weight:700;font-size:13px;">${
        isPlaying ? '⏸' : '▶'
      }</button>
      <button id="vynza-pip-next" style="background:none;border:none;color:#d4d4d8;cursor:pointer;font-size:15px;">⏭</button>
    </div>
  `;

  win.document.getElementById('vynza-pip-prev')?.addEventListener('click', callbacks.onPrev);
  win.document.getElementById('vynza-pip-play')?.addEventListener('click', callbacks.onTogglePlay);
  win.document.getElementById('vynza-pip-next')?.addEventListener('click', callbacks.onNext);
}
