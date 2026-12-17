import { Language } from '../language';
import React, { useState } from 'react';
import { Sliders, Sparkles, ShieldCheck, RotateCcw, X } from 'lucide-react';
import { audioEngine, EQ_LABELS, EQ_PRESETS, EqPresetName } from '../audio/audioEngine';
import { AudioVisualizer } from './AudioVisualizer';

interface EqualizerModalProps {
  isOpen: boolean;
  onClose: () => void;
  isPlaying: boolean;
}

export const EqualizerModal: React.FC<EqualizerModalProps> = ({ isOpen, onClose, isPlaying }) => {
  const [gains, setGains] = useState<number[]>(() => audioEngine.getBandGains());
  const [activePreset, setActivePreset] = useState<EqPresetName | 'Custom'>('Flat');
  const [bassBoost, setBassBoost] = useState<number>(() => audioEngine.getBassBoost());
  const [spatial, setSpatial] = useState<number>(() => audioEngine.getSpatial());
  const [limiter, setLimiter] = useState<boolean>(() => audioEngine.isLimiterEnabled());

  const t = React.useContext(Language);
  if (!isOpen) return null;

  const handleBandChange = (idx: number, val: number) => {
    audioEngine.setBandGain(idx, val);
    setGains(audioEngine.getBandGains());
    setActivePreset('Custom');
  };

  const handlePreset = (preset: EqPresetName) => {
    audioEngine.applyPreset(preset);
    setGains(audioEngine.getBandGains());
    setActivePreset(preset);
  };

  const handleReset = () => {
    handlePreset('Flat');
    audioEngine.setBassBoost(0);
    setBassBoost(0);
    audioEngine.setSpatial(0);
    setSpatial(0);
    audioEngine.setLimiterEnabled(true);
    setLimiter(true);
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="bg-surface-3 border border-edge rounded-3xl p-6 max-w-2xl w-full shadow-2xl relative">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl glass flex items-center justify-center">
              <Sliders className="w-4 h-4 text-white" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
                VYNZA Studio DSP
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-surface-5 text-zinc-300 border border-edge uppercase tracking-wider font-sans">
                  {t('Audiophile Engine','Pengolah audio')}
                </span>
              </h3>
              <p className="text-xs text-zinc-400">10-Band Parametric Equalizer & Spatial 3D Audio</p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={handleReset}
              title="Reset DSP"
              className="px-3 py-1.5 rounded-xl glass glass-hover text-zinc-300 hover:text-white transition flex items-center space-x-1.5 text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('Reset','Atur ulang')}</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.06] transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Live Spectrum Preview */}
        <div className="bg-surface-1 border border-edge rounded-2xl p-3 mb-5">
          <AudioVisualizer isPlaying={isPlaying} barCount={64} height={54} />
        </div>

        {/* Presets */}
        <div className="flex flex-wrap gap-2 mb-6">
          {(Object.keys(EQ_PRESETS) as EqPresetName[]).map((preset) => (
            <button
              key={preset}
              onClick={() => handlePreset(preset)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition ${
                activePreset === preset
                  ? 'bg-white text-black font-semibold'
                  : 'glass glass-hover text-zinc-400 hover:text-white'
              }`}
            >
              {preset}
            </button>
          ))}
        </div>

        {/* 10-Band Sliders */}
        <div className="grid grid-cols-10 gap-2 bg-surface-1 border border-edge rounded-2xl p-4 mb-6">
          {EQ_LABELS.map((label, idx) => (
            <div key={label} className="flex flex-col items-center">
              <span className="text-[10px] font-mono text-zinc-300 mb-2">
                {gains[idx] > 0 ? `+${gains[idx]}` : gains[idx]}
              </span>
              <div className="h-32 flex items-center justify-center">
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  value={gains[idx]}
                  onChange={(e) => handleBandChange(idx, parseFloat(e.target.value))}
                  className="w-28 -rotate-90 cursor-pointer"
                />
              </div>
              <span className="text-[11px] font-medium text-zinc-500 mt-2">{label}</span>
            </div>
          ))}
        </div>

        {/* Spatial & Bass Boost Controls */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="glass rounded-2xl p-3.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-white">{t('Sub-Bass Punch','Penguat subbas')}</span>
              <span className="text-xs font-mono text-zinc-300">+{bassBoost} dB</span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={1}
              value={bassBoost}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setBassBoost(v);
                audioEngine.setBassBoost(v);
              }}
              className="w-full cursor-pointer"
            />
          </div>

          <div className="glass rounded-2xl p-3.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-zinc-300" />
                {t('Spatial 3D Width','Lebar ruang 3D')}
              </span>
              <span className="text-xs font-mono text-zinc-300">{spatial}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={spatial}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                setSpatial(v);
                audioEngine.setSpatial(v);
              }}
              className="w-full cursor-pointer"
            />
          </div>

          <button
            onClick={() => {
              const next = !limiter;
              setLimiter(next);
              audioEngine.setLimiterEnabled(next);
            }}
            className={`rounded-2xl p-3.5 border text-left transition flex flex-col justify-between ${
              limiter
                ? 'glass-active text-white'
                : 'glass text-zinc-400'
            }`}
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs font-semibold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                {t('Peak Limiter','Pembatas puncak')}
              </span>
              <span
                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                  limiter ? 'bg-white text-black' : 'bg-surface-5 text-zinc-400'
                }`}
              >
                {limiter ? 'ON' : 'OFF'}
              </span>
            </div>
            <span className="text-[11px] text-zinc-400 mt-1">{t('Anti-clipping studio protection','Proteksi distorsi audio')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
