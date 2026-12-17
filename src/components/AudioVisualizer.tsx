import React, { useEffect, useRef } from 'react';
import { audioEngine } from '../audio/audioEngine';

interface AudioVisualizerProps {
  isPlaying: boolean;
  className?: string;
  barCount?: number;
  height?: number;
}

export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({
  isPlaying,
  className = '',
  barCount = 48,
  height = 36,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothedRef = useRef<Float32Array>(new Float32Array(barCount));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let freqData: Uint8Array<ArrayBuffer> | null = null;

    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(height * dpr))) {
        canvas.width = Math.floor(rect.width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const analyser = audioEngine.getAnalyser();
      if (analyser) {
        if (!freqData || freqData.length !== analyser.frequencyBinCount) {
          freqData = new Uint8Array(analyser.frequencyBinCount);
        }
        analyser.getByteFrequencyData(freqData);
      }

      const gap = 2 * dpr;
      const totalBarWidth = w / barCount;
      const barWidth = Math.max(2 * dpr, totalBarWidth - gap);

      const gradient = ctx.createLinearGradient(0, h, 0, 0);
      gradient.addColorStop(0, 'rgba(255,255,255,0.6)');
      gradient.addColorStop(0.55, 'rgba(255,255,255,0.35)');
      gradient.addColorStop(1, 'rgba(255,255,255,0.15)');
      ctx.fillStyle = gradient;

      for (let i = 0; i < barCount; i++) {
        let target = 0.06;
        if (isPlaying && freqData) {
          // Focus on musical frequency range (bins 0..~75% of Nyquist)
          const binIdx = Math.min(freqData.length - 1, Math.floor((i / barCount) * (freqData.length * 0.75)));
          target = Math.max(0.06, freqData[binIdx] / 255);
        }

        const prev = smoothedRef.current[i] || 0.06;
        const next = prev + (target - prev) * (target > prev ? 0.35 : 0.14);
        smoothedRef.current[i] = next;

        const barH = Math.max(2 * dpr, next * (h - 2 * dpr));
        const x = i * totalBarWidth;
        const y = h - barH;

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 2 * dpr);
        ctx.fill();
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [isPlaying, barCount, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height: `${height}px` }}
      className={`w-full block ${className}`}
    />
  );
};
